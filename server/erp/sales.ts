import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  customers,
  distributorReservations,
  dispatches,
  godowns,
  payments,
  products,
  salesDocItems,
  salesDocs,
  stockLedger,
} from "../../drizzle/schema";
import {
  calcDoc,
  calcLine,
  isInterstate,
  toBase,
  INDIAN_STATES,
  type EntryUnit,
  type StockUnit,
} from "../../shared/erp";
import {
  checkLowStock,
  company,
  db,
  guard,
  issueStock,
  nextNo,
  pushNotification,
  reverseLedger,
} from "./core";

const docType = z.enum(["quotation", "order", "invoice"]);
const itemInput = z.object({
  productId: z.number().int().positive(),
  description: z.string().trim().max(300).optional(),
  enteredQty: z.number().finite().positive(),
  enteredUnit: z.enum(["ml", "L", "g", "kg", "pcs"]),
  rate: z.number().finite().nonnegative(),
  discountPct: z.number().finite().min(0).max(100).optional().default(0),
  gstRate: z.number().finite().min(0).max(100).optional(),
});
const createInput = z.object({
  docType,
  docDate: z.iso.date(),
  dueDate: z.iso.date().optional(),
  customerId: z.number().int().positive(),
  godownId: z.number().int().positive().optional(),
  placeOfSupplyCode: z
    .string()
    .refine(
      value => INDIAN_STATES.some(state => state.code === value),
      "Choose a valid GST state"
    ),
  otherCharges: z.number().finite().nonnegative().optional().default(0),
  notes: z.string().max(2000).optional(),
  terms: z.string().max(4000).optional(),
  sourceDocId: z.number().int().positive().optional(),
  overrideCredit: z.boolean().optional().default(false),
  items: z.array(itemInput).min(1),
});

function fail(
  message: string,
  code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" = "BAD_REQUEST"
): never {
  throw new TRPCError({ code, message });
}

function sourceAllowed(
  source: "quotation" | "order",
  target: "order" | "invoice"
) {
  return (
    (source === "quotation" && (target === "order" || target === "invoice")) ||
    (source === "order" && target === "invoice")
  );
}

async function productRows(tx: any, ids: number[]) {
  const unique = [...new Set(ids)];
  const rows = await tx
    .select()
    .from(products)
    .where(
      inArray(
        products.id,
        unique.sort((a, b) => a - b)
      )
    )
    .orderBy(asc(products.id))
    .for("update");
  const byId = new Map(
    rows
      .filter((row: any) => unique.includes(row.id))
      .map((row: any) => [row.id, row])
  );
  if (byId.size !== unique.length)
    fail("One or more products are not available", "NOT_FOUND");
  if (rows.some((row: any) => unique.includes(row.id) && !row.active))
    fail("Choose active products only");
  return byId;
}

async function protectDistributorReservations(
  tx: any,
  lines: Array<{ productId: number; qtyBase: number }>,
  source: any
) {
  const quantities = new Map<number, number>();
  for (const line of lines)
    quantities.set(
      line.productId,
      (quantities.get(line.productId) ?? 0) + line.qtyBase
    );
  const productIds = [...quantities.keys()].sort((a, b) => a - b);
  const [physicalRows, heldRows] = await Promise.all([
    tx
      .select({
        productId: stockLedger.productId,
        qty: sql<number>`coalesce(sum(${stockLedger.qty}), 0)`,
      })
      .from(stockLedger)
      .where(inArray(stockLedger.productId, productIds))
      .groupBy(stockLedger.productId),
    tx
      .select({
        productId: distributorReservations.productId,
        qty: sql<number>`coalesce(sum(${distributorReservations.qtyBase}), 0)`,
      })
      .from(distributorReservations)
      .where(
        and(
          inArray(distributorReservations.productId, productIds),
          eq(distributorReservations.status, "active"),
          source?.channel === "distributor"
            ? ne(distributorReservations.docId, source.id)
            : undefined
        )
      )
      .groupBy(distributorReservations.productId),
  ]);
  const physical = new Map<number, number>(
    physicalRows.map(
      (row: any) =>
        [Number(row.productId), Number(row.qty ?? 0)] as [number, number]
    )
  );
  const held = new Map<number, number>(
    heldRows.map(
      (row: any) =>
        [Number(row.productId), Number(row.qty ?? 0)] as [number, number]
    )
  );
  if (source?.channel === "distributor") {
    const ownRows = await tx
      .select()
      .from(distributorReservations)
      .where(
        and(
          eq(distributorReservations.docId, source.id),
          eq(distributorReservations.status, "active")
        )
      );
    const own = new Map<number, number>(
      ownRows.map(
        (row: any) =>
          [Number(row.productId), Number(row.qtyBase)] as [number, number]
      )
    );
    for (const [productId, quantity] of quantities) {
      if (Math.abs((own.get(productId) ?? 0) - quantity) > 0.0005)
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "An invoice must consume the exact quantities reserved by its distributor order.",
        });
    }
    if (own.size !== quantities.size)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "An invoice must consume the exact products reserved by its distributor order.",
      });
  }
  for (const [productId, quantity] of quantities) {
    const available =
      (physical.get(productId) ?? 0) - (held.get(productId) ?? 0);
    if ((held.get(productId) ?? 0) > 0 && available + 0.0005 < quantity)
      throw new TRPCError({
        code: "CONFLICT",
        message: "Stock is reserved for another active distributor order.",
      });
  }
}

async function consumeDistributorReservations(tx: any, orderId: number) {
  const holds = await tx.select().from(distributorReservations)
    .where(
      and(
        eq(distributorReservations.docId, orderId),
        eq(distributorReservations.status, "active")
      )
    ).orderBy(asc(distributorReservations.productId)).for("update");
  for (const hold of holds) {
    const [product] = await tx.select().from(products).where(eq(products.id, hold.productId)).for("update");
    if (!product) fail("Reserved product no longer exists", "CONFLICT");
    const consumed = Math.min(Number(product.distributorStockLimit), Number(hold.qtyBase));
    await tx.update(products).set({ distributorStockLimit: Math.max(0, Number(product.distributorStockLimit) - consumed) }).where(eq(products.id, product.id));
    await tx.update(distributorReservations).set({ status: "consumed", allocationConsumed: consumed }).where(eq(distributorReservations.id, hold.id));
  }
}

async function releaseDistributorReservations(tx: any, orderId: number) {
  const holds = await tx.select().from(distributorReservations)
    .where(
      and(
        eq(distributorReservations.docId, orderId),
        inArray(distributorReservations.status, ["active", "consumed"])
      )
    ).orderBy(asc(distributorReservations.productId)).for("update");
  for (const hold of holds) {
    if (hold.status === "consumed" && Number(hold.allocationConsumed) > 0) {
      const [product] = await tx.select().from(products).where(eq(products.id, hold.productId)).for("update");
      if (product) await tx.update(products).set({ distributorStockLimit: Number(product.distributorStockLimit) + Number(hold.allocationConsumed) }).where(eq(products.id, product.id));
    }
    await tx.update(distributorReservations).set({ status: "released", allocationConsumed: 0 }).where(eq(distributorReservations.id, hold.id));
  }
}

async function customerOutstanding(tx: any, customerId: number) {
  const [customer] = await tx
    .select()
    .from(customers)
    .where(eq(customers.id, customerId))
    .for("update");
  if (!customer || !customer.active)
    fail("Customer is inactive or missing", "NOT_FOUND");
  const invoiceRows = await tx
    .select({ total: salesDocs.total })
    .from(salesDocs)
    .where(
      and(
        eq(salesDocs.customerId, customerId),
        eq(salesDocs.docType, "invoice"),
        ne(salesDocs.status, "cancelled")
      )
    );
  const receiptRows = await tx
    .select({ amount: payments.amount })
    .from(payments)
    .where(
      and(
        eq(payments.partyType, "customer"),
        eq(payments.partyId, customerId),
        eq(payments.type, "receipt")
      )
    );
  const invoices = invoiceRows.reduce(
    (sum: number, row: any) => sum + Number(row.total || 0),
    0
  );
  const receipts = receiptRows.reduce(
    (sum: number, row: any) => sum + Number(row.amount || 0),
    0
  );
  return {
    customer,
    outstanding: Number(customer.openingBalance || 0) + invoices - receipts,
  };
}

async function validateSource(
  tx: any,
  sourceDocId: number,
  targetType: "order" | "invoice",
  customerId: number
) {
  const [source] = await tx
    .select()
    .from(salesDocs)
    .where(eq(salesDocs.id, sourceDocId))
    .for("update");
  if (!source) fail("Source document not found", "NOT_FOUND");
  if (source.customerId !== customerId)
    fail("Source and target customer must match", "BAD_REQUEST");
  if (!sourceAllowed(source.docType, targetType))
    fail(`Cannot convert ${source.docType} to ${targetType}`, "BAD_REQUEST");
  if (["cancelled", "rejected"].includes(source.status))
    fail("Source document is not valid for conversion", "CONFLICT");
  const converted = await tx
    .select({ id: salesDocs.id })
    .from(salesDocs)
    .where(eq(salesDocs.sourceDocId, sourceDocId))
    .limit(1);
  if (converted.length)
    fail("Source document has already been converted", "CONFLICT");
  return source;
}

async function hydrateDoc(tx: any, row: any) {
  const [customer] = await tx
    .select()
    .from(customers)
    .where(eq(customers.id, row.customerId));
  const [godown] = row.godownId
    ? await tx.select().from(godowns).where(eq(godowns.id, row.godownId))
    : [];
  const items = await tx
    .select({
      item: salesDocItems,
      productName: products.name,
      stockUnit: products.stockUnit,
      hsnCode: products.hsnCode,
    })
    .from(salesDocItems)
    .leftJoin(products, eq(products.id, salesDocItems.productId))
    .where(eq(salesDocItems.docId, row.id));
  return {
    ...row,
    customer,
    godown,
    items: items.map((entry: any) => ({
      ...entry.item,
      productName: entry.productName,
      stockUnit: entry.stockUnit,
      hsnCode: entry.item.hsnCode ?? entry.hsnCode,
    })),
  };
}

const read = guard("sales", "read");
const write = guard("sales", "write");

export const salesRouter = {
  list: read
    .input(
      z.object({
        docType,
        customerId: z.number().int().positive().optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
      })
    )
    .query(async ({ input }) => {
      const database = await db();
      const predicates = [eq(salesDocs.docType, input.docType)];
      if (input.customerId)
        predicates.push(eq(salesDocs.customerId, input.customerId));
      if (input.from) predicates.push(gte(salesDocs.docDate, input.from));
      if (input.to) predicates.push(lte(salesDocs.docDate, input.to));
      const rows = await database
        .select({ doc: salesDocs, customerName: customers.name })
        .from(salesDocs)
        .leftJoin(customers, eq(customers.id, salesDocs.customerId))
        .where(and(...predicates))
        .orderBy(desc(salesDocs.docDate), desc(salesDocs.id));
      return rows.map((row: any) => ({
        ...row.doc,
        customerName: row.customerName,
      }));
    }),

  get: read
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const database = await db();
      const [row] = await database
        .select()
        .from(salesDocs)
        .where(eq(salesDocs.id, input.id));
      if (!row) fail("Sales document not found", "NOT_FOUND");
      const result = await hydrateDoc(database, row);
      return { ...result, company: await company() };
    }),

  create: write.input(createInput).mutation(async ({ input, ctx }) => {
    const database = await db();
    const result = await database.transaction(
      async (tx: any) => {
        const settings = await company(tx);
        const { customer } = await customerOutstanding(tx, input.customerId);
        if (input.docType === "invoice" && !input.godownId)
          fail("An invoice needs a godown");
        if (input.sourceDocId && input.docType === "quotation")
          fail("Quotations cannot be converted from another document");
        const source = input.sourceDocId
          ? await validateSource(
              tx,
              input.sourceDocId,
              input.docType as "order" | "invoice",
              input.customerId
            )
          : null;
        if (input.godownId) {
          const [godown] = await tx
            .select()
            .from(godowns)
            .where(eq(godowns.id, input.godownId));
          if (!godown || !godown.active)
            fail("Godown is inactive or missing", "NOT_FOUND");
        }
        const interstate = isInterstate(
          settings.stateCode,
          input.placeOfSupplyCode
        );
        const byProduct = await productRows(
          tx,
          input.items.map(item => item.productId)
        );
        const lines = input.items.map(item => {
          const product: any = byProduct.get(item.productId)!;
          const qtyBase = toBase(
            item.enteredQty,
            item.enteredUnit as EntryUnit,
            product.stockUnit as StockUnit,
            Number(product.density)
          );
          if (!Number.isFinite(qtyBase) || qtyBase <= 0)
            fail(`Invalid quantity for ${product.name}`);
          const line = calcLine({
            qtyBase,
            stockUnit: product.stockUnit as StockUnit,
            rate: item.rate,
            discountPct: item.discountPct,
            gstRate: item.gstRate ?? Number(product.gstRate),
            interstate,
          });
          return {
            ...item,
            product,
            qtyBase,
            ...line,
            gstRate: item.gstRate ?? Number(product.gstRate),
          };
        });
        if (input.docType === "invoice")
          await protectDistributorReservations(
            tx,
            lines.map(line => ({
              productId: line.productId,
              qtyBase: line.qtyBase,
            })),
            source
          );
        const totals = calcDoc(lines, input.otherCharges);
        if (
          input.docType === "invoice" &&
          Number(customer.creditLimit || 0) > 0
        ) {
          const projected =
            Number(customer.openingBalance || 0) +
            totals.total +
            (
              await tx
                .select({ total: salesDocs.total })
                .from(salesDocs)
                .where(
                  and(
                    eq(salesDocs.customerId, input.customerId),
                    eq(salesDocs.docType, "invoice"),
                    ne(salesDocs.status, "cancelled")
                  )
                )
            ).reduce((s: number, r: any) => s + Number(r.total || 0), 0) -
            (
              await tx
                .select({ amount: payments.amount })
                .from(payments)
                .where(
                  and(
                    eq(payments.partyType, "customer"),
                    eq(payments.partyId, input.customerId),
                    eq(payments.type, "receipt")
                  )
                )
            ).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
          const canOverride =
            ctx.user.role === "admin" || ctx.user.role === "accounts";
          if (
            projected > Number(customer.creditLimit) &&
            !(input.overrideCredit && canOverride)
          )
            fail(
              `CREDIT_LIMIT: projected balance ₹${projected.toFixed(2)} exceeds limit ₹${Number(customer.creditLimit).toFixed(2)}`
            );
        }
        const prefix =
          input.docType === "quotation"
            ? "QUO"
            : input.docType === "order"
              ? "SO"
              : "INV";
        const no = await nextNo(tx, prefix, input.docDate);
        const status =
          input.docType === "quotation"
            ? "draft"
            : input.docType === "order"
              ? "confirmed"
              : "issued";
        const terms =
          input.terms ??
          (input.docType === "quotation"
            ? settings.quotationTerms
            : settings.invoiceTerms) ??
          undefined;
        const due = new Date(`${input.docDate}T12:00:00Z`);
        due.setUTCDate(due.getUTCDate() + Number(customer.creditDays ?? 30));
        const dueDate =
          input.dueDate ??
          (input.docType === "invoice"
            ? due.toISOString().slice(0, 10)
            : undefined);
        if (dueDate && dueDate < input.docDate)
          fail("Due date cannot precede document date");
        const [inserted] = await tx
          .insert(salesDocs)
          .values({
            docType: input.docType,
            docNo: no,
            docDate: input.docDate,
            dueDate,
            customerId: input.customerId,
            godownId: input.godownId,
            placeOfSupplyCode: input.placeOfSupplyCode,
            isInterstate: interstate,
            status,
            gross: totals.gross,
            discount: totals.discount,
            taxable: totals.taxable,
            cgst: totals.cgst,
            sgst: totals.sgst,
            igst: totals.igst,
            otherCharges: totals.otherCharges,
            roundOff: totals.roundOff,
            total: totals.total,
            sourceDocId: input.sourceDocId,
            notes: input.notes,
            terms,
            createdBy: ctx.user.id,
          })
          .$returningId();
        const id = Number(inserted.id);
        let cogs = 0;
        const itemValues = [] as any[];
        for (const line of lines) {
          let issue:
            | { cost: number; costRate: number; batchNo: string }
            | undefined;
          if (input.docType === "invoice")
            issue = await issueStock(tx, {
              productId: line.productId,
              godownId: input.godownId!,
              qtyBase: line.qtyBase,
              txDate: input.docDate,
              refType: "sales",
              refId: id,
              refNo: no,
              createdBy: ctx.user.id,
            });
          const lineCogs = issue?.cost ?? 0;
          cogs += lineCogs;
          itemValues.push({
            docId: id,
            productId: line.productId,
            description: line.description,
            hsnCode: line.product.hsnCode,
            enteredQty: line.enteredQty,
            enteredUnit: line.enteredUnit,
            qtyBase: line.qtyBase,
            rate: line.rate,
            discountPct: line.discountPct,
            gstRate: line.gstRate,
            gross: line.gross,
            taxable: line.taxable,
            cgst: line.cgst,
            sgst: line.sgst,
            igst: line.igst,
            lineTotal: line.total,
            costRate: issue?.costRate ?? 0,
            cogs: lineCogs,
            batchNo: issue?.batchNo ?? null,
          });
        }
        await tx.insert(salesDocItems).values(itemValues);
        if (input.docType === "invoice")
          await tx.update(salesDocs).set({ cogs }).where(eq(salesDocs.id, id));
        if (input.docType === "invoice" && source?.channel === "distributor")
          await consumeDistributorReservations(tx, source.id);
        if (source)
          await tx
            .update(salesDocs)
            .set({
              status: source.docType === "order" ? "invoiced" : "converted",
            })
            .where(eq(salesDocs.id, source.id));
        return {
          id,
          docNo: no,
          docType: input.docType,
          total: totals.total,
          largeInvoiceThreshold: Number(settings.largeInvoiceThreshold || 0),
        };
      },
      { isolationLevel: "read committed" }
    );
    if (result.docType === "invoice") {
      const largeInvoiceAlert =
        result.largeInvoiceThreshold > 0 &&
        result.total >= result.largeInvoiceThreshold
          ? pushNotification({
              type: "large_invoice",
              title: `Large invoice ${result.docNo}`,
              body: `Invoice ${result.docNo} totals ₹${result.total.toFixed(2)}.`,
              link: `/sales/invoices/${result.id}`,
              dedupeKey: `large-invoice-${result.id}`,
            })
          : Promise.resolve();
      await Promise.allSettled([checkLowStock(), largeInvoiceAlert]);
    }
    return { id: result.id };
  }),

  setStatus: write
    .input(
      z.object({
        id: z.number().int().positive(),
        status: z.enum(["draft", "sent", "accepted", "rejected", "cancelled"]),
      })
    )
    .mutation(async ({ input }) => {
      const database = await db();
      return database.transaction(async (tx: any) => {
        const [doc] = await tx
          .select()
          .from(salesDocs)
          .where(eq(salesDocs.id, input.id))
          .for("update");
        if (!doc) fail("Sales document not found", "NOT_FOUND");
        if (
          doc.docType === "quotation" &&
          !["draft", "sent", "accepted", "rejected"].includes(input.status)
        )
          fail("Invalid quotation status");
        if (doc.docType === "order" && input.status !== "cancelled")
          fail("Orders can only be cancelled here");
        if (doc.docType === "invoice") fail("Issued invoices cannot be edited");
        if (doc.status === "cancelled" || doc.status === "rejected")
          fail("Document is already closed", "CONFLICT");
        if (doc.docType === "order" && doc.status === "invoiced")
          fail("An invoiced order cannot be cancelled", "CONFLICT");
        if (doc.docType === "quotation") {
          const transitions: Record<string, string[]> = {
            draft: ["draft", "sent", "rejected"],
            sent: ["sent", "accepted", "rejected"],
            accepted: ["accepted"],
            converted: [],
          };
          if (!transitions[doc.status]?.includes(input.status))
            fail(
              `Cannot move quotation from ${doc.status} to ${input.status}`,
              "CONFLICT"
            );
        }
        await tx
          .update(salesDocs)
          .set({ status: input.status })
          .where(eq(salesDocs.id, input.id));
        if (doc.docType === "order" && input.status === "cancelled")
          await releaseDistributorReservations(tx, doc.id);
        return { id: input.id, status: input.status };
      });
    }),

  cancelInvoice: write
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const database = await db();
      return database.transaction(async (tx: any) => {
        const [invoice] = await tx
          .select()
          .from(salesDocs)
          .where(eq(salesDocs.id, input.id))
          .for("update");
        if (!invoice || invoice.docType !== "invoice")
          fail("Invoice not found", "NOT_FOUND");
        if (invoice.status === "cancelled")
          fail("Invoice is already cancelled", "CONFLICT");
        if (invoice.status !== "issued")
          fail("Only issued invoices can be cancelled");
        const linkedPayments = await tx
          .select({ id: payments.id })
          .from(payments)
          .where(
            and(
              eq(payments.partyType, "customer"),
              eq(payments.partyId, invoice.customerId),
              eq(payments.refType, "invoice"),
              eq(payments.refId, invoice.id)
            )
          )
          .limit(1);
        if (linkedPayments.length)
          fail(
            "Invoice has linked payments and cannot be cancelled",
            "CONFLICT"
          );
        const activeDispatches = await tx
          .select({ id: dispatches.id })
          .from(dispatches)
          .where(
            and(
              eq(dispatches.invoiceId, invoice.id),
              eq(dispatches.status, "pending")
            )
          )
          .limit(1);
        const inTransit = await tx
          .select({ id: dispatches.id })
          .from(dispatches)
          .where(
            and(
              eq(dispatches.invoiceId, invoice.id),
              eq(dispatches.status, "in_transit")
            )
          )
          .limit(1);
        const delivered = await tx
          .select({ id: dispatches.id })
          .from(dispatches)
          .where(
            and(
              eq(dispatches.invoiceId, invoice.id),
              eq(dispatches.status, "delivered")
            )
          )
          .limit(1);
        if (activeDispatches.length || inTransit.length || delivered.length)
          fail(
            "Invoice has an active or delivered dispatch and cannot be cancelled",
            "CONFLICT"
          );
        await reverseLedger(
          tx,
          "sales",
          invoice.id,
          invoice.docDate,
          ctx.user.id
        );
        await tx
          .update(salesDocs)
          .set({ status: "cancelled" })
          .where(eq(salesDocs.id, invoice.id));
        if (invoice.sourceDocId) {
          const [source] = await tx.select().from(salesDocs).where(eq(salesDocs.id, invoice.sourceDocId)).for("update");
          if (source?.channel === "distributor" && source.docType === "order")
            await tx.update(salesDocs).set({ status: "cancelled" }).where(eq(salesDocs.id, source.id));
          await releaseDistributorReservations(tx, invoice.sourceDocId);
        }
        return { id: invoice.id, status: "cancelled" };
      });
    }),
};
