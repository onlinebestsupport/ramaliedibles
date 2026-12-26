import { and, asc, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../db";
import { protectedProcedure } from "../_core/trpc";
import { notifyOwner } from "../_core/notification";
import {
  companySettings,
  counters,
  distributorReservations,
  godowns,
  notifications,
  products,
  salesDocs,
  stockLedger,
} from "../../drizzle/schema";
import { can, formatQty, priceFactor, type Module } from "../../shared/erp";

export async function db() {
  const instance = await getDb();
  if (!instance)
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "The database is unavailable. Please try again.",
    });
  return instance;
}
export type Database = Awaited<ReturnType<typeof db>>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Tx;
export function guard(module: Module, mode: "read" | "write" = "read") {
  return protectedProcedure.use(async ({ ctx, next }) => {
    if (!can(ctx.user.role, module, mode))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Your staff role cannot perform this action.",
      });
    const result = await next({ ctx });
    if (
      result.ok &&
      mode === "write" &&
      ["inventory", "production", "purchases"].includes(module)
    ) {
      await Promise.allSettled([checkLowStock()]);
    }
    return result;
  });
}
export async function company(tx?: DbOrTx) {
  const d = tx ?? (await db());
  const [row] = await d
    .select()
    .from(companySettings)
    .where(eq(companySettings.id, 1));
  if (row) return row;
  await d
    .insert(companySettings)
    .values({ id: 1, name: "Ramali Edibles", stateCode: "33" })
    .onDuplicateKeyUpdate({ set: { id: 1 } });
  return (
    await d.select().from(companySettings).where(eq(companySettings.id, 1))
  )[0]!;
}
export async function nextNo(tx: DbOrTx, prefix: string, date: string) {
  const yr = Number(date.slice(0, 4));
  const mo = Number(date.slice(5, 7));
  const fiscalStart = (await company(tx)).fyStartMonth;
  const start = mo >= fiscalStart ? yr : yr - 1;
  const fy = `${start}-${String(start + 1).slice(-2)}`;
  const key = `${prefix}/${fy}`;
  await tx
    .insert(counters)
    .values({ key, value: 1 })
    .onDuplicateKeyUpdate({ set: { value: sql`${counters.value} + 1` } });
  const [row] = await tx
    .select()
    .from(counters)
    .where(eq(counters.key, key))
    .for("update");
  return `${key}/${String(row.value).padStart(4, "0")}`;
}
export async function balances(tx?: DbOrTx) {
  const d = tx ?? (await db());
  const rows = await d
    .select({
      productId: stockLedger.productId,
      godownId: stockLedger.godownId,
      qty: sql<number>`coalesce(sum(${stockLedger.qty}),0)`,
      value: sql<number>`coalesce(sum(${stockLedger.qty} * ${stockLedger.costRate} / case when ${products.stockUnit} = 'pcs' then 1 else 1000 end),0)`,
      productName: products.name,
      sku: products.sku,
      stockUnit: products.stockUnit,
      godownName: godowns.name,
    })
    .from(stockLedger)
    .innerJoin(products, eq(products.id, stockLedger.productId))
    .innerJoin(godowns, eq(godowns.id, stockLedger.godownId))
    .groupBy(
      stockLedger.productId,
      stockLedger.godownId,
      products.name,
      products.sku,
      products.stockUnit,
      godowns.name
    );
  return rows.map(r => ({ ...r, qty: Number(r.qty), value: Number(r.value) }));
}
async function lockProduct(tx: DbOrTx, id: number) {
  const [product] = await tx
    .select()
    .from(products)
    .where(eq(products.id, id))
    .for("update");
  if (!product)
    throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
  return product;
}
async function verifyGodown(tx: DbOrTx, id: number) {
  const [g] = await tx.select().from(godowns).where(eq(godowns.id, id));
  if (!g || !g.active)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose an active godown.",
    });
}
async function updateAvg(
  tx: DbOrTx,
  productId: number,
  stockUnit: "ml" | "g" | "pcs"
) {
  // Locking reads see current committed stock even in a repeatable-read transaction.
  const rows = await tx
    .select({ qty: stockLedger.qty, costRate: stockLedger.costRate })
    .from(stockLedger)
    .where(eq(stockLedger.productId, productId))
    .for("update");
  const qty = rows.reduce((sum, row) => sum + Number(row.qty), 0);
  const value = rows.reduce((sum, row) => sum + Number(row.qty) * Number(row.costRate), 0);
  if (qty > 0.0005)
    await tx
      .update(products)
      .set({ avgCost: value / qty })
      .where(eq(products.id, productId));
}

async function protectDistributorReservations(
  tx: DbOrTx,
  productId: number,
  issueQty: number,
  sourceOrderId: number | null = null
) {
  const holds = await tx
    .select({ docId: distributorReservations.docId, qty: distributorReservations.qtyBase })
    .from(distributorReservations)
    .where(and(eq(distributorReservations.productId, productId), eq(distributorReservations.status, "active")))
    .for("update");
  const reserved = holds.reduce((sum, row) => sum + (row.docId === sourceOrderId ? 0 : Number(row.qty)), 0);
  if (reserved <= 0) return;
  const stock = await tx.select({ qty: stockLedger.qty }).from(stockLedger)
    .where(eq(stockLedger.productId, productId)).for("update");
  const physical = stock.reduce((sum, row) => sum + Number(row.qty), 0);
  if (physical - issueQty + 0.0005 < reserved)
    throw new TRPCError({ code: "BAD_REQUEST", message: "This stock is reserved for distributor orders. Cancel or fulfil the relevant order before using it elsewhere." });
}
export type StockMove = {
  productId: number;
  godownId: number;
  qtyBase: number;
  costRate?: number;
  batchNo?: string;
  txDate: string;
  mfgDate?: string | null;
  expiryDate?: string | null;
  refType: string;
  refId: number | null;
  refNo: string;
  note?: string;
  createdBy?: number | null;
};
export async function receiveStock(tx: DbOrTx, input: StockMove) {
  if (!Number.isFinite(input.qtyBase) || input.qtyBase <= 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Receipt quantity must be positive.",
    });
  if (!Number.isFinite(input.costRate ?? 0) || (input.costRate ?? 0) < 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Stock cost cannot be negative.",
    });
  const p = await lockProduct(tx, input.productId);
  if (!p.active)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose an active product.",
    });
  if (p.stockUnit === "pcs" && !Number.isInteger(input.qtyBase))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Bottles and pieces must be whole numbers.",
    });
  if (input.mfgDate && input.expiryDate && input.expiryDate < input.mfgDate)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Expiry cannot precede manufacture date.",
    });
  await verifyGodown(tx, input.godownId);
  await tx.insert(stockLedger).values({
    ...input,
    qty: input.qtyBase,
    costRate: input.costRate ?? p.avgCost,
    batchNo: input.batchNo ?? input.refNo,
    refId: input.refId,
  });
  await updateAvg(tx, p.id, p.stockUnit);
}
export async function issueStock(tx: DbOrTx, input: StockMove) {
  if (!Number.isFinite(input.qtyBase) || input.qtyBase <= 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Issue quantity must be positive.",
    });
  const p = await lockProduct(tx, input.productId);
  if (!p.active)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose an active product.",
    });
  if (p.stockUnit === "pcs" && !Number.isInteger(input.qtyBase))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Bottles and pieces must be whole numbers.",
    });
  await verifyGodown(tx, input.godownId);
  // Godown transfers preserve total physical stock atomically and may move held stock.
  if (input.refType !== "transfer_out") {
    let sourceOrderId: number | null = null;
    if (input.refType === "sales" && input.refId) {
      const [invoice] = await tx.select({ docType: salesDocs.docType, sourceDocId: salesDocs.sourceDocId })
        .from(salesDocs).where(eq(salesDocs.id, input.refId)).for("update");
      if (invoice?.docType === "invoice") sourceOrderId = invoice.sourceDocId;
    }
    await protectDistributorReservations(tx, input.productId, input.qtyBase, sourceOrderId);
  }
  const all = await tx
    .select()
    .from(stockLedger)
    .where(
      and(
        eq(stockLedger.productId, input.productId),
        eq(stockLedger.godownId, input.godownId)
      )
    )
    .orderBy(asc(stockLedger.txDate), asc(stockLedger.id))
    .for("update");
  const batches = new Map<
    string,
    {
      qty: number;
      value: number;
      mfgDate: string | null;
      expiryDate: string | null;
    }
  >();
  for (const row of all) {
    const b = batches.get(row.batchNo) ?? {
      qty: 0,
      value: 0,
      mfgDate: row.mfgDate,
      expiryDate: row.expiryDate,
    };
    b.qty += row.qty;
    b.value += row.qty * row.costRate;
    if (row.mfgDate) b.mfgDate = row.mfgDate;
    if (row.expiryDate) b.expiryDate = row.expiryDate;
    batches.set(row.batchNo, b);
  }
  const eligible = [...batches].filter(
    ([key, b]) => b.qty > 0.0005 && (!input.batchNo || key === input.batchNo)
  );
  const available = eligible.reduce((a, [, b]) => a + b.qty, 0);
  if (available + 0.0005 < input.qtyBase)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Insufficient stock for ${p.name}. Available ${formatQty(available, p.stockUnit)} in this godown.`,
    });
  let left = input.qtyBase,
    cost = 0;
  const batchNames: string[] = [];
  const allocations: {
    batchNo: string;
    qtyBase: number;
    costRate: number;
    mfgDate: string | null;
    expiryDate: string | null;
  }[] = [];
  for (const [batchNo, b] of eligible) {
    if (left <= 0.0005) break;
    const take = Math.min(b.qty, left),
      rate = Math.max(0, b.value / b.qty);
    await tx.insert(stockLedger).values({
      ...input,
      qty: -take,
      costRate: rate,
      batchNo,
      mfgDate: b.mfgDate,
      expiryDate: b.expiryDate,
    });
    cost += (take / priceFactor(p.stockUnit)) * rate;
    left -= take;
    batchNames.push(batchNo);
    allocations.push({
      batchNo,
      qtyBase: take,
      costRate: rate,
      mfgDate: b.mfgDate,
      expiryDate: b.expiryDate,
    });
  }
  await updateAvg(tx, p.id, p.stockUnit);
  return {
    cost: Math.round(cost * 100) / 100,
    costRate: cost / (input.qtyBase / priceFactor(p.stockUnit)),
    batchNo: batchNames.join(", ").slice(0, 200),
    allocations,
  };
}
export async function reverseLedger(
  tx: DbOrTx,
  refType: string,
  refId: number,
  date: string,
  createdBy?: number
) {
  const reverseType = `rev_${refType}`;
  const existing = await tx
    .select({ id: stockLedger.id })
    .from(stockLedger)
    .where(
      and(eq(stockLedger.refType, reverseType), eq(stockLedger.refId, refId))
    )
    .limit(1);
  if (existing.length)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This stock posting has already been reversed.",
    });
  const rows = await tx
    .select()
    .from(stockLedger)
    .where(and(eq(stockLedger.refType, refType), eq(stockLedger.refId, refId)))
    .orderBy(asc(stockLedger.id));
  for (const productId of [...new Set(rows.map(row => row.productId))].sort((a, b) => a - b))
    await lockProduct(tx, productId);
  // Remove produced/received output first; transaction rollback keeps reversals atomic if any batch is consumed.
  for (const row of rows.filter(r => r.qty > 0)) {
    await lockProduct(tx, row.productId);
    await protectDistributorReservations(tx, row.productId, row.qty);
    const [b] = await tx
      .select({ qty: sql<number>`coalesce(sum(${stockLedger.qty}),0)` })
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.productId, row.productId),
          eq(stockLedger.godownId, row.godownId),
          eq(stockLedger.batchNo, row.batchNo)
        )
      );
    if (Number(b.qty) + 0.0005 < row.qty)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Cannot cancel: stock from batch ${row.batchNo} has been used or transferred.`,
      });
    await tx.insert(stockLedger).values({
      ...row,
      id: undefined,
      qty: -row.qty,
      refType: reverseType,
      txDate: date,
      createdBy,
      createdAt: undefined,
      note: "Cancellation reversal",
    });
    const p = await lockProduct(tx, row.productId);
    await updateAvg(tx, p.id, p.stockUnit);
  }
  for (const row of rows.filter(r => r.qty < 0)) {
    await lockProduct(tx, row.productId);
    await tx.insert(stockLedger).values({
      ...row,
      id: undefined,
      qty: -row.qty,
      refType: reverseType,
      txDate: date,
      createdBy,
      createdAt: undefined,
      note: "Cancellation reversal",
    });
    const p = await lockProduct(tx, row.productId);
    await updateAvg(tx, p.id, p.stockUnit);
  }
}
let suppress = false;
export function setSuppressOwnerNotifications(value: boolean) {
  suppress = value;
}
export async function pushNotification(input: {
  type: string;
  title: string;
  body?: string;
  link?: string;
  dedupeKey?: string;
}) {
  try {
    const d = await db();
    if (input.dedupeKey) {
      const [old] = await d
        .select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.dedupeKey, input.dedupeKey));
      if (old) return;
    }
    const result = await d
      .insert(notifications)
      .values(input)
      .onDuplicateKeyUpdate({ set: { dedupeKey: input.dedupeKey ?? null } });
    if (!suppress && result[0].affectedRows === 1)
      await notifyOwner({
        title: input.title,
        content: input.body ?? input.title,
      }).catch(() => false);
  } catch (e) {
    console.warn("[Oil Ledger] Alert delivery failed.");
  }
}
export async function checkLowStock() {
  const d = await db();
  const ps = await d.select().from(products).where(eq(products.active, true));
  const bs = await balances(d);
  for (const p of ps) {
    const qty = bs
      .filter(x => x.productId === p.id)
      .reduce((s, x) => s + x.qty, 0);
    if (p.reorderLevel > 0 && qty < p.reorderLevel)
      await pushNotification({
        type: "low_stock",
        title: `Low stock: ${p.name}`,
        body: `${formatQty(qty, p.stockUnit)} available; reorder level ${formatQty(p.reorderLevel, p.stockUnit)}.`,
        link: "/inventory",
        dedupeKey: `stock-${p.id}-${new Date().toISOString().slice(0, 10)}`,
      });
  }
}
