import { and, eq, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { db } from "./core";
import {
  productImages,
  products,
  stockLedger,
  distributorReservations,
} from "../../drizzle/schema";
import {
  availableDistributorQty,
  disabledReason,
  orderingEnabled,
  parseImages360,
  serializeImages360,
} from "../../shared/distribution";

type ProductRow = typeof products.$inferSelect;

function asNumber(value: unknown): number {
  return Number(value ?? 0);
}

async function stockMaps(
  database: Awaited<ReturnType<typeof db>>,
  productIds: number[]
) {
  if (!productIds.length)
    return {
      physical: new Map<number, number>(),
      reserved: new Map<number, number>(),
    };
  const [stock, reservations] = await Promise.all([
    database
      .select({
        productId: stockLedger.productId,
        qty: sql<number>`coalesce(sum(${stockLedger.qty}), 0)`,
      })
      .from(stockLedger)
      .where(inArray(stockLedger.productId, productIds))
      .groupBy(stockLedger.productId),
    database
      .select({
        productId: distributorReservations.productId,
        qty: sql<number>`coalesce(sum(${distributorReservations.qtyBase}), 0)`,
      })
      .from(distributorReservations)
      .where(
        and(
          inArray(distributorReservations.productId, productIds),
          eq(distributorReservations.status, "active")
        )
      )
      .groupBy(distributorReservations.productId),
  ]);
  return {
    physical: new Map(stock.map(row => [row.productId, asNumber(row.qty)])),
    reserved: new Map(
      reservations.map(row => [row.productId, asNumber(row.qty)])
    ),
  };
}

async function imageMap(
  database: Awaited<ReturnType<typeof db>>,
  productIds: number[]
) {
  const result = new Map<number, Record<string, string>>();
  if (!productIds.length) return result;
  const rows = await database
    .select({
      id: productImages.id,
      productId: productImages.productId,
      view: productImages.view,
    })
    .from(productImages)
    .where(inArray(productImages.productId, productIds));
  for (const row of rows) {
    const views = result.get(row.productId) ?? {};
    views[row.view] = `/api/product-images/${row.id}`;
    result.set(row.productId, views);
  }
  return result;
}

function safeProduct(
  product: ProductRow,
  physical: number,
  reserved: number,
  uploadedViews: Record<string, string> | undefined
) {
  const availableQty = availableDistributorQty({
    distributorStockLimit: asNumber(product.distributorStockLimit),
    physicalStock: physical,
    activeReservedQty: reserved,
    stockUnit: product.stockUnit,
  });
  const views = parseImages360(product.images360);
  for (const [view, url] of Object.entries(uploadedViews ?? {}))
    if (url) views[view as keyof typeof views] = url;
  const images360 = serializeImages360(views);
  const imageUrl = views.front ?? product.imageUrl ?? null;
  const enabled = orderingEnabled({
    distributorOrderingEnabled: Boolean(product.distributorOrderingEnabled),
    availableQty,
  });
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    oilType: product.oilType,
    kind: product.kind,
    stockUnit: product.stockUnit,
    packSize: product.packSize,
    packUnit: product.packUnit,
    density: product.density,
    hsnCode: product.hsnCode,
    gstRate: product.gstRate,
    salePrice: product.salePrice,
    mrp: product.mrp,
    imageUrl,
    images360,
    description: product.description,
    availableQty,
    orderingEnabled: enabled,
    disabledReason: disabledReason({
      distributorOrderingEnabled: Boolean(product.distributorOrderingEnabled),
      availableQty,
      stockUnit: product.stockUnit,
    }),
  };
}

async function publicProducts(id?: number) {
  const database = await db();
  const rows = await database
    .select()
    .from(products)
    .where(
      and(
        eq(products.active, true),
        eq(products.visibleToClients, true),
        id === undefined ? undefined : eq(products.id, id)
      )
    );
  const ids = rows.map(row => row.id);
  const [{ physical, reserved }, uploaded] = await Promise.all([
    stockMaps(database, ids),
    imageMap(database, ids),
  ]);
  return rows
    .filter(row => {
      const availableQty = availableDistributorQty({
        distributorStockLimit: asNumber(row.distributorStockLimit),
        physicalStock: physical.get(row.id) ?? 0,
        activeReservedQty: reserved.get(row.id) ?? 0,
        stockUnit: row.stockUnit,
      });
      return !(row.hideWhenOutOfStock && availableQty <= 0);
    })
    .map(row =>
      safeProduct(
        row,
        physical.get(row.id) ?? 0,
        reserved.get(row.id) ?? 0,
        uploaded.get(row.id)
      )
    );
}

export const storefrontRouter = router({
  listProducts: publicProcedure.query(() => publicProducts()),

  productById: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const [product] = await publicProducts(input.id);
      if (!product)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Product not found.",
        });
      return product;
    }),

  stockSummary: publicProcedure.query(async () =>
    (await publicProducts()).map(product => ({
      productId: product.id,
      qty: product.availableQty,
    }))
  ),
});
