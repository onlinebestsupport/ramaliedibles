import * as React from "react";
import { Database, Save, ShieldAlert, Sprout } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  PageHeader,
  Section,
  Field,
  StatCard,
  LoadingBlock,
  EmptyState,
} from "@/components/erp/kit";
import { StateSelect } from "@/components/erp/pickers";
import { trpc } from "@/lib/trpc";
import { errMsg } from "@/lib/format";
import { useCan } from "@/hooks/useMasters";

const fields = [
  "name",
  "tagline",
  "gstin",
  "pan",
  "fssai",
  "address",
  "city",
  "stateCode",
  "pincode",
  "phone",
  "email",
  "bankName",
  "bankAccount",
  "bankIfsc",
  "upiId",
  "invoiceTerms",
  "quotationTerms",
  "largeInvoiceThreshold",
  "fyStartMonth",
] as const;
type CompanyForm = Record<(typeof fields)[number], string>;
function asForm(row: any): CompanyForm {
  return {
    name: row.name ?? "",
    tagline: row.tagline ?? "",
    gstin: row.gstin ?? "",
    pan: row.pan ?? "",
    fssai: row.fssai ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    stateCode: row.stateCode ?? "33",
    pincode: row.pincode ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    bankName: row.bankName ?? "",
    bankAccount: row.bankAccount ?? "",
    bankIfsc: row.bankIfsc ?? "",
    upiId: row.upiId ?? "",
    invoiceTerms: row.invoiceTerms ?? "",
    quotationTerms: row.quotationTerms ?? "",
    largeInvoiceThreshold: String(row.largeInvoiceThreshold ?? 100000),
    fyStartMonth: String(row.fyStartMonth ?? 4),
  };
}

export default function Settings() {
  const can = useCan();
  const query = trpc.settings.get.useQuery();
  const status = trpc.settings.seedStatus.useQuery();
  const [form, setForm] = React.useState<CompanyForm | null>(null);
  const [deleteText, setDeleteText] = React.useState("");
  const utils = trpc.useUtils();
  React.useEffect(() => {
    if (query.data && !form) setForm(asForm(query.data));
  }, [query.data, form]);
  const save = trpc.settings.update.useMutation({
    onSuccess: data => {
      setForm(asForm(data));
      toast.success("Company settings saved");
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const seed = trpc.settings.seedDemo.useMutation({
    onSuccess: data => {
      toast.success(data.reason);
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const clear = trpc.settings.clearData.useMutation({
    onSuccess: () => {
      setDeleteText("");
      toast.success("Business data cleared");
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  if (query.isLoading || (!form && !query.isError))
    return (
      <main className="mx-auto max-w-7xl p-4 sm:p-7">
        <PageHeader
          title="Settings"
          description="Company identity and safe data controls."
        />
        <LoadingBlock />
      </main>
    );
  if (query.isError)
    return (
      <main className="mx-auto max-w-7xl p-4 sm:p-7">
        <EmptyState
          title="Settings could not be loaded"
          description={errMsg(query.error)}
          action={
            <Button onClick={() => void query.refetch()}>Try again</Button>
          }
        />
      </main>
    );
  if (!form) return <LoadingBlock />;
  const set = (key: keyof CompanyForm, value: string) =>
    setForm(current => (current ? { ...current, [key]: value } : current));
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || !form.name.trim() || !form.stateCode)
      return toast.error("Company name and state are required.");
    if (
      !Number.isFinite(Number(form.largeInvoiceThreshold)) ||
      Number(form.largeInvoiceThreshold) < 0
    )
      return toast.error("Threshold must be a non-negative number.");
    const payload = {
      ...form,
      name: form.name.trim(),
      tagline: form.tagline || null,
      gstin: form.gstin || null,
      pan: form.pan || null,
      fssai: form.fssai || null,
      address: form.address || null,
      city: form.city || null,
      pincode: form.pincode || null,
      phone: form.phone || null,
      email: form.email || null,
      bankName: form.bankName || null,
      bankAccount: form.bankAccount || null,
      bankIfsc: form.bankIfsc || null,
      upiId: form.upiId || null,
      invoiceTerms: form.invoiceTerms || null,
      quotationTerms: form.quotationTerms || null,
      largeInvoiceThreshold: Number(form.largeInvoiceThreshold),
      fyStartMonth: Number(form.fyStartMonth),
    };
    save.mutate(payload);
  };
  const loaded = status.data?.demoLoaded;
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Settings"
        eyebrow="Company ledger"
        description="These details print on invoices and drive tax, alert and financial defaults."
      />
      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Demo status"
          value={loaded ? "Loaded" : "Not loaded"}
          sub={
            status.data?.hasTransactions
              ? "Business transactions present"
              : "No transaction guard triggered"
          }
          icon={<Database className="size-5" />}
        />
        <StatCard
          label="Large invoice alert"
          value={`₹${Number(form.largeInvoiceThreshold || 0).toLocaleString("en-IN")}`}
          sub="Owner notification threshold"
          icon={<ShieldAlert className="size-5" />}
        />
        <StatCard
          label="Financial year"
          value={`Month ${form.fyStartMonth}`}
          sub="April is the standard default"
          icon={<Sprout className="size-5" />}
        />
      </div>
      <form onSubmit={submit} className="space-y-6"><fieldset disabled={!can("settings","write")} className="space-y-6">
        <Section
          title="Company identity"
          description="Used across sales documents and print views."
        >
          <div className="grid gap-4 rounded-xl border border-stone-200/80 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Company name" required>
              <Input
                value={form.name}
                onChange={e => set("name", e.target.value)}
                required
              />
            </Field>
            <Field label="Tagline">
              <Input
                value={form.tagline}
                onChange={e => set("tagline", e.target.value)}
              />
            </Field>
            <Field label="Phone">
              <Input
                value={form.phone}
                onChange={e => set("phone", e.target.value)}
              />
            </Field>
            <Field label="GSTIN">
              <Input
                value={form.gstin}
                onChange={e => set("gstin", e.target.value)}
              />
            </Field>
            <Field label="PAN">
              <Input
                value={form.pan}
                onChange={e => set("pan", e.target.value)}
              />
            </Field>
            <Field label="FSSAI">
              <Input
                value={form.fssai}
                onChange={e => set("fssai", e.target.value)}
              />
            </Field>
            <Field label="State" required>
              <StateSelect
                value={form.stateCode}
                onChange={value => set("stateCode", value ?? "")}
              />
            </Field>
            <Field label="City">
              <Input
                value={form.city}
                onChange={e => set("city", e.target.value)}
              />
            </Field>
            <Field label="Pincode">
              <Input
                value={form.pincode}
                onChange={e => set("pincode", e.target.value)}
              />
            </Field>
            <Field label="Address" className="sm:col-span-2 lg:col-span-3">
              <Textarea
                value={form.address}
                onChange={e => set("address", e.target.value)}
                rows={3}
              />
            </Field>
          </div>
        </Section>
        <Section
          title="Bank and invoice defaults"
          description="Available to invoice and quotation printouts."
        >
          <div className="grid gap-4 rounded-xl border border-stone-200/80 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Bank name">
              <Input
                value={form.bankName}
                onChange={e => set("bankName", e.target.value)}
              />
            </Field>
            <Field label="Account number">
              <Input
                value={form.bankAccount}
                onChange={e => set("bankAccount", e.target.value)}
              />
            </Field>
            <Field label="IFSC">
              <Input
                value={form.bankIfsc}
                onChange={e => set("bankIfsc", e.target.value)}
              />
            </Field>
            <Field label="UPI ID">
              <Input
                value={form.upiId}
                onChange={e => set("upiId", e.target.value)}
              />
            </Field>
            <Field
              label="Large invoice threshold"
              hint="Notify owner when invoice total reaches this amount"
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.largeInvoiceThreshold}
                onChange={e => set("largeInvoiceThreshold", e.target.value)}
              />
            </Field>
            <Field label="Financial year start month">
              <select
                className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                value={form.fyStartMonth}
                onChange={e => set("fyStartMonth", e.target.value)}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2024, i, 1).toLocaleString("en-IN", {
                      month: "long",
                    })}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Invoice terms" className="sm:col-span-2">
              <Textarea
                value={form.invoiceTerms}
                onChange={e => set("invoiceTerms", e.target.value)}
                rows={4}
              />
            </Field>
            <Field label="Quotation terms" className="sm:col-span-2">
              <Textarea
                value={form.quotationTerms}
                onChange={e => set("quotationTerms", e.target.value)}
                rows={4}
              />
            </Field>
          </div>
        </Section>
        <div>
          <Button type="submit" disabled={save.isPending}>
            <Save className="mr-2 size-4" />
            {save.isPending ? "Saving…" : "Save company settings"}
          </Button>
        </div>
      </fieldset></form>
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Section
          title="Safe demo loader"
          description="It refuses to run when products or transactions already exist. Existing demo data is never overwritten."
        >
          <div className="rounded-xl border border-stone-200/80 bg-white p-5">
            <p className="text-sm leading-6 text-muted-foreground">
              {loaded
                ? "Demo data is marked loaded. No reseeding is needed."
                : status.data?.hasProducts || status.data?.hasTransactions
                  ? "Business data already exists, so demo loading is blocked."
                  : "No business data was found. You may create starter masters without stock transactions."}
            </p>
            <Button
              className="mt-4"
              variant="outline"
              disabled={Boolean(
                loaded ||
                  !can("settings","write") ||
                  status.data?.hasProducts ||
                  status.data?.hasTransactions ||
                  seed.isPending
              )}
              onClick={() => seed.mutate()}
            >
              <Sprout className="mr-2 size-4" />
              {seed.isPending ? "Checking…" : "Load safe starter masters"}
            </Button>
          </div>
        </Section>
        <Section
          title="Clear business data"
          description="This is irreversible and preserves user accounts and company settings."
        >
          <div className="rounded-xl border border-red-200 bg-red-50/60 p-5">
            <p className="text-sm leading-6 text-red-900">
              Type <strong>DELETE</strong> exactly to enable clearing. This
              screen never calls the mutation automatically.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Input
                aria-label="Type DELETE"
                value={deleteText}
                onChange={e => setDeleteText(e.target.value)}
                placeholder="DELETE"
                className="max-w-48 bg-white"
              />
              <Button
                type="button"
                variant="destructive"
                disabled={deleteText !== "DELETE" || clear.isPending || !can("settings","write")}
                onClick={() => clear.mutate({ confirm: "DELETE" })}
              >
                {clear.isPending ? "Clearing…" : "Clear business data"}
              </Button>
            </div>
          </div>
        </Section>
      </div>
    </main>
  );
}
