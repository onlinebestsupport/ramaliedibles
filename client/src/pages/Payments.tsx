import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  MessageCircle,
  Plus,
  ReceiptIndianRupee,
  RotateCcw,
  WalletCards,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  LoadingBlock,
  Money,
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  ConfirmButton,
  StatusBadge,
} from "@/components/erp/kit";
import { SearchSelect } from "@/components/erp/pickers";
import { today } from "@shared/erp";

const modes = ["cash", "bank", "upi", "cheque"] as const;

type PartyType = "customer" | "supplier";
type PayType = "receipt" | "payment";

export default function Payments() {
  const [partyType, setPartyType] = useState<PartyType>("customer");
  const [payType, setPayType] = useState<PayType>("receipt");
  const [partyId, setPartyId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<{
    id: number;
    docNo: string;
    balance: number;
    refType: "invoice" | "purchase";
  } | null>(null);
  const payments = trpc.payments.list.useQuery({});
  const customers = trpc.customers.list.useQuery();
  const suppliers = trpc.suppliers.list.useQuery();
  const outstanding = trpc.payments.outstanding.useQuery({ partyType });
  const openItems = trpc.payments.openItems.useQuery(
    { partyType, partyId: partyId ?? 0 },
    { enabled: Boolean(partyId) }
  );
  const utils = trpc.useUtils();
  const create = trpc.payments.create.useMutation({
    onSuccess: () => {
      setDialogOpen(false);
      setSelectedDocument(null);
      setPartyId(null);
      void utils.payments.invalidate();
      void utils.dashboard.invalidate();
    },
  });
  const remove = trpc.payments.remove.useMutation({
    onSuccess: () => {
      void utils.payments.invalidate();
      void utils.dashboard.invalidate();
    },
  });
  const [form, setForm] = useState({
    payDate: today(),
    amount: "",
    mode: "bank" as (typeof modes)[number],
    reference: "",
    notes: "",
  });
  const partyOptions = useMemo(
    () =>
      (partyType === "customer"
        ? (customers.data ?? [])
        : (suppliers.data ?? [])
      ).map((row: { id: number; name: string; phone?: string | null }) => ({
        value: row.id,
        label: row.name,
        sub: row.phone ?? undefined,
      })),
    [customers.data, partyType, suppliers.data]
  );
  const selectedParty = (
    partyType === "customer" ? customers.data : suppliers.data
  )?.find((row: { id: number }) => row.id === partyId) as
    | { phone?: string | null; name?: string }
    | undefined;
  const error =
    payments.error || customers.error || suppliers.error || outstanding.error;

  function openEntry(type: PayType, nextPartyType: PartyType) {
    setPayType(type);
    setPartyType(nextPartyType);
    setPartyId(null);
    setSelectedDocument(null);
    setForm({
      payDate: today(),
      amount: "",
      mode: type === "receipt" ? "bank" : "bank",
      reference: "",
      notes: "",
    });
    setDialogOpen(true);
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!partyId || Number(form.amount) <= 0) return;
    create.mutate({
      type: payType,
      partyType,
      partyId,
      payDate: form.payDate,
      amount: Number(form.amount),
      mode: form.mode,
      reference: form.reference || undefined,
      notes: form.notes || undefined,
      refType: selectedDocument?.refType,
      refId: selectedDocument?.id,
    });
  }
  function remind(row: {
    phone?: string | null;
    name: string;
    outstanding: number;
  }) {
    const digits = String(row.phone ?? "").replace(/\D/g, "");
    if (!digits) return;
    const text = `Hello ${row.name}, a friendly reminder from Ramali Edibles: ₹${row.outstanding.toLocaleString("en-IN")} is outstanding in your account. Please let us know when we can expect payment. Thank you.`;
    window.open(
      `https://wa.me/${digits}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }
  return (
    <main className="mx-auto max-w-7xl space-y-8 p-4 sm:p-7">
      <PageHeader
        eyebrow="Money"
        title="Payments ledger"
        description="Record receipts and supplier payments without losing the document trail."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => openEntry("payment", "supplier")}
            >
              <WalletCards className="mr-2 size-4" />
              Supplier payment
            </Button>
            <Button
              className="bg-amber-700 hover:bg-amber-800"
              onClick={() => openEntry("receipt", "customer")}
            >
              <ReceiptIndianRupee className="mr-2 size-4" />
              Customer receipt
            </Button>
          </div>
        }
      />
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            Unable to load payment balances: {error.message}
          </CardContent>
        </Card>
      )}
      <Section
        title="Outstanding accounts"
        description="Use an aging balance to follow up, or open a new standalone advance."
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <Button
            variant={partyType === "customer" ? "default" : "outline"}
            onClick={() => {
              setPartyType("customer");
              setPartyId(null);
            }}
          >
            Customers
          </Button>
          <Button
            variant={partyType === "supplier" ? "default" : "outline"}
            onClick={() => {
              setPartyType("supplier");
              setPartyId(null);
            }}
          >
            Suppliers
          </Button>
        </div>
        <TableCard>
          {outstanding.isLoading ? (
            <LoadingBlock />
          ) : (outstanding.data ?? []).length === 0 ? (
            <EmptyState
              title="No outstanding accounts"
              description="Posted documents and opening balances will appear here."
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left">Party</th>
                  <th className="text-right">Outstanding</th>
                  <th className="text-right">Current</th>
                  <th className="text-right">1–30</th>
                  <th className="text-right">31–60</th>
                  <th className="text-right">61–90</th>
                  <th className="text-right">90+</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(outstanding.data ?? []).map(
                  (row: {
                    id: number;
                    name: string;
                    phone?: string | null;
                    outstanding: number;
                    current: number;
                    days1to30: number;
                    days31to60: number;
                    days61to90: number;
                    days90plus: number;
                  }) => (
                    <tr key={row.id}>
                      <td>
                        <button
                          className="text-left font-semibold text-olive hover:underline"
                          onClick={() => {
                            setPartyId(row.id);
                            setPayType(
                              partyType === "customer" ? "receipt" : "payment"
                            );
                            setDialogOpen(true);
                          }}
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="text-right font-semibold">
                        <Money value={row.outstanding} />
                      </td>
                      <td className="text-right">
                        <Money value={row.current} />
                      </td>
                      <td className="text-right">
                        <Money value={row.days1to30} />
                      </td>
                      <td className="text-right">
                        <Money value={row.days31to60} />
                      </td>
                      <td className="text-right">
                        <Money value={row.days61to90} />
                      </td>
                      <td className="text-right">
                        <Money value={row.days90plus} />
                      </td>
                      <td className="text-right">
                        {partyType === "customer" && row.phone ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => remind(row)}
                            title="Open WhatsApp reminder"
                          >
                            <MessageCircle className="mr-1 size-4 text-emerald-700" />
                            Remind
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          )}
        </TableCard>
      </Section>
      <Section
        title="Recent entries"
        description="Allocated entries show the document they reduced; standalone advances remain unallocated."
      >
        <TableCard>
          {payments.isLoading ? (
            <LoadingBlock />
          ) : payments.error ? (
            <div className="p-6 text-sm text-red-700">
              Unable to load payment entries: {payments.error.message}
            </div>
          ) : (payments.data ?? []).length === 0 ? (
            <EmptyState
              title="No payment entries yet"
              description="Record a receipt or supplier payment to start the ledger."
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left">Voucher</th>
                  <th className="text-left">Date</th>
                  <th className="text-left">Party</th>
                  <th className="text-left">Document</th>
                  <th className="text-right">Amount</th>
                  <th />
                  <th />
                </tr>
              </thead>
              <tbody>
                {(payments.data ?? []).map(
                  (row: {
                    id: number;
                    voucherNo: string;
                    payDate: string;
                    type: string;
                    partyName?: string;
                    docNo?: string;
                    refType?: string | null;
                    refId?: number | null;
                    amount: number;
                  }) => (
                    <tr key={row.id}>
                      <td className="font-semibold text-olive">
                        {row.voucherNo}
                      </td>
                      <td>{row.payDate}</td>
                      <td>
                        <span className="capitalize">
                          {row.partyName ?? "—"}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {row.type}
                        </span>
                      </td>
                      <td>
                        {row.docNo ? (
                          <Link
                            className="text-amber-800 hover:underline"
                            href={
                              row.refType === "invoice"
                                ? `/sales/invoices/${row.refId}`
                                : `/purchases/bills/${row.refId}`
                            }
                          >
                            {row.docNo}
                          </Link>
                        ) : (
                          <StatusBadge status="Advance" />
                        )}
                      </td>
                      <td className="text-right font-semibold">
                        <Money value={Number(row.amount)} />
                      </td>
                      <td />
                      <td className="text-right">
                        <ConfirmButton
                          title="Reverse this entry?"
                          description="The allocated amount will be put back on its document. The payment record will be removed."
                          onConfirm={() => remove.mutate({ id: row.id })}
                          disabled={remove.isPending}
                          variant="ghost"
                        >
                          <RotateCcw className="mr-1 size-4" />
                          Reverse
                        </ConfirmButton>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          )}
        </TableCard>
      </Section>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-olive">
              {payType === "receipt"
                ? "Record customer receipt"
                : "Record supplier payment"}
            </DialogTitle>
            <DialogDescription>
              Allocate against an open document, or leave the document blank to
              record an advance.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Party" required>
                <SearchSelect
                  options={partyOptions}
                  value={partyId}
                  onChange={value => {
                    setPartyId(value === null ? null : Number(value));
                    setSelectedDocument(null);
                  }}
                  placeholder={
                    partyType === "customer"
                      ? "Select customer"
                      : "Select supplier"
                  }
                />
              </Field>
              <Field label="Date" required>
                <Input
                  type="date"
                  value={form.payDate}
                  onChange={event =>
                    setForm({ ...form, payDate: event.target.value })
                  }
                />
              </Field>
            </div>
            {partyId && (
              <Field
                label="Allocate to document"
                hint="Only posted, non-cancelled documents for this party are shown."
              >
                <SearchSelect
                  options={(openItems.data ?? []).map(
                    (row: { id: number; docNo: string; balance: number }) => ({
                      value: row.id,
                      label: row.docNo,
                      sub: `Balance ₹${Number(row.balance).toLocaleString("en-IN")}`,
                    })
                  )}
                  value={selectedDocument?.id ?? null}
                  onChange={value => {
                    const row = (openItems.data ?? []).find(
                      (item: { id: number }) => item.id === Number(value)
                    );
                    setSelectedDocument(
                      row
                        ? {
                            id: row.id,
                            docNo: row.docNo,
                            balance: Number(row.balance),
                            refType: row.refType,
                          }
                        : null
                    );
                    if (row)
                      setForm({ ...form, amount: String(Number(row.balance)) });
                  }}
                  placeholder={
                    openItems.isLoading
                      ? "Loading open documents…"
                      : "Standalone advance (no document)"
                  }
                  allowClear
                />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Amount"
                required
                hint={
                  selectedDocument
                    ? `Cannot exceed ${selectedDocument.docNo} balance.`
                    : "An advance is kept unallocated until applied later."
                }
              >
                <Input
                  required
                  min="0.01"
                  step="0.01"
                  type="number"
                  value={form.amount}
                  max={selectedDocument?.balance}
                  onChange={event =>
                    setForm({ ...form, amount: event.target.value })
                  }
                />
              </Field>
              <Field label="Mode" required>
                <select
                  className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                  value={form.mode}
                  onChange={event =>
                    setForm({
                      ...form,
                      mode: event.target.value as (typeof modes)[number],
                    })
                  }
                >
                  {modes.map(mode => (
                    <option key={mode} value={mode}>
                      {mode.toUpperCase()}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Reference">
              <Input
                value={form.reference}
                maxLength={80}
                placeholder="UTR, cheque no. or bank reference"
                onChange={event =>
                  setForm({ ...form, reference: event.target.value })
                }
              />
            </Field>
            <Field label="Notes">
              <Textarea
                value={form.notes}
                maxLength={300}
                onChange={event =>
                  setForm({ ...form, notes: event.target.value })
                }
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-amber-700 hover:bg-amber-800"
                disabled={!partyId || create.isPending}
              >
                {create.isPending ? "Saving…" : "Save entry"}
              </Button>
            </DialogFooter>
            {create.error && (
              <p className="text-sm text-red-700">{create.error.message}</p>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
