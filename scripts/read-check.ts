import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";
const api = appRouter.createCaller({
  user: {
    id: 0,
    openId: "readonly-diagnostic",
    name: "Read-only diagnostic",
    email: null,
    loginMethod: null,
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  },
  req: {},
  res: {},
} as TrpcContext);
const reads: [string, () => Promise<unknown>][] = [
  ["products", () => api.products.list()],
  ["godowns", () => api.godowns.list()],
  ["suppliers", () => api.suppliers.list()],
  ["customers", () => api.customers.list()],
  ["stock balances", () => api.inventory.balances()],
  ["stock batches", () => api.inventory.batches()],
  ["stock ledger", () => api.inventory.ledger()],
  ["purchase bills", () => api.purchases.bills.list()],
  ["production", () => api.production.batches.list()],
  ["recipes", () => api.production.recipes.list()],
  ["invoices", () => api.sales.list({ docType: "invoice" })],
  ["dispatches", () => api.transport.dispatches.list()],
  ["pending dispatches", () => api.transport.dispatches.pendingInvoices()],
  ["payments", () => api.payments.list()],
  ["receivables", () => api.payments.outstanding({ partyType: "customer" })],
  ["P&L", () => api.reports.pnl({ from: "2026-01-01", to: "2026-12-31" })],
  ["GST", () => api.reports.gst({ from: "2026-01-01", to: "2026-12-31" })],
  ["dashboard", () => api.dashboard.summary()],
  ["notifications", () => api.notifications.list()],
  ["demo status", () => api.settings.seedStatus()],
];
let failed = false;
for (const [name, read] of reads) {
  try {
    const data = await read();
    console.log(
      `${name}: OK${Array.isArray(data) ? ` (${data.length} records)` : ""}`
    );
  } catch (e) {
    failed = true;
    console.error(`${name}: FAILED ${(e as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);
