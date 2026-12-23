import { useState } from "react";
import { Download, FileBarChart, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PageHeader,
  Section,
  TableCard,
  LoadingBlock,
  EmptyState,
  Money,
  StatCard,
} from "@/components/erp/kit";

function defaultRange() {
  const now = new Date();
  return {
    from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`,
    to: now.toISOString().slice(0, 10),
  };
}
function csv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const escape = (value: unknown) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`;
  const body = [
    keys.join(","),
    ...rows.map(row => keys.map(key => escape(row[key])).join(",")),
  ].join("\n");
  const url = URL.createObjectURL(
    new Blob([body], { type: "text/csv;charset=utf-8" })
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
const taxTotal = (tax: {
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}) =>
  Number(tax.cgst) + Number(tax.sgst) + Number(tax.igst) || Number(tax.total);

export default function Reports() {
  const [range, setRange] = useState(defaultRange);
  const [tab, setTab] = useState<"pnl" | "gst" | "stock">("pnl");
  const pnl = trpc.reports.pnl.useQuery(range);
  const gst = trpc.reports.gst.useQuery(range);
  const stock = trpc.reports.stockValuation.useQuery();
  const active = tab === "pnl" ? pnl : tab === "gst" ? gst : stock;
  return (
    <main className="mx-auto max-w-7xl space-y-8 p-4 sm:p-7">
      <PageHeader
        eyebrow="Insights"
        title="Reports"
        description="Understand performance and tax movements without treating this as a GST filing."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void pnl.refetch();
              void gst.refetch();
              void stock.refetch();
            }}
          >
            <RefreshCw className="mr-2 size-4" />
            Refresh
          </Button>
        }
      />
      <Card className="ledger-card border-stone-200/80">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-end">
          <div>
            <label className="text-sm font-semibold text-olive">From</label>
            <Input
              type="date"
              value={range.from}
              onChange={event =>
                setRange({ ...range, from: event.target.value })
              }
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-olive">To</label>
            <Input
              type="date"
              value={range.to}
              onChange={event => setRange({ ...range, to: event.target.value })}
            />
          </div>
          <p className="pb-2 text-xs text-muted-foreground">
            Dates apply to sales, purchases, expenses and delivered consignor
            freight.
          </p>
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        <Button
          variant={tab === "pnl" ? "default" : "ghost"}
          onClick={() => setTab("pnl")}
        >
          <FileBarChart className="mr-2 size-4" />
          P&L
        </Button>
        <Button
          variant={tab === "gst" ? "default" : "ghost"}
          onClick={() => setTab("gst")}
        >
          GST summary
        </Button>
        <Button
          variant={tab === "stock" ? "default" : "ghost"}
          onClick={() => setTab("stock")}
        >
          Stock valuation
        </Button>
      </div>
      {active.error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            Unable to load this report: {active.error.message}
          </CardContent>
        </Card>
      )}
      {active.isLoading ? (
        <LoadingBlock />
      ) : tab === "pnl" && pnl.data ? (
        <PnlView
          data={pnl.data}
          onExport={() => {
            const rows = pnl.data?.byProduct ?? [];
            csv(
              "oil-ledger-pnl-by-product.csv",
              rows as unknown as Record<string, unknown>[]
            );
          }}
        />
      ) : tab === "gst" && gst.data ? (
        <GstView
          data={gst.data}
          onExport={() => {
            const rows = [
              ...(gst.data?.sales ?? []).map(row => ({ type: "sale", ...row })),
              ...(gst.data?.purchases ?? []).map(row => ({
                type: "purchase",
                ...row,
              })),
            ];
            csv(
              "oil-ledger-gst-register.csv",
              rows as unknown as Record<string, unknown>[]
            );
          }}
        />
      ) : tab === "stock" && stock.data ? (
        <StockView
          data={stock.data}
          onExport={() =>
            csv(
              "oil-ledger-stock-valuation.csv",
              stock.data as unknown as Record<string, unknown>[]
            )
          }
        />
      ) : (
        <EmptyState
          title="No report data"
          description="There is no data for this selection yet."
        />
      )}
    </main>
  );
}

function PnlView({ data, onExport }: { data: any; onExport: () => void }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Sales" value={<Money value={data.sales} />} />
        <StatCard label="COGS" value={<Money value={data.cogs} />} />
        <StatCard
          label="Gross profit"
          value={<Money value={data.grossProfit} />}
        />
        <StatCard
          label="Expenses + freight"
          value={<Money value={Number(data.expenses) + Number(data.freight)} />}
        />
        <StatCard label="Net profit" value={<Money value={data.netProfit} />} />
      </div>
      <Section
        title="P&L detail"
        description="Sales are GST-exclusive; delivered consignor freight is counted as an expense once."
        actions={
          <Button variant="outline" onClick={onExport}>
            <Download className="mr-2 size-4" />
            CSV by product
          </Button>
        }
      >
        <TableCard>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left">Product/customer</th>
                <th className="text-right">Sales</th>
                <th className="text-right">COGS</th>
                <th className="text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...(data.byProduct ?? []).map((row: any) => ({
                  ...row,
                  label: `Product · ${row.name}`,
                })),
                ...(data.byCustomer ?? []).map((row: any) => ({
                  ...row,
                  label: `Customer · ${row.name}`,
                })),
              ].map((row: any, index: number) => (
                <tr key={`${row.label}-${index}`}>
                  <td className="font-medium text-olive">{row.label}</td>
                  <td className="text-right">
                    <Money value={row.sales} />
                  </td>
                  <td className="text-right">
                    <Money value={row.cogs} />
                  </td>
                  <td className="text-right font-semibold">
                    <Money value={row.profit} />
                  </td>
                </tr>
              ))}
              {!data.byProduct?.length && !data.byCustomer?.length && (
                <tr>
                  <td colSpan={4}>
                    <EmptyState title="No sales in this range" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableCard>
      </Section>
      <Section title="By month">
        <TableCard>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left">Month</th>
                <th className="text-right">Sales</th>
                <th className="text-right">COGS</th>
                <th className="text-right">Expenses</th>
                <th className="text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {(data.byMonth ?? []).map((row: any) => (
                <tr key={row.month}>
                  <td>{row.month}</td>
                  <td className="text-right">
                    <Money value={row.sales} />
                  </td>
                  <td className="text-right">
                    <Money value={row.cogs} />
                  </td>
                  <td className="text-right">
                    <Money value={row.expenses} />
                  </td>
                  <td className="text-right font-semibold">
                    <Money value={row.profit} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      </Section>
    </div>
  );
}
function GstView({ data, onExport }: { data: any; onExport: () => void }) {
  return (
    <div className="space-y-6">
      <Card className="border-amber-200 bg-amber-50/70">
        <CardContent className="p-4 text-sm leading-6 text-amber-950">
          <strong>Management view only:</strong> this GST summary shows recorded
          output tax, input tax and the net payable/credit. It is not a GST
          return or filing.
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Output GST"
          value={<Money value={taxTotal(data.output)} />}
          sub="Recorded sales tax"
        />
        <StatCard
          label="Input GST"
          value={<Money value={taxTotal(data.input)} />}
          sub="Recorded purchase tax"
        />
        <StatCard
          label="Net payable / credit"
          value={<Money value={taxTotal(data.net)} />}
          sub={
            Number(data.net.total) >= 0
              ? "Positive means payable"
              : "Negative means credit"
          }
        />
      </div>
      <Section
        title="Tax registers"
        actions={
          <Button variant="outline" onClick={onExport}>
            <Download className="mr-2 size-4" />
            CSV register
          </Button>
        }
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <TaxTable title="Sales output" rows={data.sales ?? []} />
          <TaxTable title="Purchases input" rows={data.purchases ?? []} />
        </div>
      </Section>
    </div>
  );
}
function TaxTable({ title, rows }: { title: string; rows: any[] }) {
  return (
    <TableCard>
      <div className="border-b border-stone-100 px-4 py-3 font-display font-bold text-olive">
        {title}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className="text-left">Document</th>
            <th className="text-right">Taxable</th>
            <th className="text-right">CGST</th>
            <th className="text-right">SGST</th>
            <th className="text-right">IGST</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              <td>
                {row.docNo}
                <span className="ml-2 text-xs text-muted-foreground">
                  {row.docDate}
                </span>
              </td>
              <td className="text-right">
                <Money value={row.taxable} />
              </td>
              <td className="text-right">
                <Money value={row.cgst} />
              </td>
              <td className="text-right">
                <Money value={row.sgst} />
              </td>
              <td className="text-right">
                <Money value={row.igst} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableCard>
  );
}
function StockView({ data, onExport }: { data: any[]; onExport: () => void }) {
  return (
    <Section
      title="Stock valuation"
      description="Current quantity and ledger value by product and godown."
      actions={
        <Button variant="outline" onClick={onExport}>
          <Download className="mr-2 size-4" />
          CSV valuation
        </Button>
      }
    >
      <TableCard>
        {data.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left">Product</th>
                <th className="text-left">Godown</th>
                <th className="text-right">Quantity</th>
                <th className="text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row: any) => (
                <tr key={`${row.productId}-${row.godownId}`}>
                  <td>
                    <span className="font-semibold text-olive">
                      {row.productName}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {row.sku}
                    </span>
                  </td>
                  <td>{row.godownName}</td>
                  <td className="text-right">
                    {Number(row.qty).toLocaleString("en-IN")} {row.stockUnit}
                  </td>
                  <td className="text-right font-semibold">
                    <Money value={row.value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState
            title="No stock balances"
            description="Receive or produce stock to see valuation."
          />
        )}
      </TableCard>
    </Section>
  );
}
