import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchSelect } from "./pickers";
import {
  allowedUnits,
  amountInWords,
  calcDoc,
  calcLine,
  defaultEntryUnit,
  formatQty,
  GST_RATES,
  inr,
  priceUnitLabel,
  toBase,
  type EntryUnit,
  type StockUnit,
} from "@shared/erp";
import { cn } from "@/lib/utils";
export type EditorProduct = {
  id: number;
  sku: string;
  name: string;
  kind: "raw" | "packing" | "finished";
  stockUnit: StockUnit;
  density: number;
  gstRate: number;
  salePrice: number;
  purchasePrice: number;
  avgCost: number;
  hsnCode: string | null;
  active?: boolean;
};
export type EditorLine = {
  key: string;
  productId: number | null;
  enteredQty: string;
  enteredUnit: EntryUnit;
  rate: string;
  discountPct: string;
  gstRate: string;
  batchNo?: string;
  mfgDate?: string;
  expiryDate?: string;
  description?: string;
};
let seq = 0;
export function newLine(): EditorLine {
  return {
    key: `line-${Date.now()}-${++seq}`,
    productId: null,
    enteredQty: "",
    enteredUnit: "pcs",
    rate: "",
    discountPct: "0",
    gstRate: "",
  };
}
export const emptyLine = newLine;
export function computeLine(
  line: EditorLine,
  product: EditorProduct | null,
  interstate: boolean
) {
  if (!product || !(Number(line.enteredQty) > 0) || line.rate === "")
    return { line, product, qtyBase: 0, gstRate: 0, calc: null, error: "" };
  try {
    const qtyBase = toBase(
      Number(line.enteredQty),
      line.enteredUnit,
      product.stockUnit,
      product.density
    );
    const gstRate =
      line.gstRate === "" ? product.gstRate : Number(line.gstRate);
    return {
      line,
      product,
      qtyBase,
      gstRate,
      calc: calcLine({
        qtyBase,
        stockUnit: product.stockUnit,
        rate: Number(line.rate),
        discountPct: Number(line.discountPct) || 0,
        gstRate,
        interstate,
      }),
      error: "",
    };
  } catch (e) {
    return {
      line,
      product,
      qtyBase: 0,
      gstRate: 0,
      calc: null,
      error: (e as Error).message,
    };
  }
}
export function computeAll(
  lines: EditorLine[],
  products: EditorProduct[],
  interstate: boolean,
  charges = 0
) {
  const computed = lines.map(l =>
    computeLine(l, products.find(p => p.id === l.productId) ?? null, interstate)
  );
  return {
    computed,
    totals: calcDoc(
      computed.flatMap(c => (c.calc ? [c.calc] : [])),
      charges
    ),
  };
}
export const computeLines = computeAll;
export function linesToPayload(lines: EditorLine[]) {
  return lines
    .filter(l => l.productId !== null || l.enteredQty !== "" || l.rate !== "")
    .map(l => ({
      productId: l.productId ?? 0,
      enteredQty: Number(l.enteredQty),
      enteredUnit: l.enteredUnit,
      rate: Number(l.rate),
      discountPct: Number(l.discountPct) || 0,
      gstRate: l.gstRate === "" ? undefined : Number(l.gstRate),
      description: l.description || undefined,
      batchNo: l.batchNo || undefined,
      mfgDate: l.mfgDate || undefined,
      expiryDate: l.expiryDate || undefined,
    }));
}
export const linesToInput = linesToPayload;
export function LineItemsEditor({
  lines,
  onChange,
  products,
  interstate,
  defaultRate,
  showBatch = false,
  stockByProduct,
  productFilter,
  readOnly = false,
}: {
  lines: EditorLine[];
  onChange: (lines: EditorLine[]) => void;
  products: EditorProduct[];
  interstate: boolean;
  defaultRate: (p: EditorProduct) => number;
  showBatch?: boolean;
  stockByProduct?: Map<number, number>;
  productFilter?: (p: EditorProduct) => boolean;
  readOnly?: boolean;
}) {
  const options = useMemo(
    () =>
      products
        .filter(p => p.active !== false && (!productFilter || productFilter(p)))
        .map(p => ({
          value: p.id,
          label: p.name,
          sub: `${p.sku} · ${priceUnitLabel(p.stockUnit)}${stockByProduct ? ` · ${formatQty(stockByProduct.get(p.id) ?? 0, p.stockUnit)} available` : ""}`,
        })),
    [products, productFilter, stockByProduct]
  );
  const update = (key: string, patch: Partial<EditorLine>) =>
    onChange(lines.map(l => (l.key === key ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-3">
      {lines.map((l, i) => {
        const p = products.find(p => p.id === l.productId);
        const c = computeLine(l, p ?? null, interstate);
        const available =
          p && stockByProduct ? (stockByProduct.get(p.id) ?? 0) : null;
        const short = available !== null && c.qtyBase > available + 0.0005;
        return (
          <div key={l.key} className="border rounded-lg p-3 bg-card">
            <div className="grid grid-cols-12 gap-3 items-end">
              <div className="col-span-12 md:col-span-4">
                <Cap>#{i + 1} Product</Cap>
                <SearchSelect
                  options={options}
                  value={l.productId}
                  placeholder="Choose product…"
                  disabled={readOnly}
                  onChange={v => {
                    const pp = products.find(x => x.id === Number(v));
                    if (pp)
                      update(l.key, {
                        productId: pp.id,
                        enteredUnit: defaultEntryUnit(pp.stockUnit),
                        rate: String(defaultRate(pp)),
                        gstRate: "",
                      });
                  }}
                />
              </div>
              <div className="col-span-7 md:col-span-3">
                <Cap>Quantity</Cap>
                <div className="flex gap-1.5">
                  <Input
                    aria-label={`Item ${i + 1} quantity`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={l.enteredQty}
                    onChange={e =>
                      update(l.key, { enteredQty: e.target.value })
                    }
                    disabled={!p || readOnly}
                  />
                  <Select
                    value={l.enteredUnit}
                    onValueChange={v =>
                      update(l.key, { enteredUnit: v as EntryUnit })
                    }
                    disabled={!p || readOnly}
                  >
                    <SelectTrigger className="w-20 shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(p ? allowedUnits(p.stockUnit) : ["pcs"]).map(u => (
                        <SelectItem key={u} value={u}>
                          {u === "pcs" && p?.kind === "finished"
                            ? "bottle / pc"
                            : u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="col-span-5 md:col-span-2">
                <Cap>₹ Rate{p ? ` / ${priceUnitLabel(p.stockUnit)}` : ""}</Cap>
                <Input
                  aria-label={`Item ${i + 1} rate`}
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={l.rate}
                  onChange={e => update(l.key, { rate: e.target.value })}
                  disabled={!p || readOnly}
                />
              </div>
              <div className="col-span-3 md:col-span-1">
                <Cap>Disc %</Cap>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputMode="decimal"
                  value={l.discountPct}
                  onChange={e => update(l.key, { discountPct: e.target.value })}
                  disabled={!p || readOnly}
                />
              </div>
              <div className="col-span-4 md:col-span-1">
                <Cap>GST %</Cap>
                <Select
                  value={l.gstRate === "" ? "auto" : l.gstRate}
                  onValueChange={v =>
                    update(l.key, { gstRate: v === "auto" ? "" : v })
                  }
                  disabled={!p || readOnly}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">
                      {p ? `${p.gstRate}%` : "Auto"}
                    </SelectItem>
                    {GST_RATES.map(r => (
                      <SelectItem key={r} value={String(r)}>
                        {r}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-5 md:col-span-1 text-right">
                <Cap>Amount</Cap>
                <div className="h-9 flex items-center justify-end font-semibold text-sm tabular">
                  {c.calc ? inr(c.calc.total) : "—"}
                </div>
              </div>
            </div>
            {showBatch && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <div>
                  <Cap>Batch reference</Cap>
                  <Input
                    placeholder="Auto if blank"
                    value={l.batchNo ?? ""}
                    onChange={e => update(l.key, { batchNo: e.target.value })}
                  />
                </div>
                <div>
                  <Cap>Manufactured</Cap>
                  <Input
                    type="date"
                    value={l.mfgDate ?? ""}
                    onChange={e => update(l.key, { mfgDate: e.target.value })}
                  />
                </div>
                <div>
                  <Cap>Expiry</Cap>
                  <Input
                    type="date"
                    value={l.expiryDate ?? ""}
                    onChange={e =>
                      update(l.key, { expiryDate: e.target.value })
                    }
                  />
                </div>
              </div>
            )}
            <div className="flex gap-2 items-center justify-between mt-2">
              <div
                className={cn(
                  "text-xs text-muted-foreground",
                  short && "text-destructive font-semibold"
                )}
              >
                {p && c.qtyBase > 0 && `= ${formatQty(c.qtyBase, p.stockUnit)}`}
                {p &&
                  available !== null &&
                  ` · ${short ? "Short stock: " : ""}${formatQty(available, p.stockUnit)} available`}
                {c.error && <span className="text-destructive">{c.error}</span>}
              </div>
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="text-destructive h-7"
                  aria-label={`Remove item ${i + 1}`}
                  onClick={() =>
                    onChange(
                      lines.length > 1
                        ? lines.filter(x => x.key !== l.key)
                        : [newLine()]
                    )
                  }
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {!readOnly && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => onChange([...lines, newLine()])}
        >
          <Plus className="size-4 mr-1" />
          Add item
        </Button>
      )}
    </div>
  );
}
function Cap({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
      {children}
    </div>
  );
}
export function TotalsPanel({
  totals,
  interstate,
  className,
  extraRows,
}: {
  totals: ReturnType<typeof calcDoc>;
  interstate: boolean;
  className?: string;
  extraRows?: React.ReactNode;
}) {
  const row = (label: string, value: number, strong = false) => (
    <div
      className={cn(
        "flex justify-between gap-4 py-1 text-sm",
        strong && "font-bold text-base border-t-2 border-double mt-2 pt-3"
      )}
    >
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className="tabular">{inr(value)}</span>
    </div>
  );
  return (
    <div className={cn("border bg-card rounded-lg p-4", className)}>
      {row("Gross amount", totals.gross)}
      {totals.discount > 0 && row("Discount", -totals.discount)}
      {row("Taxable value", totals.taxable)}
      {interstate ? (
        row("IGST", totals.igst)
      ) : (
        <>
          {row("CGST", totals.cgst)}
          {row("SGST", totals.sgst)}
        </>
      )}
      {totals.otherCharges > 0 &&
        row("Freight / other charges", totals.otherCharges)}
      {extraRows}
      {row("Round off", totals.roundOff)}
      {row("Grand total", totals.total, true)}
      <p className="text-xs italic text-muted-foreground mt-2">
        {amountInWords(totals.total)}
      </p>
    </div>
  );
}
