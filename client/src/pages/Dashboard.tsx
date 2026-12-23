import { Link } from "wouter";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Boxes,
  CircleDollarSign,
  FileClock,
  PackageOpen,
  TrendingUp,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  Section,
  StatCard,
  TableCard,
  LoadingBlock,
  EmptyState,
  Money,
  StatusBadge,
} from "@/components/erp/kit";

const COLORS = [
  "#4a5a32",
  "#b7791f",
  "#8c6a42",
  "#697a52",
  "#d3a54a",
  "#9a8060",
];
const currency = (value: number) => <Money value={value} />;

export default function Dashboard() {
  const summary = trpc.dashboard.summary.useQuery(undefined, { retry: 1 });
  if (summary.isLoading)
    return (
      <main className="mx-auto max-w-7xl p-4 sm:p-7">
        <PageHeader
          title="Dashboard"
          description="Every litre accounted for."
        />
        <LoadingBlock />
      </main>
    );
  if (summary.error)
    return (
      <main className="mx-auto max-w-7xl p-4 sm:p-7">
        <PageHeader title="Dashboard" />
        <Card>
          <CardContent className="p-6 text-sm text-red-700">
            Unable to load the ledger dashboard: {summary.error.message}
          </CardContent>
        </Card>
      </main>
    );
  const data = summary.data;
  if (!data) return null;
  return (
    <main className="mx-auto max-w-7xl space-y-8 p-4 sm:p-7">
      <PageHeader
        eyebrow="Oil Ledger"
        title="Dashboard"
        description="A clear view of sales, stock and the work waiting on your team."
        actions={
          <Button asChild className="bg-amber-700 hover:bg-amber-800">
            <Link href="/sales/invoices">
              Open invoices <ArrowRight className="ml-2 size-4" />
            </Link>
          </Button>
        }
      />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Sales this month"
          value={currency(data.salesMonth)}
          sub="GST-exclusive revenue"
          icon={<TrendingUp className="size-5" />}
        />
        <StatCard
          label="Receivables"
          value={currency(data.receivables)}
          sub="Customer balances"
          icon={<CircleDollarSign className="size-5" />}
        />
        <StatCard
          label="Stock value"
          value={currency(data.stockValue)}
          sub="Current ledger valuation"
          icon={<Boxes className="size-5" />}
        />
        <StatCard
          label="Pending dispatch"
          value={data.pendingDispatches}
          sub="Issued invoices without dispatch"
          icon={<PackageOpen className="size-5" />}
        />
      </section>
      <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="ledger-card border-stone-200/80">
          <CardHeader>
            <CardTitle className="font-display text-xl text-olive">
              Six-month movement
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Sales and purchases by month
            </p>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.salesTrend}
                  margin={{ left: 0, right: 12, top: 8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e7e1d7"
                    vertical={false}
                  />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={value => `₹${Math.round(value / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value: number) => [
                      `₹${value.toLocaleString("en-IN")}`,
                      "",
                    ]}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#4a5a32"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="purchases"
                    name="Purchases"
                    fill="#d3a54a"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card className="ledger-card border-stone-200/80">
          <CardHeader>
            <CardTitle className="font-display text-xl text-olive">
              Value by oil
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Stock valuation at current balance
            </p>
          </CardHeader>
          <CardContent>
            {data.stockByOil.length ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.stockByOil}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={58}
                      outerRadius={92}
                      paddingAngle={3}
                    >
                      {data.stockByOil.map((_, index) => (
                        <Cell
                          key={index}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => [
                        `₹${value.toLocaleString("en-IN")}`,
                        "Value",
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                title="No stock valuation yet"
                description="Receive stock to see the mix here."
              />
            )}
          </CardContent>
        </Card>
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Needs attention"
          description="Low-stock products and invoices waiting for delivery."
        >
          <TableCard>
            {data.lowStock.length === 0 && data.pendingDispatches === 0 ? (
              <EmptyState
                title="Nothing urgent"
                description="Low stock and dispatch queues are clear."
              />
            ) : (
              <div className="divide-y divide-stone-100">
                {data.lowStock.slice(0, 4).map(item => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="size-4 text-amber-700" />
                      <div>
                        <p className="font-medium text-olive">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.qty.toLocaleString("en-IN")} {item.stockUnit}{" "}
                          available · reorder {item.reorderLevel}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status="Low stock" />
                  </div>
                ))}
                {data.pendingDispatches > 0 && (
                  <Link
                    href="/transport"
                    className="flex items-center justify-between px-4 py-3 text-sm font-semibold text-amber-800 hover:bg-amber-50"
                  >
                    {data.pendingDispatches} invoice
                    {data.pendingDispatches === 1 ? "" : "s"} pending dispatch{" "}
                    <ArrowRight className="size-4" />
                  </Link>
                )}
              </div>
            )}
          </TableCard>
        </Section>
        <Section
          title="Recent invoices"
          description="Jump back into the latest issued documents."
        >
          <TableCard>
            {data.recentInvoices.length ? (
              <div className="divide-y divide-stone-100">
                {data.recentInvoices.map(invoice => (
                  <Link
                    key={invoice.id}
                    href={invoice.link}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-amber-50"
                  >
                    <div>
                      <p className="font-medium text-olive">{invoice.docNo}</p>
                      <p className="text-xs text-muted-foreground">
                        {invoice.customerName} · {invoice.docDate}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-olive">
                        <Money value={Number(invoice.total)} />
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {Number(invoice.paidAmount) >= Number(invoice.total)
                          ? "Paid"
                          : "Balance due"}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No invoices yet"
                description="Issued invoices will appear here."
              />
            )}
          </TableCard>
        </Section>
      </section>
      <Card className="border-amber-200 bg-amber-50/60">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <FileClock className="mt-0.5 size-5 text-amber-800" />
            <div>
              <p className="font-semibold text-olive">Profit this month</p>
              <p className="text-sm text-muted-foreground">
                Sales less recorded COGS and operating expenses.
              </p>
            </div>
          </div>
          <p className="font-display text-2xl font-bold text-olive">
            {currency(data.profitMonth)}
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
