import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { publicProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { products, stockLedger } from "../../drizzle/schema";

async function db() {
  const d = await getDb();
  if (!d) throw new Error("DB unavailable");
  return d;
}

export const storefrontRouter = router({
  listProducts: publicProcedure.query(async () => {
    const d = await db();
    return d
      .select()
      .from(products)
      .where(and(eq(products.active, true), eq(products.visibleToClients, true)));
  }),

  productById: publicProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      const d = await db();
      const [p] = await d.select().from(products).where(eq(products.id, input.id)).limit(1);
      if (!p || !p.visibleToClients) throw new Error("Not found");
      return p;
    }),

  stockSummary: publicProcedure.query(async () => {
    const d = await db();
    return d
      .select({
        productId: stockLedger.productId,
        godownId: stockLedger.godownId,
        qty: stockLedger.qty,
      })
      .from(stockLedger);
  }),
});
