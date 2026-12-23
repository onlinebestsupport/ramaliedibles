import * as React from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  FilePlus2,
  Printer,
  ReceiptText,
  Save,
  Search,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  LoadingBlock,
  Money,
  StatusBadge,
  PaymentBadge,
  Field,
  ConfirmButton,
} from "@/components/erp/kit";
import {
  LineItemsEditor,
  TotalsPanel,
  computeAll,
  linesToPayload,
  newLine,
  type EditorLine,
} from "@/components/erp/LineItemsEditor";
import { amountInWords, can, isInterstate, today } from "@shared/erp";
import { errMsg } from "@/lib/format";
import { StateSelect } from "@/components/erp/pickers";

// The path is intentionally kept in one helper so this page also works when mounted by a parent router.
const plural = (type: SalesType) =>
  type === "quotation"
    ? "quotations"
    : type === "order"
      ? "orders"
      : "invoices";
type SalesType = "quotation" | "order" | "invoice";
const label = (type: SalesType) => type[0].toUpperCase() + type.slice(1);
const blankLine = (): EditorLine => ({ ...newLine(), description: "" });

function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      Could not load this ledger. {errMsg(error)}
    </div>
  );
}

export function SalesList({ type }: { type: SalesType }) {
  const [, navigate] = useLocation();
  const query = trpc.sales.list.useQuery({ docType: type });
  const rows = query.data ?? [];
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Golden Press Ledger"
        title={`${label(type)}s`}
        description={`Every ${type} in one accountable register.`}
        actions={
          <Button onClick={() => navigate(`/sales/${plural(type)}/new`)}>
            <FilePlus2 className="mr-2 size-4" />
            New {label(type)}
          </Button>
        }
      />
      {query.isLoading ? (
        <LoadingBlock />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : (
        <TableCard>
          {rows.length === 0 ? (
            <EmptyState
              title={`No ${type}s yet`}
              description="Use the button above to record the first document."
              action={
                <Button onClick={() => navigate(`/sales/${plural(type)}/new`)}>
                  Create {label(type)}
                </Button>
              }
            />
          ) : (
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="p-4">No.</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4 text-right">Taxable</th>
                  <th className="p-4 text-right">Total</th>
                  <th className="p-4">Status</th>
                  <th className="p-4" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row: any) => (
                  <tr
                    key={row.id}
                    className="border-b border-stone-100 last:border-0"
                  >
                    <td className="p-4 font-semibold text-olive">
                      <Link
                        href={`/sales/${plural(type)}/${row.id}`}
                        className="hover:underline"
                      >
                        {row.docNo}
                      </Link>
                    </td>
                    <td className="p-4">{row.docDate}</td>
                    <td className="p-4">{row.customerName ?? "—"}</td>
                    <td className="p-4 text-right">
                      <Money value={Number(row.taxable)} />
                    </td>
                    <td className="p-4 text-right font-semibold">
                      <Money value={Number(row.total)} />
                    </td>
                    <td className="p-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/sales/${plural(type)}/${row.id}`}
                        className="text-sm font-semibold text-amber-700 hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
      )}
    </main>
  );
}

export function SalesForm({ type }: { type: SalesType }) {
  const [, navigate] = useLocation();
  const [, search] = window.location.href.split("?");
  const fromId =
    Number(new URLSearchParams(search ?? "").get("from") || 0) || undefined;
  const customersQuery = trpc.customers.list.useQuery();
  const productsQuery = trpc.products.list.useQuery({ active: true });
  const godownsQuery = trpc.godowns.list.useQuery();
  const priceListsQuery = trpc.priceLists.list.useQuery();
  const settingsQuery = trpc.settings.get.useQuery();
  const stockQuery = trpc.inventory.balances.useQuery({});
  const sourceQuery = trpc.sales.get.useQuery(
    { id: fromId! },
    { enabled: Boolean(fromId) }
  );
  const create = trpc.sales.create.useMutation({
    onSuccess: result => {
      toast.success(`${label(type)} saved`);
      navigate(`/sales/${plural(type)}/${result.id}`);
    },
    onError: error => toast.error(errMsg(error)),
  });
  const customers = customersQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const godowns = godownsQuery.data ?? [];
  const priceLists = priceListsQuery.data ?? [];
  const source = sourceQuery.data as any;
  const [customerId, setCustomerId] = React.useState<number | undefined>();
  const [godownId, setGodownId] = React.useState<number | undefined>();
  const [docDate, setDocDate] = React.useState(today());
  const [dueDate, setDueDate] = React.useState("");
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = React.useState("");
  const [otherCharges, setOtherCharges] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [terms, setTerms] = React.useState("");
  const [overrideCredit, setOverrideCredit] = React.useState(false);
  const [lines, setLines] = React.useState<EditorLine[]>([blankLine()]);
  const user = useAuth().user;
  const selectedCustomer = customers.find(
    (customer: any) => customer.id === customerId
  ) as any;
  const interstate = isInterstate(
    settingsQuery.data?.stateCode,
    placeOfSupplyCode || selectedCustomer?.stateCode
  );
  const priceList = priceLists.find(
    (row: any) => row.id === selectedCustomer?.priceListId
  ) as any;
  const stockByProduct = React.useMemo<Map<number, number>>(
    () =>
      (stockQuery.data ?? [])
        .filter((row: any) => !godownId || row.godownId === godownId)
        .reduce((map, row) => {
          map.set(
            Number(row.productId),
            (map.get(Number(row.productId)) ?? 0) + Number(row.qty)
          );
          return map;
        }, new Map<number, number>()),
    [stockQuery.data, godownId]
  );

  React.useEffect(() => {
    if (source && !customerId) {
      setCustomerId(source.customerId);
      setGodownId(source.godownId ?? undefined);
      setPlaceOfSupplyCode(source.placeOfSupplyCode);
      setNotes(source.notes ?? "");
      setTerms(source.terms ?? "");
      setLines(
        (source.items ?? []).map((item: any) => ({
          key: crypto.randomUUID(),
          productId: item.productId,
          enteredQty: String(item.enteredQty),
          enteredUnit: item.enteredUnit,
          rate: String(item.rate),
          discountPct: String(item.discountPct ?? 0),
          gstRate: String(item.gstRate ?? ""),
          description: item.description ?? "",
        }))
      );
    }
  }, [source, customerId]);
  React.useEffect(() => {
    if (selectedCustomer?.stateCode && !placeOfSupplyCode)
      setPlaceOfSupplyCode(selectedCustomer.stateCode);
  }, [selectedCustomer, placeOfSupplyCode]);
  React.useEffect(() => {
    if (!godownId && godowns[0]?.id) setGodownId(godowns[0].id);
  }, [godowns, godownId]);

  const allLoading =
    customersQuery.isLoading ||
    productsQuery.isLoading ||
    godownsQuery.isLoading ||
    priceListsQuery.isLoading ||
    settingsQuery.isLoading ||
    (Boolean(fromId) && sourceQuery.isLoading);
  if (
    [
      customersQuery,
      productsQuery,
      godownsQuery,
      priceListsQuery,
      settingsQuery,
      sourceQuery,
    ].some(query => query.error)
  )
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <ErrorState
          error={
            customersQuery.error ??
            productsQuery.error ??
            godownsQuery.error ??
            priceListsQuery.error ??
            settingsQuery.error ??
            sourceQuery.error
          }
        />
      </main>
    );
  if (!user || !can(user.role, "sales", "write"))
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <ErrorState
          error={{ message: "Your staff role cannot create sales documents." }}
        />
      </main>
    );
  const totals = computeAll(
    lines,
    products as any,
    interstate,
    Number(otherCharges) || 0
  ).totals;
  const canOverride = user?.role === "admin" || user?.role === "accounts";
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!customerId) return toast.error("Choose a customer");
    if (!placeOfSupplyCode) return toast.error("Choose a place of supply");
    if (type === "invoice" && !godownId)
      return toast.error("Choose a godown for stock issue");
    if (
      lines.some(
        line =>
          !line.productId ||
          Number(line.enteredQty) <= 0 ||
          Number(line.rate) < 0
      )
    )
      return toast.error("Complete every item quantity and rate");
    try {
      await create.mutateAsync({
        docType: type,
        docDate,
        dueDate: dueDate || undefined,
        customerId,
        godownId,
        placeOfSupplyCode,
        otherCharges: Number(otherCharges) || 0,
        notes: notes || undefined,
        terms: terms || undefined,
        sourceDocId: fromId,
        overrideCredit,
        items: linesToPayload(lines) as any,
      });
    } catch {
      /* mutation error is shown by onError */
    }
  };
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        back="Sales"
        eyebrow={fromId ? "Source conversion" : "New ledger entry"}
        title={`Record ${label(type)}`}
        description={
          fromId
            ? `Converting ${source?.docNo ?? "source document"}; the server validates one-time conversion and customer matching.`
            : "Prices default from the selected customer price list; the server validates all totals."
        }
        actions={
          <Link href={`/sales/${plural(type)}`}>
            <Button variant="outline">
              <ArrowLeft className="mr-2 size-4" />
              Back
            </Button>
          </Link>
        }
      />
      {allLoading ? (
        <LoadingBlock />
      ) : (
        <form onSubmit={submit} className="space-y-6">
          <Section title="Document details">
            <div className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Customer" required>
                <Select
                  value={customerId ? String(customerId) : ""}
                  onValueChange={value => {
                    const next = customers.find(
                      (row: any) => row.id === Number(value)
                    );
                    setCustomerId(Number(value));
                    setPlaceOfSupplyCode(next?.stateCode ?? "");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select customer" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers
                      .filter((row: any) => row.active !== false)
                      .map((row: any) => (
                        <SelectItem key={row.id} value={String(row.id)}>
                          {row.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Document date" required>
                <Input
                  type="date"
                  value={docDate}
                  onChange={event => setDocDate(event.target.value)}
                />
              </Field>
              <Field
                label="Due date"
                hint={
                  type === "invoice"
                    ? `Blank uses customer terms: ${selectedCustomer?.creditDays ?? 30} days.`
                    : undefined
                }
              >
                <Input
                  type="date"
                  min={docDate}
                  value={dueDate}
                  onChange={event => setDueDate(event.target.value)}
                />
              </Field>
              <Field label="Place of supply" required>
                <StateSelect
                  value={placeOfSupplyCode || null}
                  onChange={value => setPlaceOfSupplyCode(value ?? "")}
                />
              </Field>
              {type === "invoice" && (
                <Field label="Issue from godown" required>
                  <Select
                    value={godownId ? String(godownId) : ""}
                    onValueChange={value => setGodownId(Number(value))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select godown" />
                    </SelectTrigger>
                    <SelectContent>
                      {godowns
                        .filter((row: any) => row.active !== false)
                        .map((row: any) => (
                          <SelectItem key={row.id} value={String(row.id)}>
                            {row.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field label="Other charges">
                <Input
                  inputMode="decimal"
                  value={otherCharges}
                  onChange={event => setOtherCharges(event.target.value)}
                />
              </Field>
            </div>
          </Section>
          <Section
            title="Items"
            description="Quantity is converted to base stock units; availability is shown beside each product."
          >
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <LineItemsEditor
                lines={lines}
                onChange={setLines}
                products={products as any}
                interstate={interstate}
                stockByProduct={stockByProduct}
                defaultRate={(product: any) =>
                  Number(
                    priceList?.items?.find(
                      (item: any) => item.productId === product.id
                    )?.rate ??
                      product.salePrice ??
                      0
                  )
                }
              />
              <TotalsPanel totals={totals as any} interstate={interstate} />
            </div>
          </Section>
          <Section title="Notes and terms">
            <div className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 md:grid-cols-2">
              <Field label="Notes">
                <Textarea
                  value={notes}
                  onChange={event => setNotes(event.target.value)}
                  rows={3}
                />
              </Field>
              <Field label="Terms" hint="Blank terms use company defaults.">
                <Textarea
                  value={terms}
                  onChange={event => setTerms(event.target.value)}
                  rows={3}
                />
              </Field>
            </div>
          </Section>
          {canOverride && type === "invoice" && (
            <label className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <Checkbox
                checked={overrideCredit}
                onCheckedChange={checked => setOverrideCredit(checked === true)}
              />
              <span>
                <strong>Authorize credit override</strong>
                <br />
                <span className="text-xs">
                  Use only when the account owner has approved the limit
                  exception.
                </span>
              </span>
              <ShieldAlert className="ml-auto size-5" />
            </label>
          )}
          <div className="flex justify-end gap-3">
            <Link href={`/sales/${plural(type)}`}>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <Button type="submit" disabled={create.isPending}>
              <Save className="mr-2 size-4" />
              {create.isPending ? "Saving…" : `Save ${label(type)}`}
            </Button>
          </div>
        </form>
      )}
    </main>
  );
}

export function SalesView({ id, type }: { id: number; type: SalesType }) {
  const query = trpc.sales.get.useQuery({ id });
  const utils = trpc.useUtils();
  const user = useAuth().user;
  const writable = Boolean(user && can(user.role, "sales", "write"));
  const setStatus = trpc.sales.setStatus.useMutation({
    onSuccess: () => {
      toast.success("Document status updated");
      void utils.sales.get.invalidate({ id });
      void utils.sales.list.invalidate();
    },
    onError: error => toast.error(errMsg(error)),
  });
  const cancel = trpc.sales.cancelInvoice.useMutation({
    onSuccess: () => {
      toast.success("Invoice cancelled and stock reversed");
      void utils.sales.get.invalidate({ id });
    },
    onError: error => toast.error(errMsg(error)),
  });
  if (query.isLoading)
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <LoadingBlock />
      </main>
    );
  if (query.error)
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <ErrorState error={query.error} />
      </main>
    );
  const doc = query.data as any;
  if (!doc) return null;
  const isInvoice = doc.docType === "invoice";
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        back="Sales"
        eyebrow={label(type)}
        title={doc.docNo}
        description={`${doc.docDate} · ${doc.customer?.name ?? "Customer"}`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" />
              Print
            </Button>
            {writable &&
              doc.docType === "quotation" &&
              ["draft", "sent", "accepted"].includes(doc.status) && (
                <>
                  {doc.status === "draft" && (
                    <Button
                      variant="outline"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id, status: "sent" })}
                    >
                      Mark sent
                    </Button>
                  )}
                  {doc.status === "sent" && (
                    <Button
                      variant="outline"
                      disabled={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({ id, status: "accepted" })
                      }
                    >
                      Mark accepted
                    </Button>
                  )}
                  {["draft", "sent"].includes(doc.status) && (
                    <ConfirmButton
                      title="Reject this quotation?"
                      description="Rejected quotations cannot be converted."
                      disabled={setStatus.isPending}
                      onConfirm={async () => {
                        await setStatus.mutateAsync({ id, status: "rejected" });
                      }}
                    >
                      Reject
                    </ConfirmButton>
                  )}
                  <Link href={`/sales/orders/new?from=${id}`}>
                    <Button variant="outline">Convert to order</Button>
                  </Link>
                  <Link href={`/sales/invoices/new?from=${id}`}>
                    <Button>Convert to invoice</Button>
                  </Link>
                </>
              )}
            {writable &&
              doc.docType === "order" &&
              ["draft", "confirmed"].includes(doc.status) && (
                <>
                  <Link href={`/sales/invoices/new?from=${id}`}>
                    <Button>Convert to invoice</Button>
                  </Link>
                  <ConfirmButton
                    title="Cancel this order?"
                    description="Cancelled orders cannot be converted into invoices."
                    disabled={setStatus.isPending}
                    onConfirm={async () => {
                      await setStatus.mutateAsync({ id, status: "cancelled" });
                    }}
                  >
                    Cancel order
                  </ConfirmButton>
                </>
              )}
            {writable && isInvoice && doc.status === "issued" && (
              <ConfirmButton
                onConfirm={async () => {
                  await cancel.mutateAsync({ id });
                }}
                disabled={cancel.isPending}
                title="Cancel this invoice?"
                description="Stock will be reversed once. Linked payments and active or delivered dispatches block cancellation."
              >
                Cancel invoice
              </ConfirmButton>
            )}
          </>
        }
      />
      <article className="invoice-paper rounded-xl border border-stone-200 bg-white p-5 shadow-sm sm:p-9">
        <div className="flex flex-col justify-between gap-6 border-b border-stone-300 pb-6 sm:flex-row">
          <div>
            <h2 className="font-display text-2xl font-bold text-olive">
              {doc.company?.name ?? "Ramali Edibles"}
            </h2>
            <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
              {doc.company?.address}
              {doc.company?.city ? `, ${doc.company.city}` : ""}
            </p>
            <p className="text-sm">
              GSTIN: {doc.company?.gstin ?? "—"} · State:{" "}
              {doc.company?.stateCode ?? "—"}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
              {isInvoice ? "Tax invoice" : label(type)}
            </p>
            <p className="mt-2 text-xl font-bold text-olive">{doc.docNo}</p>
            <p className="text-sm">Date: {doc.docDate}</p>
            {doc.dueDate && <p className="text-sm">Due: {doc.dueDate}</p>}
          </div>
        </div>
        <div className="grid gap-4 border-b border-stone-200 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Bill to
            </p>
            <p className="mt-1 font-semibold text-olive">
              {doc.customer?.name}
            </p>
            <p className="whitespace-pre-line text-sm">
              {doc.customer?.address}
              {doc.customer?.city ? `, ${doc.customer.city}` : ""}
            </p>
            <p className="text-sm">
              GSTIN: {doc.customer?.gstin ?? "Unregistered"} · State:{" "}
              {doc.customer?.stateCode}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tax treatment
            </p>
            <p className="mt-1 text-sm">
              Place of supply: {doc.placeOfSupplyCode} ·{" "}
              {doc.isInterstate ? "IGST" : "CGST + SGST"}
            </p>
            <StatusBadge status={doc.status} />
          </div>
        </div>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b-2 border-olive text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="p-2"># / Item</th>
                <th className="p-2">HSN</th>
                <th className="p-2 text-right">Qty</th>
                <th className="p-2 text-right">Rate</th>
                <th className="p-2 text-right">Taxable</th>
                <th className="p-2 text-right">GST split</th>
                <th className="p-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((item: any, index: number) => (
                <tr key={item.id} className="border-b border-stone-100">
                  <td className="p-2">
                    <span className="mr-2 text-muted-foreground">
                      {index + 1}.
                    </span>
                    <strong>{item.productName}</strong>
                    {item.description && (
                      <span className="block text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                  </td>
                  <td className="p-2">{item.hsnCode ?? "—"}</td>
                  <td className="p-2 text-right">
                    {item.enteredQty} {item.enteredUnit}
                  </td>
                  <td className="p-2 text-right">
                    <Money value={Number(item.rate)} />
                  </td>
                  <td className="p-2 text-right">
                    <Money value={Number(item.taxable)} />
                  </td>
                  <td className="p-2 text-right text-xs">
                    {doc.isInterstate
                      ? `IGST ${Number(item.igst).toFixed(2)}`
                      : `C ${Number(item.cgst).toFixed(2)} / S ${Number(item.sgst).toFixed(2)}`}
                  </td>
                  <td className="p-2 text-right font-semibold">
                    <Money value={Number(item.lineTotal)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:justify-between">
          <div className="max-w-md text-sm text-muted-foreground">
            <p className="font-semibold text-olive">Amount in words</p>
            <p>{amountInWords(Number(doc.total))}</p>
            {doc.terms && (
              <>
                <p className="mt-4 font-semibold text-olive">Terms</p>
                <p className="whitespace-pre-line">{doc.terms}</p>
              </>
            )}
            {doc.company?.bankName && (
              <>
                <p className="mt-4 font-semibold text-olive">Bank details</p>
                <p>
                  {doc.company.bankName} · A/c {doc.company.bankAccount ?? "—"}{" "}
                  · IFSC {doc.company.bankIfsc ?? "—"}
                </p>
              </>
            )}
          </div>
          <div className="w-full max-w-sm space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Gross</span>
              <Money value={Number(doc.gross)} />
            </div>
            <div className="flex justify-between">
              <span>Discount</span>
              <Money value={Number(doc.discount)} />
            </div>
            <div className="flex justify-between">
              <span>Taxable</span>
              <Money value={Number(doc.taxable)} />
            </div>
            <div className="flex justify-between">
              <span>{doc.isInterstate ? "IGST" : "CGST + SGST"}</span>
              <Money
                value={
                  Number(doc.igst || 0) +
                  Number(doc.cgst || 0) +
                  Number(doc.sgst || 0)
                }
              />
            </div>
            <div className="flex justify-between">
              <span>Other charges</span>
              <Money value={Number(doc.otherCharges)} />
            </div>
            <div className="flex justify-between">
              <span>Round off</span>
              <Money value={Number(doc.roundOff)} />
            </div>
            <div className="flex justify-between border-t-2 border-olive pt-2 text-lg font-bold text-olive">
              <span>Grand total</span>
              <Money value={Number(doc.total)} />
            </div>
            {isInvoice && (
              <PaymentBadge
                paid={Number(doc.paidAmount)}
                total={Number(doc.total)}
              />
            )}
          </div>
        </div>
      </article>
    </main>
  );
}

export default function Sales() {
  return <SalesList type="invoice" />;
}
