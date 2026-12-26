import { and, asc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { approvedDistributorProcedure } from "./distributorApplications";
import { router } from "../_core/trpc";
import {
  customers,
  distributorReservations,
  products,
  salesDocItems,
  salesDocs,
  stockLedger,
} from "../../drizzle/schema";
import { calcDoc, calcLine, isInterstate, today } from "../../shared/erp";
import {
  availableDistributorQty,
  roundBaseQuantity,
  sameOrderFingerprint,
} from "../../shared/distribution";
import { company, db, nextNo, pushNotification } from "./core";

const itemInput = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().finite().positive(),
});

const placeOrderInput = z.object({
  items: z.array(itemInput).min(1).max(50),
  notes: z.string().trim().max(2000).optional(),
});

function fail(
  message: string,
  code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" = "BAD_REQUEST"
): never {
  throw new TRPCError({ code, message });
}

function combineItems(items: Array<{ productId: number; quantity: number }>) {
  const byProduct = new Map<number, number>();
  for (const item of items)
    byProduct.set(
      item.productId,
      (byProduct.get(item.productId) ?? 0) + item.quantity
    );
  return [...byProduct]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((left, right) => left.productId - right.productId);
}

async function physicalAndReserved(
  tx: any,
  productIds: number[],
  excludingDocId?: number
) {
  const [physical, reserved] = await Promise.all([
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
          excludingDocId === undefined
            ? undefined
            : ne(distributorReservations.docId, excludingDocId)
        )
      )
      .groupBy(distributorReservations.productId),
  ]);
  return {
    physical: new Map<number, number>(
      physical.map(
        (row: any) =>
          [Number(row.productId), Number(row.qty ?? 0)] as [number, number]
      )
    ),
    reserved: new Map<number, number>(
      reserved.map(
        (row: any) =>
          [Number(row.productId), Number(row.qty ?? 0)] as [number, number]
      )
    ),
  };
}

async function lockProducts(tx: any, productIds: number[]) {
  const ids = [...new Set(productIds)].sort((a, b) => a - b);
  const rows = await tx
    .select()
    .from(products)
    .where(inArray(products.id, ids))
    .orderBy(asc(products.id))
    .for("update");
  if (rows.length !== ids.length)
    fail("One or more products are not available", "NOT_FOUND");
  return new Map(rows.map((row: any) => [row.id, row]));
}

async function recentDuplicate(
  tx: any,
  customerId: number,
  notes: string | undefined,
  requested: Array<{ productId: number; quantity: number }>
) {
  const since = new Date(Date.now() - 30_000);
  const docs = await tx
    .select()
    .from(salesDocs)
    .where(
      and(
        eq(salesDocs.customerId, customerId),
        eq(salesDocs.channel, "distributor"),
        eq(salesDocs.docType, "order"),
        eq(salesDocs.status, "confirmed"),
        gte(salesDocs.createdAt, since)
      )
    )
    .orderBy(sql`${salesDocs.id} desc`)
    .limit(5);
  for (const doc of docs) {
    if ((doc.notes ?? undefined) !== notes) continue;
    const lines = await tx
      .select({
        productId: salesDocItems.productId,
        quantity: salesDocItems.qtyBase,
      })
      .from(salesDocItems)
      .where(eq(salesDocItems.docId, doc.id))
      .orderBy(asc(salesDocItems.productId));
    const fingerprint = lines.map((line: any) => ({
      productId: line.productId,
      quantity: Number(line.quantity),
    }));
    if (sameOrderFingerprint(fingerprint, requested)) return doc;
  }
  return null;
}

export const distributorOrderProcedures = router({
  placeOrder: approvedDistributorProcedure
    .input(placeOrderInput)
    .mutation(async ({ input, ctx }) => {
      const requested = combineItems(input.items);
      if (requested.length > 50)
        fail("An order may contain at most 50 distinct products.");
      for (const item of requested)
        if (!Number.isFinite(item.quantity) || item.quantity <= 0)
          fail("Each quantity must be positive and finite.");
      const date = today();
      const database = await db();
      const result = await database.transaction(
        async (tx: any) => {
          const customerId = ctx.user.customerId;
          if (!customerId)
            fail(
              "Your account is not linked to an active distributor customer.",
              "FORBIDDEN"
            );
          const [customer] = await tx
            .select()
            .from(customers)
            .where(eq(customers.id, customerId))
            .for("update");
          if (!customer || !customer.active || customer.type !== "distributor")
            fail("Your distributor customer account is inactive.", "FORBIDDEN");
          const existing = await recentDuplicate(
            tx,
            customerId,
            input.notes,
            requested
          );
          if (existing)
            return {
              id: existing.id,
              docNo: existing.docNo,
              total: Number(existing.total),
              status: existing.status,
              duplicate: true,
            };

          const byProduct = await lockProducts(
            tx,
            requested.map(item => item.productId)
          );
          const { physical, reserved } = await physicalAndReserved(
            tx,
            requested.map(item => item.productId)
          );
          const settings = await company(tx);
          const interstate = isInterstate(
            settings.stateCode,
            customer.stateCode
          );
          const lines = requested.map(item => {
            const product: any = byProduct.get(item.productId);
            if (!product.active || !product.visibleToClients)
              fail(`Product ${product.name} is not available.`);
            if (!product.distributorOrderingEnabled)
              fail(`Ordering is paused for ${product.name}.`, "CONFLICT");
            if (product.stockUnit === "pcs" && !Number.isInteger(item.quantity))
              fail(`${product.name} must be ordered in whole pieces.`);
            if (
              product.stockUnit !== "pcs" &&
              Math.abs(
                roundBaseQuantity(item.quantity, product.stockUnit) -
                  item.quantity
              ) > 0.0000001
            )
              fail(
                `${product.name} quantity may have at most 3 decimal places.`
              );
            const availableQty = availableDistributorQty({
              distributorStockLimit: Number(product.distributorStockLimit),
              physicalStock: physical.get(product.id) ?? 0,
              activeReservedQty: reserved.get(product.id) ?? 0,
              stockUnit: product.stockUnit,
            });
            if (item.quantity > availableQty + 0.0005)
              fail(
                `Insufficient distributor availability for ${product.name}. Available ${availableQty} ${product.stockUnit}.`,
                "CONFLICT"
              );
            const calculated = calcLine({
              qtyBase: item.quantity,
              stockUnit: product.stockUnit,
              rate: Number(product.salePrice),
              discountPct: 0,
              gstRate: Number(product.gstRate),
              interstate,
            });
            return {
              ...item,
              product,
              ...calculated,
              gstRate: Number(product.gstRate),
            };
          });
          const totals = calcDoc(lines);
          const no = await nextNo(tx, "SO", date);
          const [inserted] = await tx
            .insert(salesDocs)
            .values({
              docType: "order",
              docNo: no,
              docDate: date,
              customerId,
              placeOfSupplyCode: customer.stateCode,
              isInterstate: interstate,
              status: "confirmed",
              gross: totals.gross,
              discount: totals.discount,
              taxable: totals.taxable,
              cgst: totals.cgst,
              sgst: totals.sgst,
              igst: totals.igst,
              otherCharges: totals.otherCharges,
              roundOff: totals.roundOff,
              total: totals.total,
              notes: input.notes,
              createdBy: ctx.user.id,
              channel: "distributor",
            })
            .$returningId();
          const id = Number(inserted.id);
          await tx.insert(salesDocItems).values(
            lines.map(line => ({
              docId: id,
              productId: line.productId,
              description: line.product.name,
              hsnCode: line.product.hsnCode,
              enteredQty: line.quantity,
              enteredUnit: line.product.stockUnit,
              qtyBase: line.quantity,
              rate: Number(line.product.salePrice),
              discountPct: 0,
              gstRate: line.gstRate,
              gross: line.gross,
              taxable: line.taxable,
              cgst: line.cgst,
              sgst: line.sgst,
              igst: line.igst,
              lineTotal: line.total,
            }))
          );
          await tx.insert(distributorReservations).values(
            lines.map(line => ({
              docId: id,
              productId: line.productId,
              qtyBase: line.quantity,
              status: "active" as const,
            }))
          );
          return {
            id,
            docNo: no,
            total: totals.total,
            status: "confirmed",
            duplicate: false,
          };
        },
        { isolationLevel: "read committed" }
      );
      if (!result.duplicate)
        await pushNotification({
          type: "distributor_order",
          title: `Distributor order ${result.docNo}`,
          body: `Order ${result.docNo} is awaiting manufacturer fulfillment.`,
          link: `/sales/orders/${result.id}`,
          dedupeKey: `distributor-order-${result.id}`,
        });
      return {
        id: result.id,
        docNo: result.docNo,
        total: result.total,
        status: result.status,
      };
    }),

  myOrders: approvedDistributorProcedure.query(async ({ ctx }) => {
    const customerId = ctx.user.customerId;
    if (!customerId)
      fail(
        "Your account is not linked to an active distributor customer.",
        "FORBIDDEN"
      );
    const database = await db();
    const docs = await database
      .select()
      .from(salesDocs)
      .where(
        and(
          eq(salesDocs.customerId, customerId),
          eq(salesDocs.channel, "distributor"),
          eq(salesDocs.docType, "order")
        )
      )
      .orderBy(sql`${salesDocs.docDate} desc`, sql`${salesDocs.id} desc`);
    const items = docs.length
      ? await database
          .select({
            docId: salesDocItems.docId,
            productId: salesDocItems.productId,
            productName: products.name,
            stockUnit: products.stockUnit,
            quantity: salesDocItems.qtyBase,
            rate: salesDocItems.rate,
            gstRate: salesDocItems.gstRate,
            lineTotal: salesDocItems.lineTotal,
          })
          .from(salesDocItems)
          .innerJoin(products, eq(products.id, salesDocItems.productId))
          .where(
            inArray(
              salesDocItems.docId,
              docs.map(doc => doc.id)
            )
          )
      : [];
    return docs.map(doc => ({
      id: doc.id,
      docNo: doc.docNo,
      docDate: doc.docDate,
      status: doc.status,
      total: doc.total,
      items: items
        .filter(item => item.docId === doc.id)
        .map(item => ({
          productId: item.productId,
          productName: item.productName,
          stockUnit: item.stockUnit,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          gstRate: Number(item.gstRate),
          lineTotal: Number(item.lineTotal),
        })),
    }));
  }),

  cancelOrder: approvedDistributorProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const customerId = ctx.user.customerId;
      if (!customerId)
        fail(
          "Your account is not linked to an active distributor customer.",
          "FORBIDDEN"
        );
      const database = await db();
      return database.transaction(async (tx: any) => {
        const [doc] = await tx
          .select()
          .from(salesDocs)
          .where(
            and(
              eq(salesDocs.id, input.id),
              eq(salesDocs.customerId, customerId),
              eq(salesDocs.channel, "distributor"),
              eq(salesDocs.docType, "order")
            )
          )
          .for("update");
        if (!doc) fail("Order not found.", "NOT_FOUND");
        if (doc.status === "invoiced")
          fail("An invoiced order is immutable.", "CONFLICT");
        if (doc.status === "cancelled")
          return { id: doc.id, status: doc.status };
        await tx
          .update(salesDocs)
          .set({ status: "cancelled" })
          .where(eq(salesDocs.id, doc.id));
        await tx
          .update(distributorReservations)
          .set({ status: "released" })
          .where(
            and(
              eq(distributorReservations.docId, doc.id),
              eq(distributorReservations.status, "active")
            )
          );
        return { id: doc.id, status: "cancelled" };
      });
    }),
});
