import * as React from "react";
import { Plus, Save, Tags, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  LoadingBlock,
  Field,
  Money,
  StatusBadge,
} from "@/components/erp/kit";
import { StateSelect } from "@/components/erp/pickers";
import { trpc } from "@/lib/trpc";
import { errMsg } from "@/lib/format";
import { inr } from "@shared/erp";

type Mode = "supplier" | "customer";
const supplierBlank = {
  name: "",
  contactPerson: "",
  gstin: "",
  stateCode: "33",
  address: "",
  city: "",
  phone: "",
  email: "",
  openingBalance: "0",
  paymentTermsDays: "0",
  active: true,
};
const customerBlank = {
  name: "",
  contactPerson: "",
  gstin: "",
  stateCode: "33",
  address: "",
  city: "",
  phone: "",
  email: "",
  openingBalance: "0",
  type: "distributor",
  creditLimit: "0",
  creditDays: "30",
  priceListId: "",
  active: true,
};
const priceBlank = {
  name: "",
  description: "",
  items: [] as { productId: number; rate: string }[],
};

function PartyForm({
  mode,
  value,
  onChange,
  onSave,
  pending,
  editing,
}: {
  mode: Mode;
  value: any;
  onChange: (next: any) => void;
  onSave: () => void;
  pending: boolean;
  editing: boolean;
}) {
  const set = (key: string, next: string | boolean | null) =>
    onChange({ ...value, [key]: next });
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        onSave();
      }}
      className="space-y-4 rounded-xl border border-stone-200/80 bg-white p-5 shadow-sm"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required>
          <Input
            value={value.name}
            onChange={e => set("name", e.target.value)}
            required
          />
        </Field>
        <Field label="Contact person">
          <Input
            value={value.contactPerson}
            onChange={e => set("contactPerson", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="GSTIN">
          <Input
            value={value.gstin}
            onChange={e => set("gstin", e.target.value)}
          />
        </Field>
        <Field label="State" required>
          <StateSelect
            value={value.stateCode}
            onChange={next => set("stateCode", next)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone">
          <Input
            value={value.phone}
            onChange={e => set("phone", e.target.value)}
          />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            value={value.email}
            onChange={e => set("email", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City">
          <Input
            value={value.city}
            onChange={e => set("city", e.target.value)}
          />
        </Field>
        <Field label="Address">
          <Input
            value={value.address}
            onChange={e => set("address", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Opening balance"
          hint="Receivable for customers; payable for suppliers"
        >
          <Input
            type="number"
            min="0"
            step="0.01"
            value={value.openingBalance}
            onChange={e => set("openingBalance", e.target.value)}
          />
        </Field>
        {mode === "supplier" ? (
          <Field label="Payment terms (days)">
            <Input
              type="number"
              min="0"
              max="365"
              value={value.paymentTermsDays}
              onChange={e => set("paymentTermsDays", e.target.value)}
            />
          </Field>
        ) : (
          <Field label="Customer type">
            <select
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              value={value.type}
              onChange={e => set("type", e.target.value)}
            >
              <option value="distributor">Distributor</option>
              <option value="wholesale">Wholesale</option>
              <option value="retail">Retail</option>
            </select>
          </Field>
        )}
      </div>
      {mode === "customer" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Credit limit">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={value.creditLimit}
              onChange={e => set("creditLimit", e.target.value)}
            />
          </Field>
          <Field label="Credit days">
            <Input
              type="number"
              min="0"
              max="365"
              value={value.creditDays}
              onChange={e => set("creditDays", e.target.value)}
            />
          </Field>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.active}
          onChange={e => set("active", e.target.checked)}
        />{" "}
        Active in document pickers
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          <Save className="mr-2 size-4" />
          {pending ? "Saving…" : editing ? "Save changes" : `Add ${mode}`}
        </Button>
        {editing && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              onChange(mode === "supplier" ? supplierBlank : customerBlank)
            }
          >
            <X className="mr-2 size-4" />
            Clear
          </Button>
        )}
      </div>
    </form>
  );
}

function PriceListsDialog({
  open,
  onOpenChange,
  products,
  lists,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  products: any[];
  lists: any[];
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<any>(priceBlank);
  const utils = trpc.useUtils() as any;
  const save = (trpc as any).priceLists.upsert.useMutation({
    onSuccess: () => {
      toast.success("Price list saved");
      setForm(priceBlank);
      onOpenChange(false);
      onSaved();
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const edit = (row: any) =>
    setForm({
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      items: (row.items ?? []).map((item: any) => ({
        productId: item.productId,
        rate: String(item.rate),
      })),
    });
  const addLine = () =>
    setForm((current: any) => ({
      ...current,
      items: [...current.items, { productId: products[0]?.id ?? 0, rate: "" }],
    }));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return toast.error("Price list name is required.");
    if (
      form.items.some(
        (item: any) =>
          !item.productId ||
          !Number.isFinite(Number(item.rate)) ||
          Number(item.rate) < 0
      )
    )
      return toast.error(
        "Every price list row needs a product and non-negative rate."
      );
    save.mutate({
      id: form.id,
      name: form.name.trim(),
      description: form.description || null,
      items: form.items.map((item: any) => ({
        productId: Number(item.productId),
        rate: Number(item.rate),
      })),
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Customer price lists</DialogTitle>
          <DialogDescription>
            Rates are per L, kg or piece according to the product stock unit.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {lists.map((row: any) => (
            <div
              key={row.id}
              className="flex items-center justify-between rounded-lg border px-3 py-2"
            >
              <div>
                <div className="font-semibold text-olive">{row.name}</div>
                <div className="text-xs text-muted-foreground">
                  {row.items?.length ?? 0} product rates
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => edit(row)}>
                Edit
              </Button>
            </div>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4 border-t pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="List name" required>
              <Input
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Description">
              <Input
                value={form.description}
                onChange={e =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </Field>
          </div>
          <div className="space-y-2">
            {form.items.map((item: any, index: number) => (
              <div
                key={`${index}-${item.productId}`}
                className="grid grid-cols-[minmax(0,1fr)_8rem_auto] gap-2"
              >
                <select
                  className="h-10 rounded-md border bg-white px-3 text-sm"
                  value={item.productId}
                  onChange={e =>
                    setForm({
                      ...form,
                      items: form.items.map((line: any, i: number) =>
                        i === index
                          ? { ...line, productId: Number(e.target.value) }
                          : line
                      ),
                    })
                  }
                >
                  {products.map((product: any) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Rate"
                  value={item.rate}
                  onChange={e =>
                    setForm({
                      ...form,
                      items: form.items.map((line: any, i: number) =>
                        i === index ? { ...line, rate: e.target.value } : line
                      ),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setForm({
                      ...form,
                      items: form.items.filter(
                        (_: any, i: number) => i !== index
                      ),
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={addLine}>
              <Plus className="mr-2 size-4" />
              Add product rate
            </Button>
            <Button type="submit" disabled={save.isPending}>
              <Save className="mr-2 size-4" />
              Save price list
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PartiesView({ mode }: { mode: Mode }) {
  const isSupplier = mode === "supplier";
  const [showInactive, setShowInactive] = React.useState(true);
  const [form, setForm] = React.useState<any>(
    isSupplier ? supplierBlank : customerBlank
  );
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [pricesOpen, setPricesOpen] = React.useState(false);
  const utils = trpc.useUtils() as any;
  const list = isSupplier
    ? (trpc as any).suppliers.list.useQuery()
    : (trpc as any).customers.list.useQuery();
  const products = (trpc as any).products.list.useQuery({ active: true });
  const lists = (trpc as any).priceLists.list.useQuery();
  const save = isSupplier
    ? (trpc as any).suppliers.upsert.useMutation({
        onSuccess: () => done("Supplier saved"),
      })
    : (trpc as any).customers.upsert.useMutation({
        onSuccess: () => done("Customer saved"),
      });
  function done(message: string) {
    toast.success(message);
    setForm(isSupplier ? supplierBlank : customerBlank);
    setEditingId(undefined);
    void utils.invalidate();
  }
  const rows = (list.data ?? []).filter(
    (row: any) => showInactive || row.active
  );
  const saveParty = () => {
    if (!form.name.trim() || !form.stateCode)
      return toast.error("Name and state are required.");
    const base = {
      id: editingId,
      name: form.name.trim(),
      contactPerson: form.contactPerson || null,
      gstin: form.gstin || null,
      stateCode: form.stateCode,
      address: form.address || null,
      city: form.city || null,
      phone: form.phone || null,
      email: form.email || null,
      openingBalance: Number(form.openingBalance || 0),
      active: Boolean(form.active),
    };
    if (isSupplier)
      save.mutate({
        ...base,
        paymentTermsDays: Number(form.paymentTermsDays || 0),
      });
    else
      save.mutate({
        ...base,
        type: form.type,
        creditLimit: Number(form.creditLimit || 0),
        creditDays: Number(form.creditDays || 0),
        priceListId: form.priceListId ? Number(form.priceListId) : null,
      });
  };
  const edit = (row: any) => {
    setEditingId(row.id);
    setForm(
      isSupplier
        ? {
            name: row.name,
            contactPerson: row.contactPerson ?? "",
            gstin: row.gstin ?? "",
            stateCode: row.stateCode,
            address: row.address ?? "",
            city: row.city ?? "",
            phone: row.phone ?? "",
            email: row.email ?? "",
            openingBalance: String(row.openingBalance ?? 0),
            paymentTermsDays: String(row.paymentTermsDays ?? 0),
            active: row.active,
          }
        : {
            name: row.name,
            contactPerson: row.contactPerson ?? "",
            gstin: row.gstin ?? "",
            stateCode: row.stateCode,
            address: row.address ?? "",
            city: row.city ?? "",
            phone: row.phone ?? "",
            email: row.email ?? "",
            openingBalance: String(row.openingBalance ?? 0),
            type: row.type,
            creditLimit: String(row.creditLimit ?? 0),
            creditDays: String(row.creditDays ?? 0),
            priceListId: row.priceListId ? String(row.priceListId) : "",
            active: row.active,
          }
    );
  };
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title={isSupplier ? "Suppliers" : "Customers"}
        eyebrow={`Masters / ${isSupplier ? "buying partners" : "selling partners"}`}
        description={
          isSupplier
            ? "Track supplier terms and payables from one register."
            : "Keep distributor details, credit limits and selling rates ready for invoices."
        }
        actions={
          !isSupplier && (
            <Button variant="outline" onClick={() => setPricesOpen(true)}>
              <Tags className="mr-2 size-4" />
              Price lists
            </Button>
          )
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Section
          title={isSupplier ? "Supplier register" : "Customer register"}
          description={`${rows.length} record${rows.length === 1 ? "" : "s"} shown`}
          actions={
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={e => setShowInactive(e.target.checked)}
              />{" "}
              Show inactive
            </label>
          }
        >
          {list.isLoading ? (
            <LoadingBlock />
          ) : list.isError ? (
            <EmptyState
              title="Register could not be loaded"
              description={errMsg(list.error)}
              action={
                <Button variant="outline" onClick={() => void list.refetch()}>
                  Try again
                </Button>
              }
            />
          ) : rows.length === 0 ? (
            <TableCard>
              <EmptyState
                title={`No ${mode}s yet`}
                description={`Add your first ${mode} to use it in documents.`}
              />
            </TableCard>
          ) : (
            <TableCard>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>GST state</th>
                    <th>Phone</th>
                    <th className="numeric">Outstanding</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row: any) => (
                    <tr key={row.id}>
                      <td>
                        <div className="font-semibold text-olive">
                          {row.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {row.contactPerson || row.email || "—"}
                        </div>
                      </td>
                      <td>{row.stateCode}</td>
                      <td>{row.phone || "—"}</td>
                      <td
                        className={`numeric tabular ${Number(row.outstanding) > 0 ? "text-amber-700" : "text-emerald-700"}`}
                      >
                        <Money value={Number(row.outstanding)} />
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
                          onClick={() => edit(row)}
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
          title={editingId ? `Edit ${mode}` : `New ${mode}`}
          description="Opening balances are included once in outstanding totals."
        >
          <PartyForm
            mode={mode}
            value={form}
            onChange={setForm}
            onSave={saveParty}
            pending={save.isPending}
            editing={Boolean(editingId)}
          />
          {!isSupplier && (
            <p className="mt-3 text-xs text-muted-foreground">
              Price list assignment is available after saving from the customer
              row or price-list dialog.
            </p>
          )}
        </Section>
      </div>
      {!isSupplier && (
        <PriceListsDialog
          open={pricesOpen}
          onOpenChange={setPricesOpen}
          products={products.data ?? []}
          lists={lists.data ?? []}
          onSaved={() => void lists.refetch()}
        />
      )}
    </main>
  );
}

export function Suppliers() {
  return <PartiesView mode="supplier" />;
}
export function Customers() {
  return <PartiesView mode="customer" />;
}
export default Customers;
