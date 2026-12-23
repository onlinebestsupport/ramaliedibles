import * as React from "react";
import { Plus, Search, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  LoadingBlock,
  Field,
  StatusBadge,
} from "@/components/erp/kit";
import { trpc } from "@/lib/trpc";
import { errMsg } from "@/lib/format";
import { inr, type StockUnit } from "@shared/erp";

const blank = {
  sku: "",
  name: "",
  oilType: "",
  kind: "raw" as "raw" | "packing" | "finished",
  stockUnit: "ml" as StockUnit,
  packSize: "",
  packUnit: "L",
  density: "0.916",
  hsnCode: "",
  gstRate: "5",
  salePrice: "",
  mrp: "",
  purchasePrice: "",
  reorderLevel: "",
  active: true,
};
type ProductForm = typeof blank;
const number = (value: string) => (value === "" ? undefined : Number(value));

export default function Products() {
  const [search, setSearch] = React.useState("");
  const [showInactive, setShowInactive] = React.useState(true);
  const [form, setForm] = React.useState<ProductForm>(blank);
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const utils = trpc.useUtils() as any;
  const query = (trpc as any).products.list.useQuery({
    active: showInactive ? undefined : true,
    search: search || undefined,
  });
  const save = (trpc as any).products.upsert.useMutation({
    onSuccess: () => {
      toast.success("Product saved");
      setForm(blank);
      setEditingId(undefined);
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const rows = query.data ?? [];
  const set = (key: keyof ProductForm, value: string | boolean) =>
    setForm(current => ({ ...current, [key]: value }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const numeric = [
      "density",
      "gstRate",
      "salePrice",
      "purchasePrice",
      "reorderLevel",
    ] as const;
    if (!form.sku.trim() || !form.name.trim())
      return toast.error("SKU and product name are required.");
    if (
      numeric.some(
        key => !Number.isFinite(Number(form[key])) || Number(form[key]) < 0
      ) ||
      Number(form.density) <= 0
    )
      return toast.error("Check the numeric product fields.");
    if (
      form.kind === "finished" &&
      (!form.packSize || Number(form.packSize) <= 0 || !form.packUnit)
    )
      return toast.error(
        "Finished products need a positive pack size and unit."
      );
    save.mutate({
      id: editingId,
      sku: form.sku.trim(),
      name: form.name.trim(),
      oilType: form.oilType || null,
      kind: form.kind,
      stockUnit: form.stockUnit,
      packSize: number(form.packSize) ?? null,
      packUnit: form.packUnit
        ? (form.packUnit as "ml" | "L" | "g" | "kg")
        : null,
      density: Number(form.density),
      hsnCode: form.hsnCode || null,
      gstRate: Number(form.gstRate),
      salePrice: Number(form.salePrice || 0),
      mrp: number(form.mrp) ?? null,
      purchasePrice: Number(form.purchasePrice || 0),
      reorderLevel: Number(form.reorderLevel || 0),
      active: form.active,
    });
  };
  const edit = (row: any) =>
    setForm({
      sku: row.sku,
      name: row.name,
      oilType: row.oilType ?? "",
      kind: row.kind,
      stockUnit: row.stockUnit,
      packSize: row.packSize?.toString() ?? "",
      packUnit: row.packUnit ?? "L",
      density: String(row.density ?? 0.916),
      hsnCode: row.hsnCode ?? "",
      gstRate: String(row.gstRate ?? 5),
      salePrice: String(row.salePrice ?? ""),
      mrp: row.mrp == null ? "" : String(row.mrp),
      purchasePrice: String(row.purchasePrice ?? ""),
      reorderLevel: String(row.reorderLevel ?? ""),
      active: Boolean(row.active),
    });
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Products"
        eyebrow="Masters / catalogue"
        description="Keep every oil, pack and material tied to one stock unit. Unit changes are locked after the first ledger entry."
        actions={
          <Button
            onClick={() => {
              setForm(blank);
              setEditingId(undefined);
            }}
          >
            <Plus className="mr-2 size-4" />
            New product
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Section
          title="Product register"
          description={`${rows.length} product${rows.length === 1 ? "" : "s"} shown`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Search SKU or name"
                  className="w-56 pl-9"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={event => setShowInactive(event.target.checked)}
                />{" "}
                Show inactive
              </label>
            </div>
          }
        >
          {query.isLoading ? (
            <LoadingBlock />
          ) : query.isError ? (
            <EmptyState
              title="Products could not be loaded"
              description={errMsg(query.error)}
              action={
                <Button variant="outline" onClick={() => void query.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : rows.length === 0 ? (
            <TableCard>
              <EmptyState
                title="No products yet"
                description="Add the first raw oil, package or finished pack."
                action={
                  <Button
                    onClick={() => {
                      setForm(blank);
                      setEditingId(undefined);
                    }}
                  >
                    Add product
                  </Button>
                }
              />
            </TableCard>
          ) : (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Kind</th>
                    <th>Unit</th>
                    <th className="numeric">Sale price</th>
                    <th className="numeric">Reorder</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row: any) => (
                    <tr key={row.id}>
                      <td className="font-semibold text-olive">{row.sku}</td>
                      <td>
                        <div className="font-semibold">{row.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.oilType || row.hsnCode || "—"}
                        </div>
                      </td>
                      <td className="capitalize">{row.kind}</td>
                      <td>{row.stockUnit}</td>
                      <td className="numeric tabular">
                        {inr(Number(row.salePrice ?? 0))}
                      </td>
                      <td className="numeric tabular">
                        {row.reorderLevel
                          ? `${row.reorderLevel} ${row.stockUnit}`
                          : "—"}
                      </td>
                      <td>
                        <StatusBadge
                          status={row.active ? "Active" : "Inactive"}
                        />
                      </td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingId(row.id);
                            edit(row);
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          )}
        </Section>
        <Section
          title={editingId ? "Edit product" : "New product"}
          description="Rates are per price unit (L, kg or piece)."
        >
          <form
            onSubmit={submit}
            className="space-y-4 rounded-xl border border-stone-200/80 bg-white p-5 shadow-sm"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SKU" required>
                <Input
                  value={form.sku}
                  onChange={e => set("sku", e.target.value)}
                  required
                />
              </Field>
              <Field label="Name" required>
                <Input
                  value={form.name}
                  onChange={e => set("name", e.target.value)}
                  required
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kind">
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.kind}
                  onChange={e => set("kind", e.target.value)}
                >
                  <option value="raw">Raw oil</option>
                  <option value="packing">Packing</option>
                  <option value="finished">Finished pack</option>
                </select>
              </Field>
              <Field label="Stock unit">
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.stockUnit}
                  onChange={e => set("stockUnit", e.target.value)}
                >
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                  <option value="pcs">pcs</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Oil type">
                <Input
                  value={form.oilType}
                  onChange={e => set("oilType", e.target.value)}
                  placeholder="Gingelly"
                />
              </Field>
              <Field label="HSN code">
                <Input
                  value={form.hsnCode}
                  onChange={e => set("hsnCode", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Density" hint="kg/L">
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.density}
                  onChange={e => set("density", e.target.value)}
                />
              </Field>
              <Field label="Pack size">
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.packSize}
                  onChange={e => set("packSize", e.target.value)}
                />
              </Field>
              <Field label="Pack unit">
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={form.packUnit}
                  onChange={e => set("packUnit", e.target.value)}
                >
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="GST %">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.gstRate}
                  onChange={e => set("gstRate", e.target.value)}
                />
              </Field>
              <Field label="Reorder level">
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.reorderLevel}
                  onChange={e => set("reorderLevel", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Purchase price">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.purchasePrice}
                  onChange={e => set("purchasePrice", e.target.value)}
                />
              </Field>
              <Field label="Sale price">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.salePrice}
                  onChange={e => set("salePrice", e.target.value)}
                />
              </Field>
              <Field label="MRP">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.mrp}
                  onChange={e => set("mrp", e.target.value)}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={e => set("active", e.target.checked)}
              />{" "}
              Active in pickers
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={save.isPending}>
                <Save className="mr-2 size-4" />
                {save.isPending ? "Saving…" : "Save product"}
              </Button>
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setForm(blank);
                    setEditingId(undefined);
                  }}
                >
                  <X className="mr-2 size-4" />
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Section>
      </div>
    </main>
  );
}
