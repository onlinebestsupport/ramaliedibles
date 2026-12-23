import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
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
export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(COOKIE_NAME, {
        ...getSessionCookieOptions(ctx.req),
        maxAge: -1,
      });
      return { success: true } as const;
    }),
  }),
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
