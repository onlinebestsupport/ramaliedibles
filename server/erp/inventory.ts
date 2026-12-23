import { and, asc, desc, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { godowns, products, stockLedger } from "../../drizzle/schema";
import {
  priceFactor,
  toBase,
  type EntryUnit,
  type StockUnit,
} from "../../shared/erp";
import { balances, db, guard, issueStock, receiveStock } from "./core";
import { router } from "../_core/trpc";

const id = z.number().int().positive();
const date = z.iso.date();
const filterInput = z
  .object({ godownId: id.optional(), productId: id.optional() })
  .optional();
const adjustInput = z.object({
  productId: id,
  godownId: id,
  qty: z
    .number()
    .finite()
    .refine(value => value !== 0, "Quantity cannot be zero."),
  unit: z.enum(["ml", "L", "g", "kg", "pcs"]),
  costRate: z.number().finite().min(0),
  txDate: date,
  batchNo: z.string().trim().max(40).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
});
const transferInput = z.object({
  productId: id,
  fromGodownId: id,
  toGodownId: id,
  qty: z.number().finite().positive(),
  unit: z.enum(["ml", "L", "g", "kg", "pcs"]),
  txDate: date,
  note: z.string().trim().max(300).optional().nullable(),
});

function whereForLedger(
  input: { godownId?: number; productId?: number } | undefined
) {
  return input && (input.godownId || input.productId)
    ? and(
        input.godownId ? eq(stockLedger.godownId, input.godownId) : undefined,
        input.productId ? eq(stockLedger.productId, input.productId) : undefined
      )
    : undefined;
}

export const inventoryRouter = router({
  balances: guard("inventory", "read")
    .input(filterInput)
    .query(async ({ input }) => {
      const rows = await balances();
      return rows.filter(
        row =>
          (input?.godownId ? row.godownId === input.godownId : true) &&
          (input?.productId ? row.productId === input.productId : true)
      );
    }),
  batches: guard("inventory", "read")
    .input(filterInput)
    .query(async ({ input }) => {
      const d = await db();
      const rows = await d
        .select({
          productId: stockLedger.productId,
          godownId: stockLedger.godownId,
          batchNo: stockLedger.batchNo,
          qty: sql<number>`coalesce(sum(${stockLedger.qty}),0)`,
          value: sql<number>`coalesce(sum(${stockLedger.qty} * ${stockLedger.costRate}),0)`,
          mfgDate: sql<string | null>`max(${stockLedger.mfgDate})`,
          expiryDate: sql<string | null>`max(${stockLedger.expiryDate})`,
          productName: products.name,
          sku: products.sku,
          stockUnit: products.stockUnit,
          godownName: godowns.name,
        })
        .from(stockLedger)
        .innerJoin(products, eq(products.id, stockLedger.productId))
        .innerJoin(godowns, eq(godowns.id, stockLedger.godownId))
        .where(whereForLedger(input))
        .groupBy(
          stockLedger.productId,
          stockLedger.godownId,
          stockLedger.batchNo,
          products.name,
          products.sku,
          products.stockUnit,
          godowns.name
        )
        .orderBy(desc(sql`max(${stockLedger.txDate})`), stockLedger.batchNo);
      return rows
        .map(row => ({
          ...row,
          qty: Number(row.qty),
          costRate: Number(row.qty)
            ? Number(row.value) / Number(row.qty)
            : 0,
          mfgDate: row.mfgDate ?? null,
          expiryDate: row.expiryDate ?? null,
        }))
        .filter(row => Math.abs(row.qty) > 0.0005);
    }),
  ledger: guard("inventory", "read")
    .input(filterInput)
    .query(async ({ input }) => {
      const d = await db();
      const rows = await d
        .select({
          id: stockLedger.id,
          productId: stockLedger.productId,
          godownId: stockLedger.godownId,
          batchNo: stockLedger.batchNo,
          qty: stockLedger.qty,
          costRate: stockLedger.costRate,
          refType: stockLedger.refType,
          refId: stockLedger.refId,
          refNo: stockLedger.refNo,
          txDate: stockLedger.txDate,
          mfgDate: stockLedger.mfgDate,
          expiryDate: stockLedger.expiryDate,
          note: stockLedger.note,
          productName: products.name,
          stockUnit: products.stockUnit,
          godownName: godowns.name,
        })
        .from(stockLedger)
        .innerJoin(products, eq(products.id, stockLedger.productId))
        .innerJoin(godowns, eq(godowns.id, stockLedger.godownId))
        .where(whereForLedger(input))
        .orderBy(desc(stockLedger.txDate), desc(stockLedger.id));
      return rows.map(row => ({
        ...row,
        qty: Number(row.qty),
        costRate: Number(row.costRate),
      }));
    }),
  adjust: guard("inventory", "write")
    .input(adjustInput)
    .mutation(async ({ input, ctx }) => {
      const d = await db();
      return d.transaction(async tx => {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, input.productId))
          .for("update");
        if (!product)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Product not found.",
          });
        const qtyBase = toBase(
          input.qty,
          input.unit as EntryUnit,
          product.stockUnit as StockUnit,
          Number(product.density)
        );
        if (!Number.isFinite(qtyBase) || qtyBase === 0)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Quantity converts to zero; check unit and value.",
          });
        const refNo = `ADJ-${input.txDate}-${input.productId}`;
        if (qtyBase > 0)
          await receiveStock(tx, {
            productId: input.productId,
            godownId: input.godownId,
            qtyBase,
            costRate: input.costRate,
            batchNo: input.batchNo ?? refNo,
            txDate: input.txDate,
            refType: "adjustment",
            refId: null,
            refNo,
            note: input.note ?? undefined,
            createdBy: ctx.user.id,
          });
        else
          await issueStock(tx, {
            productId: input.productId,
            godownId: input.godownId,
            qtyBase: Math.abs(qtyBase),
            batchNo: input.batchNo ?? undefined,
            txDate: input.txDate,
            refType: "adjustment",
            refId: null,
            refNo,
            note: input.note ?? undefined,
            createdBy: ctx.user.id,
          });
        return { posted: true, qtyBase };
      });
    }),
  transfer: guard("inventory", "write")
    .input(transferInput)
    .mutation(async ({ input, ctx }) => {
      if (input.fromGodownId === input.toGodownId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Choose two different godowns.",
        });
      const d = await db();
      return d.transaction(async tx => {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, input.productId))
          .for("update");
        if (!product)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Product not found.",
          });
        const qtyBase = toBase(
          input.qty,
          input.unit as EntryUnit,
          product.stockUnit as StockUnit,
          Number(product.density)
        );
        if (!Number.isFinite(qtyBase) || qtyBase <= 0)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Transfer quantity must be positive.",
          });
        const refNo = `TRF-${input.txDate}-${input.productId}`;
        const issued = await issueStock(tx, {
          productId: input.productId,
          godownId: input.fromGodownId,
          qtyBase,
          txDate: input.txDate,
          refType: "transfer_out",
          refId: null,
          refNo,
          note: input.note ?? undefined,
          createdBy: ctx.user.id,
        });
        for (const allocation of issued.allocations) {
          await receiveStock(tx, {
            productId: input.productId,
            godownId: input.toGodownId,
            ...allocation,
            txDate: input.txDate,
            refType: "transfer_in",
            refId: null,
            refNo,
            note: input.note ?? undefined,
            createdBy: ctx.user.id,
          });
        }
        return { posted: true, qtyBase, costRate: issued.costRate };
      });
    }),
  lowStock: guard("inventory", "read").query(async () => {
    const d = await db();
    const [productsRows, rows] = await Promise.all([
      d
        .select()
        .from(products)
        .where(eq(products.active, true))
        .orderBy(products.name),
      balances(d),
    ]);
    return productsRows
      .map(product => ({
        ...product,
        qty: rows
          .filter(row => row.productId === product.id)
          .reduce((sum, row) => sum + Number(row.qty), 0),
      }))
      .filter(
        product =>
          Number(product.reorderLevel) > 0 &&
          product.qty < Number(product.reorderLevel)
      );
  }),
});
