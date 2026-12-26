import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { loginHandler, registerClient, toSafeUserDto } from "./auth";
import { storefrontRouter } from "./erp/storefront";
import {
  settingsRouter,
  usersRouter,
  godownsRouter,
  productsRouter,
  suppliersRouter,
  customersRouter,
  priceListsRouter,
} from "./erp/masters";
import { inventoryRouter } from "./erp/inventory";
import { purchasesRouter, productionRouter } from "./erp/operations";
import { salesRouter } from "./erp/sales";
import { transportRouter } from "./erp/transport";
import {
  paymentsRouter,
  expensesRouter,
  notificationsRouter,
} from "./erp/finance";
import { reportsRouter, dashboardRouter } from "./erp/reports";
import { distributorApplicationProcedures } from "./erp/distributorApplications";
import { distributorOrderProcedures } from "./erp/distributors";

const distributorOrderRouterProcedures = Object.fromEntries(
  Object.entries(distributorOrderProcedures).filter(
    ([key]) => !key.startsWith("_") && key !== "createCaller"
  )
) as Record<string, any>;

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) =>
      ctx.user ? toSafeUserDto(ctx.user) : null
    ),

    login: publicProcedure
      .input(z.object({ email: z.string().email(), password: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        return loginHandler(ctx.req, ctx.res, input.email, input.password);
      }),

    register: publicProcedure
      .input(
        z.object({
          email: z.string().email(),
          password: z.string().min(6),
          name: z.string().min(1),
        })
      )
      .mutation(async ({ input }) =>
        registerClient(input.email, input.password, input.name)
      ),

    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(COOKIE_NAME, {
        ...getSessionCookieOptions(ctx.req),
        maxAge: -1,
      });
      return { success: true } as const;
    }),
  }),
  distributors: router({
    ...distributorApplicationProcedures,
    ...distributorOrderRouterProcedures,
  }),
  storefront: storefrontRouter,
  settings: settingsRouter,
  users: usersRouter,
  godowns: godownsRouter,
  products: productsRouter,
  suppliers: suppliersRouter,
  customers: customersRouter,
  priceLists: priceListsRouter,
  inventory: inventoryRouter,
  purchases: purchasesRouter,
  production: productionRouter,
  sales: salesRouter,
  transport: transportRouter,
  payments: paymentsRouter,
  expenses: expensesRouter,
  notifications: notificationsRouter,
  reports: reportsRouter,
  dashboard: dashboardRouter,
});
export type AppRouter = typeof appRouter;
