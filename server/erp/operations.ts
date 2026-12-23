import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";

import {
  godowns,
  products,
  productionBatches,
  productionItems,
  purchaseItems,
  purchaseOrderItems,
  purchaseOrders,
  purchases,
  recipeItems,
  recipes,
  suppliers,
} from "../../drizzle/schema";
import {
  calcDoc,
  calcLine,
  isInterstate,
  priceFactor,
  toBase,
  type EntryUnit,
} from "../../shared/erp";
import {
  guard,
  company,
  db,
  issueStock,
  nextNo,
  receiveStock,
  reverseLedger,
  type Tx,
} from "./core";
import { router } from "../_core/trpc";

const dateSchema = z.iso.date();
const entryUnitSchema = z.enum(["ml", "L", "g", "kg", "pcs"]);
const purchaseLineSchema = z.object({
  productId: z.number().int().positive(),
  enteredQty: z.number().finite().positive(),
  enteredUnit: entryUnitSchema,
  rate: z.number().finite().nonnegative(),
  discountPct: z.number().finite().min(0).max(100).default(0),
  gstRate: z.number().finite().min(0).max(100).optional(),
});
const billLineSchema = purchaseLineSchema.extend({
  batchNo: z.string().trim().max(40).optional(),
  mfgDate: dateSchema.optional(),
  expiryDate: dateSchema.optional(),
});

function insertedId(result: { insertId: number | bigint }): number {
  return Number(result.insertId);
}

function bad(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

async function supplierOrThrow(tx: Tx, supplierId: number) {
  const [supplier] = await tx
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, supplierId));
  if (!supplier || !supplier.active) bad("Choose an active supplier.");
  return supplier;
}

async function godownOrThrow(tx: Tx, godownId: number) {
  const [godown] = await tx
    .select()
    .from(godowns)
    .where(eq(godowns.id, godownId));
  if (!godown || !godown.active) bad("Choose an active godown.");
  return godown;
}

async function productOrThrow(tx: Tx, productId: number) {
  const [product] = await tx
    .select()
    .from(products)
    .where(eq(products.id, productId));
  if (!product || !product.active) bad("Choose an active product.");
  return product;
}

function lineValues(
  product: { stockUnit: "ml" | "g" | "pcs"; density: number; gstRate: number },
  line: z.infer<typeof purchaseLineSchema>,
  interstate: boolean
) {
  const qtyBase = toBase(
    line.enteredQty,
    line.enteredUnit as EntryUnit,
    product.stockUnit,
    product.density
  );
  if (!Number.isFinite(qtyBase) || qtyBase <= 0)
    bad("Every purchase quantity must be positive and use a compatible unit.");
  const calculated = calcLine({
    qtyBase,
    stockUnit: product.stockUnit,
    rate: line.rate,
    discountPct: line.discountPct,
    gstRate: line.gstRate ?? product.gstRate,
    interstate,
  });
  return { qtyBase, calculated };
}

export const purchasesRouter = router({
  orders: router({
    list: guard("purchases").query(async () => {
      const d = await db();
      return d
        .select({
          id: purchaseOrders.id,
          poNo: purchaseOrders.poNo,
          poDate: purchaseOrders.poDate,
          expectedDate: purchaseOrders.expectedDate,
          supplierId: purchaseOrders.supplierId,
          supplierName: suppliers.name,
          status: purchaseOrders.status,
          taxable: purchaseOrders.taxable,
          taxTotal: purchaseOrders.taxTotal,
          total: purchaseOrders.total,
          createdAt: purchaseOrders.createdAt,
        })
        .from(purchaseOrders)
        .leftJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
        .orderBy(desc(purchaseOrders.poDate), desc(purchaseOrders.id));
    }),

    get: guard("purchases")
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const d = await db();
        const [row] = await d
          .select()
          .from(purchaseOrders)
          .where(eq(purchaseOrders.id, input.id));
        if (!row)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Purchase order not found.",
          });
        const [supplier] = await d
          .select()
          .from(suppliers)
          .where(eq(suppliers.id, row.supplierId));
        const items = await d
          .select({
            id: purchaseOrderItems.id,
            productId: purchaseOrderItems.productId,
            productName: products.name,
            stockUnit: products.stockUnit,
            enteredQty: purchaseOrderItems.enteredQty,
            enteredUnit: purchaseOrderItems.enteredUnit,
            qtyBase: purchaseOrderItems.qtyBase,
            rate: purchaseOrderItems.rate,
            discountPct: purchaseOrderItems.discountPct,
            gstRate: purchaseOrderItems.gstRate,
            taxable: purchaseOrderItems.taxable,
            taxAmount: purchaseOrderItems.taxAmount,
            lineTotal: purchaseOrderItems.lineTotal,
          })
          .from(purchaseOrderItems)
          .innerJoin(products, eq(products.id, purchaseOrderItems.productId))
          .where(eq(purchaseOrderItems.poId, input.id));
        return { ...row, supplier, items };
      }),

    create: guard("purchases", "write")
      .input(
        z.object({
          supplierId: z.number().int().positive(),
          poDate: dateSchema,
          expectedDate: dateSchema.optional(),
          notes: z.string().max(2000).optional(),
          items: z.array(purchaseLineSchema).min(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const result = await db().then(database =>
          database.transaction(async tx => {
            const supplier = await supplierOrThrow(tx, input.supplierId);
            const business = await company(tx);
            const interstate = isInterstate(
              business.stateCode,
              supplier.stateCode
            );
            const lines = [] as Array<{
              productId: number;
              enteredQty: number;
              enteredUnit: string;
              qtyBase: number;
              rate: number;
              discountPct: number;
              gstRate: number;
              taxable: number;
              taxAmount: number;
              lineTotal: number;
            }>;
            for (const line of input.items) {
              const product = await productOrThrow(tx, line.productId);
              const { qtyBase, calculated } = lineValues(
                product,
                line,
                interstate
              );
              lines.push({
                productId: line.productId,
                enteredQty: line.enteredQty,
                enteredUnit: line.enteredUnit,
                qtyBase,
                rate: line.rate,
                discountPct: line.discountPct,
                gstRate: line.gstRate ?? product.gstRate,
                taxable: calculated.taxable,
                taxAmount: calculated.tax,
                lineTotal: calculated.total,
              });
            }
            const totals = calcDoc(
              lines.map(line => ({
                gross: line.taxable + (line.discountPct ? 0 : 0),
                discount: 0,
                taxable: line.taxable,
                cgst: interstate ? 0 : line.taxAmount / 2,
                sgst: interstate ? 0 : line.taxAmount / 2,
                igst: interstate ? line.taxAmount : 0,
                tax: line.taxAmount,
                total: line.lineTotal,
              }))
            );
            const poNo = await nextNo(tx, "PO", input.poDate);
            const inserted = await tx.insert(purchaseOrders).values({
              poNo,
              poDate: input.poDate,
              expectedDate: input.expectedDate,
              supplierId: input.supplierId,
              status: "ordered",
              isInterstate: interstate,
              taxable: totals.taxable,
              taxTotal: totals.tax,
              total: totals.total,
              notes: input.notes,
              createdBy: ctx.user.id,
            });
            const id = insertedId(inserted[0]);
            await tx.insert(purchaseOrderItems).values(
              lines.map(line => ({
                poId: id,
                productId: line.productId,
                enteredQty: line.enteredQty,
                enteredUnit: line.enteredUnit,
                qtyBase: line.qtyBase,
                rate: line.rate,
                discountPct: line.discountPct,
                gstRate: line.gstRate,
                taxable: line.taxable,
                taxAmount: line.taxAmount,
                lineTotal: line.lineTotal,
              }))
            );
            return { id, poNo };
          })
        );
        return result;
      }),

    setStatus: guard("purchases", "write")
      .input(
        z.object({
          id: z.number().int().positive(),
          status: z.literal("cancelled"),
        })
      )
      .mutation(async ({ input }) =>
        db().then(database =>
          database.transaction(async tx => {
            const [row] = await tx
              .select()
              .from(purchaseOrders)
              .where(eq(purchaseOrders.id, input.id))
              .for("update");
            if (!row)
              throw new TRPCError({
                code: "NOT_FOUND",
                message: "Purchase order not found.",
              });
            if (row.status === "cancelled")
              bad("This purchase order is already cancelled.");
            if (row.status === "received")
              bad("A received purchase order cannot be cancelled.");
            await tx
              .update(purchaseOrders)
              .set({ status: "cancelled" })
              .where(eq(purchaseOrders.id, input.id));
            return { id: input.id, status: "cancelled" as const };
          })
        )
      ),
  }),

  bills: router({
    list: guard("purchases").query(async () => {
      const d = await db();
      return d
        .select({
          id: purchases.id,
          purchaseNo: purchases.purchaseNo,
          grnNo: purchases.grnNo,
          supplierBillNo: purchases.supplierBillNo,
          billDate: purchases.billDate,
          supplierId: purchases.supplierId,
          supplierName: suppliers.name,
          godownId: purchases.godownId,
          godownName: godowns.name,
          total: purchases.total,
          paidAmount: purchases.paidAmount,
          status: purchases.status,
          createdAt: purchases.createdAt,
        })
        .from(purchases)
        .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
        .leftJoin(godowns, eq(godowns.id, purchases.godownId))
        .orderBy(desc(purchases.billDate), desc(purchases.id));
    }),

    get: guard("purchases")
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const d = await db();
        const [row] = await d
          .select()
          .from(purchases)
          .where(eq(purchases.id, input.id));
        if (!row)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Purchase bill not found.",
          });
        const [supplier] = await d
          .select()
          .from(suppliers)
          .where(eq(suppliers.id, row.supplierId));
        const [godown] = await d
          .select()
          .from(godowns)
          .where(eq(godowns.id, row.godownId));
        const items = await d
          .select({
            id: purchaseItems.id,
            productId: purchaseItems.productId,
            productName: products.name,
            stockUnit: products.stockUnit,
            enteredQty: purchaseItems.enteredQty,
            enteredUnit: purchaseItems.enteredUnit,
            qtyBase: purchaseItems.qtyBase,
            rate: purchaseItems.rate,
            discountPct: purchaseItems.discountPct,
            gstRate: purchaseItems.gstRate,
            taxable: purchaseItems.taxable,
            cgst: purchaseItems.cgst,
            sgst: purchaseItems.sgst,
            igst: purchaseItems.igst,
            lineTotal: purchaseItems.lineTotal,
            landedRate: purchaseItems.landedRate,
            batchNo: purchaseItems.batchNo,
            mfgDate: purchaseItems.mfgDate,
            expiryDate: purchaseItems.expiryDate,
          })
          .from(purchaseItems)
          .innerJoin(products, eq(products.id, purchaseItems.productId))
          .where(eq(purchaseItems.purchaseId, input.id));
        return { ...row, supplier, godown, items };
      }),

    create: guard("purchases", "write")
      .input(
        z.object({
          supplierId: z.number().int().positive(),
          godownId: z.number().int().positive(),
          billDate: dateSchema,
          supplierBillNo: z.string().trim().max(60).optional(),
          poId: z.number().int().positive().optional(),
          landedCharges: z.number().finite().nonnegative().default(0),
          notes: z.string().max(2000).optional(),
          items: z.array(billLineSchema).min(1),
        })
      )
      .mutation(async ({ input, ctx }) =>
        db().then(database =>
          database.transaction(async tx => {
            const supplier = await supplierOrThrow(tx, input.supplierId);
            const godown = await godownOrThrow(tx, input.godownId);
            const business = await company(tx);
            const supplierBillNo = input.supplierBillNo?.trim() || null;
            if (supplierBillNo) {
              const [duplicate] = await tx
                .select({ id: purchases.id })
                .from(purchases)
                .where(
                  and(
                    eq(purchases.supplierId, input.supplierId),
                    eq(purchases.supplierBillNo, supplierBillNo)
                  )
                )
                .limit(1);
              if (duplicate)
                bad(
                  "A bill with this supplier and bill reference already exists."
                );
            }
            let sourceItems: Array<{
              productId: number;
              enteredQty: number;
              enteredUnit: string;
              rate: number;
              discountPct: number;
              gstRate: number;
            }> = [];
            if (input.poId) {
              const [po] = await tx
                .select()
                .from(purchaseOrders)
                .where(eq(purchaseOrders.id, input.poId))
                .for("update");
              if (!po)
                throw new TRPCError({
                  code: "NOT_FOUND",
                  message: "Purchase order not found.",
                });
              if (po.status !== "ordered")
                bad("Only an open purchase order can be converted to a bill.");
              if (po.supplierId !== input.supplierId)
                bad(
                  "The bill supplier must match the purchase order supplier."
                );
              sourceItems = await tx
                .select({
                  productId: purchaseOrderItems.productId,
                  enteredQty: purchaseOrderItems.enteredQty,
                  enteredUnit: purchaseOrderItems.enteredUnit,
                  rate: purchaseOrderItems.rate,
                  discountPct: purchaseOrderItems.discountPct,
                  gstRate: purchaseOrderItems.gstRate,
                })
                .from(purchaseOrderItems)
                .where(eq(purchaseOrderItems.poId, input.poId));
              if (sourceItems.length !== input.items.length)
                bad(
                  "The converted bill must contain every purchase order line."
                );
              const unmatched = [...input.items];
              for (const source of sourceItems) {
                const index = unmatched.findIndex(
                  line =>
                    line.productId === source.productId &&
                    Math.abs(line.enteredQty - source.enteredQty) <= 0.0005 &&
                    line.enteredUnit === source.enteredUnit &&
                    Math.abs(line.rate - source.rate) <= 0.005
                );
                if (index < 0)
                  bad(
                    "The converted bill must retain the purchase order quantities and rates."
                  );
                unmatched.splice(index, 1);
              }
            }
            const interstate = isInterstate(
              business.stateCode,
              supplier.stateCode
            );
            const lines: Array<{
              productId: number;
              stockUnit: "ml" | "g" | "pcs";
              enteredQty: number;
              enteredUnit: string;
              qtyBase: number;
              rate: number;
              discountPct: number;
              gstRate: number;
              taxable: number;
              cgst: number;
              sgst: number;
              igst: number;
              lineTotal: number;
              batchNo?: string;
              mfgDate?: string;
              expiryDate?: string;
            }> = [];
            for (const line of input.items) {
              const product = await productOrThrow(tx, line.productId);
              const { qtyBase, calculated } = lineValues(
                product,
                line,
                interstate
              );
              lines.push({
                productId: line.productId,
                stockUnit: product.stockUnit,
                enteredQty: line.enteredQty,
                enteredUnit: line.enteredUnit,
                qtyBase,
                rate: line.rate,
                discountPct: line.discountPct,
                gstRate: line.gstRate ?? product.gstRate,
                taxable: calculated.taxable,
                cgst: calculated.cgst,
                sgst: calculated.sgst,
                igst: calculated.igst,
                lineTotal: calculated.total,
                batchNo: line.batchNo?.trim() || undefined,
                mfgDate: line.mfgDate,
                expiryDate: line.expiryDate,
              });
            }
            const calculatedLines = lines.map(line => ({
              gross: line.taxable,
              discount: 0,
              taxable: line.taxable,
              cgst: line.cgst,
              sgst: line.sgst,
              igst: line.igst,
              tax: line.cgst + line.sgst + line.igst,
              total: line.lineTotal,
            }));
            const totals = calcDoc(calculatedLines, input.landedCharges);
            if (input.landedCharges > 0 && totals.taxable <= 0)
              bad("Landed charges need at least one taxable purchase line.");
            const purchaseNo = await nextNo(tx, "PUR", input.billDate);
            const grnNo = await nextNo(tx, "GRN", input.billDate);
            const inserted = await tx.insert(purchases).values({
              purchaseNo,
              grnNo,
              supplierBillNo,
              billDate: input.billDate,
              supplierId: input.supplierId,
              godownId: godown.id,
              poId: input.poId,
              isInterstate: interstate,
              taxable: totals.taxable,
              cgst: totals.cgst,
              sgst: totals.sgst,
              igst: totals.igst,
              landedCharges: input.landedCharges,
              roundOff: totals.roundOff,
              total: totals.total,
              status: "posted",
              notes: input.notes,
              createdBy: ctx.user.id,
            });
            const id = insertedId(inserted[0]);
            const taxableTotal = totals.taxable;
            const purchaseRows = lines.map(line => {
              const allocated =
                taxableTotal > 0
                  ? (input.landedCharges * line.taxable) / taxableTotal
                  : 0;
              const priceQty = line.qtyBase / priceFactor(line.stockUnit);
              return {
                ...line,
                allocated,
                landedRate: Number(
                  ((line.taxable + allocated) / priceQty).toFixed(2)
                ),
              };
            });
            await tx.insert(purchaseItems).values(
              purchaseRows.map(line => ({
                purchaseId: id,
                productId: line.productId,
                enteredQty: line.enteredQty,
                enteredUnit: line.enteredUnit,
                qtyBase: line.qtyBase,
                rate: line.rate,
                discountPct: line.discountPct,
                gstRate: line.gstRate,
                taxable: line.taxable,
                cgst: line.cgst,
                sgst: line.sgst,
                igst: line.igst,
                lineTotal: line.lineTotal,
                landedRate: line.landedRate,
                batchNo: line.batchNo,
                mfgDate: line.mfgDate,
                expiryDate: line.expiryDate,
              }))
            );
            for (const line of purchaseRows) {
              const product = await productOrThrow(tx, line.productId);
              const priceQty = line.qtyBase / priceFactor(product.stockUnit);
              const landedRate = Number(
                ((line.taxable + line.allocated) / priceQty).toFixed(2)
              );
              await receiveStock(tx, {
                productId: line.productId,
                godownId: godown.id,
                qtyBase: line.qtyBase,
                costRate: landedRate,
                batchNo: line.batchNo || grnNo,
                txDate: input.billDate,
                mfgDate: line.mfgDate,
                expiryDate: line.expiryDate,
                refType: "purchase",
                refId: id,
                refNo: purchaseNo,
                note: "Purchase receipt",
                createdBy: ctx.user.id,
              });
            }
            if (input.poId)
              await tx
                .update(purchaseOrders)
                .set({ status: "received" })
                .where(eq(purchaseOrders.id, input.poId));
            return { id, purchaseNo, grnNo };
          })
        )
      ),

    cancel: guard("purchases", "write")
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input, ctx }) =>
        db().then(database =>
          database.transaction(async tx => {
            const [row] = await tx
              .select()
              .from(purchases)
              .where(eq(purchases.id, input.id))
              .for("update");
            if (!row)
              throw new TRPCError({
                code: "NOT_FOUND",
                message: "Purchase bill not found.",
              });
            if (row.status === "cancelled")
              bad("This purchase bill is already cancelled.");
            if (row.paidAmount > 0)
              bad("A bill with payments cannot be cancelled.");
            await reverseLedger(
              tx,
              "purchase",
              row.id,
              row.billDate,
              ctx.user.id
            );
            await tx
              .update(purchases)
              .set({ status: "cancelled" })
              .where(eq(purchases.id, row.id));
            return { id: row.id, status: "cancelled" as const };
          })
        )
      ),
  }),
});

const recipeItemSchema = z.object({
  productId: z.number().int().positive(),
  qtyPerUnit: z.number().finite().positive(),
});

export const productionRouter = router({
  recipes: router({
    list: guard("production").query(async () => {
      const d = await db();
      const rows = await d
        .select({
          id: recipes.id,
          name: recipes.name,
          finishedProductId: recipes.finishedProductId,
          productName: products.name,
          conversionCost: recipes.conversionCost,
          notes: recipes.notes,
          active: recipes.active,
        })
        .from(recipes)
        .innerJoin(products, eq(products.id, recipes.finishedProductId))
        .orderBy(asc(recipes.name));
      const allItems = await d
        .select({
          recipeId: recipeItems.recipeId,
          productId: recipeItems.productId,
          qtyPerUnit: recipeItems.qtyPerUnit,
          productName: products.name,
          stockUnit: products.stockUnit,
        })
        .from(recipeItems)
        .innerJoin(products, eq(products.id, recipeItems.productId));
      return rows.map(row => ({
        ...row,
        items: allItems.filter(item => item.recipeId === row.id),
      }));
    }),

    upsert: guard("production", "write")
      .input(
        z.object({
          id: z.number().int().positive().optional(),
          name: z.string().trim().min(1).max(160),
          finishedProductId: z.number().int().positive(),
          conversionCost: z.number().finite().nonnegative().default(0),
          notes: z.string().max(400).optional(),
          items: z.array(recipeItemSchema).min(1),
        })
      )
      .mutation(async ({ input }) =>
        db().then(database =>
          database.transaction(async tx => {
            const finished = await productOrThrow(tx, input.finishedProductId);
            if (finished.kind !== "finished")
              bad("A recipe must output a finished product.");
            if (input.items.some(item => item.productId === finished.id))
              bad("A recipe component cannot be its own finished product.");
            for (const item of input.items)
              await productOrThrow(tx, item.productId);
            let id = input.id;
            if (id) {
              const [existing] = await tx
                .select()
                .from(recipes)
                .where(eq(recipes.id, id))
                .for("update");
              if (!existing)
                throw new TRPCError({
                  code: "NOT_FOUND",
                  message: "Recipe not found.",
                });
              await tx
                .update(recipes)
                .set({
                  name: input.name,
                  finishedProductId: finished.id,
                  conversionCost: input.conversionCost,
                  notes: input.notes,
                })
                .where(eq(recipes.id, id));
              await tx.delete(recipeItems).where(eq(recipeItems.recipeId, id));
            } else {
              const inserted = await tx.insert(recipes).values({
                name: input.name,
                finishedProductId: finished.id,
                conversionCost: input.conversionCost,
                notes: input.notes,
                active: true,
              });
              id = insertedId(inserted[0]);
            }
            await tx.insert(recipeItems).values(
              input.items.map(item => ({
                recipeId: id!,
                productId: item.productId,
                qtyPerUnit: item.qtyPerUnit,
              }))
            );
            return { id };
          })
        )
      ),
  }),

  batches: router({
    list: guard("production").query(async () => {
      const d = await db();
      return d
        .select({
          id: productionBatches.id,
          batchNo: productionBatches.batchNo,
          prodDate: productionBatches.prodDate,
          recipeId: productionBatches.recipeId,
          recipeName: recipes.name,
          productId: productionBatches.productId,
          productName: products.name,
          godownId: productionBatches.godownId,
          godownName: godowns.name,
          plannedQty: productionBatches.plannedQty,
          goodQty: productionBatches.goodQty,
          rejectedQty: productionBatches.rejectedQty,
          conversionCost: productionBatches.conversionCost,
          totalCost: productionBatches.totalCost,
          unitCost: productionBatches.unitCost,
          yieldPct: productionBatches.yieldPct,
          status: productionBatches.status,
        })
        .from(productionBatches)
        .innerJoin(recipes, eq(recipes.id, productionBatches.recipeId))
        .innerJoin(products, eq(products.id, productionBatches.productId))
        .innerJoin(godowns, eq(godowns.id, productionBatches.godownId))
        .orderBy(desc(productionBatches.prodDate), desc(productionBatches.id));
    }),

    get: guard("production")
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const d = await db();
        const [row] = await d
          .select({
            id: productionBatches.id,
            batchNo: productionBatches.batchNo,
            prodDate: productionBatches.prodDate,
            recipeId: productionBatches.recipeId,
            recipeName: recipes.name,
            productId: productionBatches.productId,
            productName: products.name,
            godownId: productionBatches.godownId,
            godownName: godowns.name,
            plannedQty: productionBatches.plannedQty,
            goodQty: productionBatches.goodQty,
            rejectedQty: productionBatches.rejectedQty,
            conversionCost: productionBatches.conversionCost,
            totalCost: productionBatches.totalCost,
            unitCost: productionBatches.unitCost,
            yieldPct: productionBatches.yieldPct,
            mfgDate: productionBatches.mfgDate,
            expiryDate: productionBatches.expiryDate,
            status: productionBatches.status,
            notes: productionBatches.notes,
          })
          .from(productionBatches)
          .innerJoin(recipes, eq(recipes.id, productionBatches.recipeId))
          .innerJoin(products, eq(products.id, productionBatches.productId))
          .innerJoin(godowns, eq(godowns.id, productionBatches.godownId))
          .where(eq(productionBatches.id, input.id));
        if (!row)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Production batch not found.",
          });
        const items = await d
          .select({
            id: productionItems.id,
            productId: productionItems.productId,
            productName: products.name,
            stockUnit: products.stockUnit,
            stdQty: productionItems.stdQty,
            actualQty: productionItems.actualQty,
            costRate: productionItems.costRate,
            cost: productionItems.cost,
          })
          .from(productionItems)
          .innerJoin(products, eq(products.id, productionItems.productId))
          .where(eq(productionItems.batchId, input.id));
        return { ...row, items };
      }),

    create: guard("production", "write")
      .input(
        z.object({
          recipeId: z.number().int().positive(),
          godownId: z.number().int().positive(),
          prodDate: dateSchema,
          plannedQty: z.number().finite().positive(),
          goodQty: z.number().finite().nonnegative(),
          rejectedQty: z.number().finite().nonnegative().default(0),
          conversionCost: z.number().finite().nonnegative().optional(),
          mfgDate: dateSchema.optional(),
          expiryDate: dateSchema.optional(),
          notes: z.string().max(400).optional(),
          items: z
            .array(
              z.object({
                productId: z.number().int().positive(),
                actualQty: z.number().finite().nonnegative(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ input, ctx }) =>
        db().then(database =>
          database.transaction(async tx => {
            const [recipe] = await tx
              .select()
              .from(recipes)
              .where(eq(recipes.id, input.recipeId));
            if (!recipe || !recipe.active) bad("Choose an active recipe.");
            const finished = await productOrThrow(tx, recipe.finishedProductId);
            if (finished.kind !== "finished")
              bad("A recipe must output a finished product.");
            if (
              finished.stockUnit === "pcs" &&
              [input.plannedQty, input.goodQty, input.rejectedQty].some(
                qty => !Number.isInteger(qty)
              )
            )
              bad("Finished bottle quantities must be whole numbers.");
            if (
              input.mfgDate &&
              input.expiryDate &&
              input.expiryDate < input.mfgDate
            )
              bad("Expiry cannot precede manufacture date.");
            const godown = await godownOrThrow(tx, input.godownId);
            if (input.goodQty + input.rejectedQty > input.plannedQty + 0.0005)
              bad(
                "Good quantity plus rejected quantity cannot exceed planned quantity."
              );
            const recipeLines = await tx
              .select()
              .from(recipeItems)
              .where(eq(recipeItems.recipeId, recipe.id));
            if (!recipeLines.length)
              bad("The selected recipe has no components.");
            const outputPriceQty =
              input.plannedQty / priceFactor(finished.stockUnit);
            const override = new Map(
              (input.items ?? []).map(item => [item.productId, item.actualQty])
            );
            for (const item of input.items ?? [])
              if (!recipeLines.some(line => line.productId === item.productId))
                bad(
                  "Production actual quantity contains a product outside the recipe."
                );
            const batchNo = await nextNo(tx, "PRO", input.prodDate);
            const inserted = await tx.insert(productionBatches).values({
              batchNo,
              prodDate: input.prodDate,
              recipeId: recipe.id,
              productId: finished.id,
              godownId: godown.id,
              plannedQty: input.plannedQty,
              goodQty: input.goodQty,
              rejectedQty: input.rejectedQty,
              conversionCost: input.conversionCost ?? recipe.conversionCost,
              totalCost: 0,
              unitCost: 0,
              yieldPct:
                input.plannedQty > 0
                  ? (input.goodQty / input.plannedQty) * 100
                  : 0,
              mfgDate: input.mfgDate,
              expiryDate: input.expiryDate,
              status: "posted",
              notes: input.notes,
              createdBy: ctx.user.id,
            });
            const batchId = insertedId(inserted[0]);
            let materialCost = 0;
            const itemRows: Array<{
              batchId: number;
              productId: number;
              stdQty: number;
              actualQty: number;
              costRate: number;
              cost: number;
            }> = [];
            for (const recipeLine of recipeLines) {
              const stdQty = Number(recipeLine.qtyPerUnit) * outputPriceQty;
              const actualQty = override.has(recipeLine.productId)
                ? Number(override.get(recipeLine.productId))
                : stdQty;
              if (!Number.isFinite(actualQty) || actualQty < 0)
                bad("Component actual quantities cannot be negative.");
              const component = await productOrThrow(tx, recipeLine.productId);
              const issued =
                actualQty > 0
                  ? await issueStock(tx, {
                      productId: component.id,
                      godownId: godown.id,
                      qtyBase: actualQty,
                      txDate: input.prodDate,
                      refType: "production",
                      refId: batchId,
                      refNo: batchNo,
                      note: "Production consumption",
                      createdBy: ctx.user.id,
                    })
                  : { cost: 0, costRate: 0, batchNo: "" };
              materialCost += issued.cost;
              itemRows.push({
                batchId,
                productId: component.id,
                stdQty,
                actualQty,
                costRate: issued.costRate,
                cost: issued.cost,
              });
            }
            const totalCost =
              materialCost + (input.conversionCost ?? recipe.conversionCost);
            const goodPriceQty =
              input.goodQty / priceFactor(finished.stockUnit);
            const unitCost = goodPriceQty > 0 ? totalCost / goodPriceQty : 0;
            await tx.insert(productionItems).values(itemRows);
            if (input.goodQty > 0)
              await receiveStock(tx, {
                productId: finished.id,
                godownId: godown.id,
                qtyBase: input.goodQty,
                costRate: unitCost,
                batchNo,
                txDate: input.prodDate,
                mfgDate: input.mfgDate,
                expiryDate: input.expiryDate,
                refType: "production",
                refId: batchId,
                refNo: batchNo,
                note: "Production output",
                createdBy: ctx.user.id,
              });
            await tx
              .update(productionBatches)
              .set({ totalCost, unitCost })
              .where(eq(productionBatches.id, batchId));
            return { id: batchId, batchNo };
          })
        )
      ),

    cancel: guard("production", "write")
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input, ctx }) =>
        db().then(database =>
          database.transaction(async tx => {
            const [row] = await tx
              .select()
              .from(productionBatches)
              .where(eq(productionBatches.id, input.id))
              .for("update");
            if (!row)
              throw new TRPCError({
                code: "NOT_FOUND",
                message: "Production batch not found.",
              });
            if (row.status === "cancelled")
              bad("This production batch is already cancelled.");
            await reverseLedger(
              tx,
              "production",
              row.id,
              row.prodDate,
              ctx.user.id
            );
            await tx
              .update(productionBatches)
              .set({ status: "cancelled" })
              .where(eq(productionBatches.id, row.id));
            return { id: row.id, status: "cancelled" as const };
          })
        )
      ),
  }),
});
