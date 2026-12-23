import * as React from "react";
import { ArrowRightLeft, Boxes, Plus, Save, Warehouse } from "lucide-react";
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
  StatCard,
  StatusBadge,
} from "@/components/erp/kit";
import { trpc } from "@/lib/trpc";
import { errMsg } from "@/lib/format";
import { formatQty, inr, today } from "@shared/erp";

const blankGodown = {
  name: "",
  code: "",
  address: "",
  isDefault: false,
  active: true,
};
const blankAdjust = {
  productId: "",
  godownId: "",
  qty: "",
  unit: "pcs",
  costRate: "",
  txDate: today(),
  batchNo: "",
  note: "",
};
const blankTransfer = {
  productId: "",
  fromGodownId: "",
  toGodownId: "",
  qty: "",
  unit: "pcs",
  txDate: today(),
  note: "",
};

export default function Inventory() {
  const [view, setView] = React.useState<
    "balances" | "batches" | "ledger" | "low"
  >("balances");
  const [adjust, setAdjust] = React.useState(blankAdjust);
  const [transfer, setTransfer] = React.useState(blankTransfer);
  const [godown, setGodown] = React.useState(blankGodown);
  const [godownId, setGodownId] = React.useState<number | undefined>();
  const utils = trpc.useUtils() as any;
  const products = (trpc as any).products.list.useQuery({ active: true });
  const godowns = (trpc as any).godowns.list.useQuery();
  const balances = (trpc as any).inventory.balances.useQuery();
  const batches = (trpc as any).inventory.batches.useQuery();
  const ledger = (trpc as any).inventory.ledger.useQuery();
  const lowStock = (trpc as any).inventory.lowStock.useQuery();
  const saveAdjust = (trpc as any).inventory.adjust.useMutation({
    onSuccess: () => {
      toast.success("Stock adjustment posted");
      setAdjust(blankAdjust);
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const saveTransfer = (trpc as any).inventory.transfer.useMutation({
    onSuccess: () => {
      toast.success("Stock transferred");
      setTransfer(blankTransfer);
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const saveGodown = (trpc as any).godowns.upsert.useMutation({
    onSuccess: () => {
      toast.success("Godown saved");
      setGodown(blankGodown);
      setGodownId(undefined);
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const productRows = products.data ?? [];
  const godownRows = godowns.data ?? [];
  const balanceRows = balances.data ?? [];
  const totalValue = balanceRows.reduce(
    (sum: number, row: any) => sum + Number(row.value ?? 0),
    0
  );
  const totalQty = balanceRows.reduce(
    (sum: number, row: any) => sum + Number(row.qty ?? 0),
    0
  );
  const product = (id: string) =>
    productRows.find((row: any) => row.id === Number(id));
  const validateQty = (value: string) =>
    Number.isFinite(Number(value)) && Number(value) > 0;
  const submitAdjust = (event: React.FormEvent) => {
    event.preventDefault();
    const p = product(adjust.productId);
    if (
      !p ||
      !adjust.godownId ||
      !Number.isFinite(Number(adjust.qty)) ||
      Number(adjust.qty) === 0
    )
      return toast.error(
        "Choose a product and godown and enter a non-zero quantity."
      );
    if (Number(adjust.costRate || 0) < 0)
      return toast.error("Cost cannot be negative.");
    saveAdjust.mutate({
      productId: Number(adjust.productId),
      godownId: Number(adjust.godownId),
      qty: Number(adjust.qty),
      unit: adjust.unit,
      costRate: Number(adjust.costRate || 0),
      txDate: adjust.txDate,
      batchNo: adjust.batchNo || null,
      note: adjust.note || null,
    });
  };
  const submitTransfer = (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !transfer.productId ||
      !transfer.fromGodownId ||
      !transfer.toGodownId ||
      !validateQty(transfer.qty)
    )
      return toast.error(
        "Complete both godowns and enter a positive quantity."
      );
    if (transfer.fromGodownId === transfer.toGodownId)
      return toast.error("Choose different source and destination godowns.");
    saveTransfer.mutate({
      productId: Number(transfer.productId),
      fromGodownId: Number(transfer.fromGodownId),
      toGodownId: Number(transfer.toGodownId),
      qty: Number(transfer.qty),
      unit: transfer.unit,
      txDate: transfer.txDate,
      note: transfer.note || null,
    });
  };
  const godownSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!godown.name.trim()) return toast.error("Godown name is required.");
    saveGodown.mutate({ ...godown, id: godownId });
  };
  const setAdjustField = (key: keyof typeof blankAdjust, value: string) =>
    setAdjust(current => ({ ...current, [key]: value }));
  const setTransferField = (key: keyof typeof blankTransfer, value: string) =>
    setTransfer(current => ({ ...current, [key]: value }));
  const unitsFor = (idValue: string) => {
    const p = product(idValue);
    if (!p) return ["pcs"];
    return p.stockUnit === "pcs" ? ["pcs"] : ["ml", "L", "g", "kg"];
  };
  React.useEffect(() => {
    if (adjust.productId)
      setAdjust(current => ({
        ...current,
        unit: unitsFor(current.productId)[0],
      }));
  }, [adjust.productId]);
  React.useEffect(() => {
    if (transfer.productId)
      setTransfer(current => ({
        ...current,
        unit: unitsFor(current.productId)[0],
      }));
  }, [transfer.productId]);
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Inventory"
        eyebrow="Stock ledger"
        description="Every adjustment and transfer posts through the FIFO ledger. Balances aggregate across godowns."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                document
                  .getElementById("adjust-stock")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              <Plus className="mr-2 size-4" />
              Adjust stock
            </Button>
            <Button
              onClick={() =>
                document
                  .getElementById("transfer-stock")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              <ArrowRightLeft className="mr-2 size-4" />
              Transfer
            </Button>
          </div>
        }
      />
      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Stock value"
          value={inr(totalValue)}
          icon={<Boxes className="size-5" />}
        />
        <StatCard
          label="Ledger quantity"
          value={formatQty(totalQty)}
          sub="Base units across godowns"
          icon={<Warehouse className="size-5" />}
        />
        <StatCard
          label="Low-stock lines"
          value={String((lowStock.data ?? []).length)}
          sub="Across all godowns"
          icon={
            <StatusBadge
              status={(lowStock.data ?? []).length ? "Attention" : "In stock"}
            />
          }
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Section
          title="Stock register"
          actions={
            <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
              {(
                [
                  ["balances", "Balances"],
                  ["batches", "Batches"],
                  ["ledger", "Ledger"],
                  ["low", "Low stock"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={view === key ? "default" : "ghost"}
                  onClick={() => setView(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
          }
        >
          {balances.isLoading ? (
            <LoadingBlock />
          ) : balances.isError ? (
            <EmptyState
              title="Inventory could not be loaded"
              description={errMsg(balances.error)}
              action={
                <Button
                  variant="outline"
                  onClick={() => void balances.refetch()}
                >
                  Try again
                </Button>
              }
            />
          ) : view === "balances" ? (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Godown</th>
                    <th>SKU</th>
                    <th className="numeric">Qty</th>
                    <th className="numeric">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceRows.length ? (
                    balanceRows.map((row: any) => (
                      <tr key={`${row.productId}-${row.godownId}`}>
                        <td className="font-semibold text-olive">
                          {row.productName}
                        </td>
                        <td>{row.godownName}</td>
                        <td>{row.sku}</td>
                        <td className="numeric tabular">
                          {formatQty(Number(row.qty), row.stockUnit)}
                        </td>
                        <td className="numeric tabular">
                          {inr(Number(row.value))}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState
                          title="No stock posted"
                          description="Use an adjustment or record a purchase receipt to begin the ledger."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableCard>
          ) : view === "batches" ? (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Product</th>
                    <th>Godown</th>
                    <th className="numeric">Qty</th>
                    <th className="numeric">Cost rate</th>
                    <th>Expiry</th>
                  </tr>
                </thead>
                <tbody>
                  {(batches.data ?? []).map((row: any) => (
                    <tr key={`${row.productId}-${row.godownId}-${row.batchNo}`}>
                      <td>{row.batchNo || "—"}</td>
                      <td>{row.productName}</td>
                      <td>{row.godownName}</td>
                      <td className="numeric tabular">
                        {formatQty(Number(row.qty), row.stockUnit)}
                      </td>
                      <td className="numeric tabular">
                        {inr(Number(row.costRate))}
                      </td>
                      <td>{row.expiryDate || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          ) : view === "ledger" ? (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product / godown</th>
                    <th>Reference</th>
                    <th className="numeric">Qty</th>
                    <th className="numeric">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {(ledger.data ?? []).map((row: any) => (
                    <tr key={row.id}>
                      <td>{row.txDate}</td>
                      <td>
                        <div>{row.productName}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.godownName} · {row.batchNo || "no batch"}
                        </div>
                      </td>
                      <td>
                        <div className="capitalize">
                          {row.refType.replaceAll("_", " ")}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {row.refNo || "—"}
                        </div>
                      </td>
                      <td
                        className={`numeric tabular font-semibold ${Number(row.qty) < 0 ? "text-red-700" : "text-emerald-700"}`}
                      >
                        {Number(row.qty) > 0 ? "+" : ""}
                        {formatQty(Number(row.qty), row.stockUnit)}
                      </td>
                      <td className="numeric tabular">
                        {inr(Number(row.costRate))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          ) : (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Stock unit</th>
                    <th className="numeric">Available</th>
                    <th className="numeric">Reorder level</th>
                  </tr>
                </thead>
                <tbody>
                  {(lowStock.data ?? []).map((row: any) => (
                    <tr key={row.id}>
                      <td className="font-semibold text-olive">{row.name}</td>
                      <td>{row.stockUnit}</td>
                      <td className="numeric tabular text-red-700">
                        {formatQty(Number(row.qty), row.stockUnit)}
                      </td>
                      <td className="numeric tabular">
                        {formatQty(Number(row.reorderLevel), row.stockUnit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!(lowStock.data ?? []).length && (
                <EmptyState
                  title="Stock levels look healthy"
                  description="No active product is below its reorder level."
                />
              )}
            </TableCard>
          )}
        </Section>
        <div className="space-y-6">
          <Section
            title="Godowns"
            description="Maintain active storage locations."
          >
            <form
              onSubmit={godownSubmit}
              className="space-y-3 rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm"
            >
              <Field label="Name" required>
                <Input
                  value={godown.name}
                  onChange={e => setGodown({ ...godown, name: e.target.value })}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Code">
                  <Input
                    value={godown.code}
                    onChange={e =>
                      setGodown({ ...godown, code: e.target.value })
                    }
                  />
                </Field>
                <Field label="Address">
                  <Input
                    value={godown.address}
                    onChange={e =>
                      setGodown({ ...godown, address: e.target.value })
                    }
                  />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={godown.isDefault}
                  onChange={e =>
                    setGodown({ ...godown, isDefault: e.target.checked })
                  }
                />{" "}
                Default godown
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={godown.active}
                  onChange={e =>
                    setGodown({ ...godown, active: e.target.checked })
                  }
                />{" "}
                Active
              </label>
              <Button type="submit" disabled={saveGodown.isPending}>
                <Save className="mr-2 size-4" />
                Save godown
              </Button>
            </form>
            <div className="mt-3 space-y-1">
              {godownRows.map((row: any) => (
                <button
                  type="button"
                  key={row.id}
                  onClick={() => {
                    setGodownId(row.id);
                    setGodown({
                      name: row.name,
                      code: row.code ?? "",
                      address: row.address ?? "",
                      isDefault: row.isDefault,
                      active: row.active,
                    });
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>
                    {row.name}{" "}
                    <span className="text-xs text-muted-foreground">
                      {row.code || ""}
                    </span>
                  </span>
                  <StatusBadge
                    status={
                      row.active
                        ? row.isDefault
                          ? "Default"
                          : "Active"
                        : "Inactive"
                    }
                  />
                </button>
              ))}
            </div>
          </Section>
          <Section
            title="Quick posting"
            description="Use positive adjustments to receive stock and negative adjustments to write off stock."
          >
            <form
              id="adjust-stock"
              onSubmit={submitAdjust}
              className="space-y-3 rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm"
            >
              <Field label="Product" required>
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={adjust.productId}
                  onChange={e => setAdjustField("productId", e.target.value)}
                >
                  <option value="">Select product</option>
                  {productRows.map((row: any) => (
                    <option key={row.id} value={row.id}>
                      {row.name} · {row.sku}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Godown" required>
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={adjust.godownId}
                    onChange={e => setAdjustField("godownId", e.target.value)}
                  >
                    <option value="">Select godown</option>
                    {godownRows
                      .filter((row: any) => row.active)
                      .map((row: any) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Quantity" required>
                  <Input
                    type="number"
                    step="0.001"
                    value={adjust.qty}
                    onChange={e => setAdjustField("qty", e.target.value)}
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Unit">
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={adjust.unit}
                    onChange={e => setAdjustField("unit", e.target.value)}
                  >
                    {unitsFor(adjust.productId).map(unit => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Cost rate">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={adjust.costRate}
                    onChange={e => setAdjustField("costRate", e.target.value)}
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Date">
                  <Input
                    type="date"
                    value={adjust.txDate}
                    onChange={e => setAdjustField("txDate", e.target.value)}
                  />
                </Field>
                <Field label="Batch">
                  <Input
                    value={adjust.batchNo}
                    onChange={e => setAdjustField("batchNo", e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Note">
                <Input
                  value={adjust.note}
                  onChange={e => setAdjustField("note", e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={saveAdjust.isPending}>
                Post adjustment
              </Button>
            </form>
          </Section>
          <Section
            title="Transfer stock"
            description="FIFO issues the source and receives the destination at the transferred cost."
          >
            <form
              id="transfer-stock"
              onSubmit={submitTransfer}
              className="space-y-3 rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm"
            >
              <Field label="Product" required>
                <select
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={transfer.productId}
                  onChange={e => setTransferField("productId", e.target.value)}
                >
                  <option value="">Select product</option>
                  {productRows.map((row: any) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="From" required>
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={transfer.fromGodownId}
                    onChange={e =>
                      setTransferField("fromGodownId", e.target.value)
                    }
                  >
                    <option value="">Source</option>
                    {godownRows
                      .filter((row: any) => row.active)
                      .map((row: any) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="To" required>
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={transfer.toGodownId}
                    onChange={e =>
                      setTransferField("toGodownId", e.target.value)
                    }
                  >
                    <option value="">Destination</option>
                    {godownRows
                      .filter((row: any) => row.active)
                      .map((row: any) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Quantity" required>
                  <Input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={transfer.qty}
                    onChange={e => setTransferField("qty", e.target.value)}
                  />
                </Field>
                <Field label="Unit">
                  <select
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={transfer.unit}
                    onChange={e => setTransferField("unit", e.target.value)}
                  >
                    {unitsFor(transfer.productId).map(unit => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Date">
                  <Input
                    type="date"
                    value={transfer.txDate}
                    onChange={e => setTransferField("txDate", e.target.value)}
                  />
                </Field>
                <Field label="Note">
                  <Input
                    value={transfer.note}
                    onChange={e => setTransferField("note", e.target.value)}
                  />
                </Field>
              </div>
              <Button type="submit" disabled={saveTransfer.isPending}>
                <ArrowRightLeft className="mr-2 size-4" />
                Post transfer
              </Button>
            </form>
          </Section>
        </div>
      </div>
    </main>
  );
}
