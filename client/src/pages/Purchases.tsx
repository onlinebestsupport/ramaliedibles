import * as React from "react";
import { Link, useLocation } from "wouter";
import { FileDown, Plus, Printer, ReceiptText, ShoppingCart, Truck } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/_core/hooks/useAuth";
import { computeAll, LineItemsEditor, linesToPayload, TotalsPanel } from "@/components/erp/LineItemsEditor";
import type { EditorLine } from "@/components/erp/LineItemsEditor";
import { ConfirmButton, EmptyState, Field, LoadingBlock, Money, PageHeader, Section, StatusBadge, TableCard } from "@/components/erp/kit";
import { SearchSelect } from "@/components/erp/pickers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errMsg, fmtDate, downloadCSV } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { can, isInterstate, type EntryUnit } from "@shared/erp";

const inputClass = "h-10 bg-white";

function newEditorLine(): EditorLine {
  return { key: `${Date.now()}-${Math.random()}`, productId: null, enteredQty: "", enteredUnit: "pcs", rate: "", discountPct: "0", gstRate: "5" };
}

function ErrorState({ error }: { error: unknown }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">{errMsg(error)}</div>;
}

function useWriteAccess(module: "purchases") {
  const { user } = useAuth();
  return Boolean(user && can(user.role, module, "write"));
}

export function Purchases() {
  const orders = trpc.purchases.orders.list.useQuery(undefined, { retry: false });
  const bills = trpc.purchases.bills.list.useQuery(undefined, { retry: false });
  const canWrite = useWriteAccess("purchases");
  const [, navigate] = useLocation();
  const loading = orders.isLoading || bills.isLoading;
  if (loading) return <LoadingBlock />;
  if (orders.error) return <ErrorState error={orders.error} />;
  if (bills.error) return <ErrorState error={bills.error} />;
  const orderRows = orders.data ?? [];
  const billRows = bills.data ?? [];
  return (
    <div className="space-y-9">
      <PageHeader
        eyebrow="Buy / make ledger"
        title="Purchases"
        description="Every litre received, landed and accounted for."
        actions={canWrite ? <div className="flex flex-wrap gap-2"><Button onClick={() => navigate("/purchases/new-order")}><ShoppingCart className="size-4" /> New order</Button><Button variant="outline" onClick={() => navigate("/purchases/new-bill")}><ReceiptText className="size-4" /> Record bill</Button></div> : undefined}
      />
      <Section title="Purchase orders" description="Plan supplier receipts and convert an open order into a bill.">
        <TableCard>
          {orderRows.length === 0 ? <EmptyState title="No purchase orders yet" description="Start with a supplier order, then receive it into a godown." action={canWrite ? <Button onClick={() => navigate("/purchases/new-order")}><Plus className="size-4" /> Create order</Button> : undefined} /> : <table><thead><tr><th>Order</th><th>Date</th><th>Supplier</th><th className="numeric">Total</th><th>Status</th></tr></thead><tbody>{orderRows.map(row => <tr key={row.id} className="cursor-pointer" onClick={() => navigate(`/purchases/orders/${row.id}`)}><td><Link className="font-semibold text-olive hover:underline" href={`/purchases/orders/${row.id}`}>{row.poNo}</Link></td><td>{fmtDate(row.poDate)}</td><td>{row.supplierName ?? "—"}</td><td className="numeric"><Money value={Number(row.total)} /></td><td><StatusBadge status={row.status} /></td></tr>)}</tbody></table>}
        </TableCard>
      </Section>
      <Section title="Purchase bills / receipts" description="Posted bills receive stock at landed cost; GST remains input credit, not stock cost." actions={billRows.length > 0 ? <Button variant="ghost" size="sm" onClick={() => downloadCSV("purchase-bills.csv", billRows.map(row => ({ bill: row.purchaseNo, date: row.billDate, supplier: row.supplierName ?? "", godown: row.godownName ?? "", total: row.total, status: row.status })))}><FileDown className="size-4" /> CSV</Button> : undefined}>
        <TableCard>
          {billRows.length === 0 ? <EmptyState title="No purchase bills yet" description="Record a supplier bill to receive stock and preserve FIFO batches." action={canWrite ? <Button onClick={() => navigate("/purchases/new-bill")}><Plus className="size-4" /> Record bill</Button> : undefined} /> : <table><thead><tr><th>Bill</th><th>Date</th><th>Supplier</th><th>Godown</th><th className="numeric">Total</th><th>Status</th></tr></thead><tbody>{billRows.map(row => <tr key={row.id} className="cursor-pointer" onClick={() => navigate(`/purchases/bills/${row.id}`)}><td><Link className="font-semibold text-olive hover:underline" href={`/purchases/bills/${row.id}`}>{row.purchaseNo}</Link><div className="text-xs text-muted-foreground">{row.supplierBillNo || "No supplier ref"}</div></td><td>{fmtDate(row.billDate)}</td><td>{row.supplierName ?? "—"}</td><td>{row.godownName ?? "—"}</td><td className="numeric"><Money value={Number(row.total)} /></td><td><StatusBadge status={row.status} /></td></tr>)}</tbody></table>}
        </TableCard>
      </Section>
    </div>
  );
}

export function PurchaseForm({ kind, id }: { kind: "order" | "bill"; id?: number }) {
  const [, navigate] = useLocation();
  const canWrite = useWriteAccess("purchases");
  const suppliers = trpc.suppliers.list.useQuery(undefined, { retry: false });
  const godowns = trpc.godowns.list.useQuery(undefined, { retry: false });
  const products = trpc.products.list.useQuery({ active: true }, { retry: false });
  const settings = trpc.settings.get.useQuery(undefined, { retry: false });
  const poFromUrl = kind === "bill" ? Number(new URLSearchParams(window.location.search).get("po") || 0) : 0;
  const sourcePo = trpc.purchases.orders.get.useQuery({ id: poFromUrl }, { enabled: poFromUrl > 0, retry: false });
  const createOrder = trpc.purchases.orders.create.useMutation();
  const createBill = trpc.purchases.bills.create.useMutation();
  const utils = trpc.useUtils();
  const [supplierId, setSupplierId] = React.useState<number | null>(null);
  const [godownId, setGodownId] = React.useState<number | null>(null);
  const [date, setDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = React.useState("");
  const [supplierBillNo, setSupplierBillNo] = React.useState("");
  const [landedCharges, setLandedCharges] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditorLine[]>([newEditorLine()]);
  const [saving, setSaving] = React.useState(false);
  const prefilledPo = React.useRef(false);
  React.useEffect(() => {
    if (!sourcePo.data || prefilledPo.current || !products.data) return;
    const po = sourcePo.data;
    setSupplierId(po.supplierId);
    setLines(po.items.map(item => ({ key: `po-${item.id}`, productId: item.productId, enteredQty: String(item.enteredQty), enteredUnit: item.enteredUnit as EntryUnit, rate: String(item.rate), discountPct: String(item.discountPct), gstRate: String(item.gstRate) })));
    prefilledPo.current = true;
  }, [sourcePo.data, products.data]);
  const selectedSupplier = suppliers.data?.find(supplier => supplier.id === supplierId);
  const businessState = settings.data?.stateCode;
  const interstate = isInterstate(businessState, selectedSupplier?.stateCode);
  const formError = suppliers.error || godowns.error || products.error || settings.error || sourcePo.error;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWrite) { toast.error("Your staff role cannot record purchases."); return; }
    if (!supplierId || (kind === "bill" && !godownId) || !date) { toast.error(kind === "bill" ? "Choose supplier, godown and date." : "Choose supplier and date."); return; }
    if (lines.some(line => !line.productId || Number(line.enteredQty) <= 0 || Number(line.rate) < 0)) { toast.error("Complete every product line with a positive quantity and rate."); return; }
    setSaving(true);
    try {
      const payloadLines = linesToPayload(lines).filter(line => line.productId > 0 && line.enteredQty > 0 && Number.isFinite(line.rate));
      if (kind === "order") {
        const created = await createOrder.mutateAsync({ supplierId, poDate: date, expectedDate: expectedDate || undefined, notes: notes || undefined, items: payloadLines });
        await utils.purchases.orders.list.invalidate();
        toast.success(`Order ${created.poNo} recorded.`);
        navigate(`/purchases/orders/${created.id}`);
      } else {
        const created = await createBill.mutateAsync({ supplierId, godownId: godownId!, billDate: date, supplierBillNo: supplierBillNo || undefined, poId: poFromUrl || undefined, landedCharges: Number(landedCharges || 0), notes: notes || undefined, items: payloadLines });
        await Promise.all([utils.purchases.bills.list.invalidate(), utils.purchases.orders.list.invalidate(), utils.inventory.balances.invalidate(), utils.inventory.batches.invalidate(), utils.inventory.ledger.invalidate()]);
        toast.success(`Bill ${created.purchaseNo} posted and stock received.`);
        navigate(`/purchases/bills/${created.id}`);
      }
    } catch (error: unknown) { toast.error(errMsg(error)); } finally { setSaving(false); }
  };
  if (formError) return <ErrorState error={formError} />;
  if (suppliers.isLoading || godowns.isLoading || products.isLoading || settings.isLoading || (poFromUrl > 0 && sourcePo.isLoading)) return <LoadingBlock />;
  const productRows = products.data ?? [];
  const supplierOptions = (suppliers.data ?? []).map(supplier => ({ value: supplier.id, label: supplier.name, sub: supplier.stateCode }));
  const godownOptions = (godowns.data ?? []).map(godown => ({ value: godown.id, label: godown.name, sub: godown.code ?? undefined }));
  return (
    <form className="space-y-7" onSubmit={submit}>
      <PageHeader back="Back to purchases" eyebrow={kind === "order" ? "Supplier planning" : "Stock receipt"} title={kind === "order" ? "New purchase order" : "Record a purchase bill"} description={kind === "order" ? "Agree quantities and rates before the stock arrives." : "Receive stock into a godown using FIFO-ready landed cost."} actions={<Button type="submit" disabled={saving || !canWrite}>{saving ? "Posting…" : kind === "order" ? "Save order" : "Post bill"}</Button>} />
      {poFromUrl > 0 && sourcePo.data && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Converting <strong>{sourcePo.data.poNo}</strong>. Quantities and rates are locked to the open order and it will be marked received after posting.</div>}
      <Card className="ledger-card"><CardHeader><CardTitle className="font-display text-olive">Document details</CardTitle></CardHeader><CardContent className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Field label="Supplier" required><SearchSelect options={supplierOptions} value={supplierId} onChange={value => setSupplierId(value === null ? null : Number(value))} placeholder="Choose supplier" disabled={poFromUrl > 0} /></Field><Field label={kind === "order" ? "Order date" : "Bill date"} required><Input className={inputClass} type="date" value={date} onChange={event => setDate(event.target.value)} /></Field>{kind === "order" ? <Field label="Expected receipt"><Input className={inputClass} type="date" value={expectedDate} onChange={event => setExpectedDate(event.target.value)} /></Field> : <><Field label="Godown" required><SearchSelect options={godownOptions} value={godownId} onChange={value => setGodownId(value === null ? null : Number(value))} placeholder="Choose godown" /></Field><Field label="Supplier bill reference"><Input className={inputClass} value={supplierBillNo} onChange={event => setSupplierBillNo(event.target.value)} placeholder="Optional but prevents duplicates" /></Field></>}<Field label="Notes" className="sm:col-span-2 lg:col-span-4"><Textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Delivery or accounting notes" /></Field>{kind === "bill" && <Field label="Landed charges" hint="Freight and other charges are allocated over taxable lines; input GST is not added to stock cost."><Input className={inputClass} type="number" min="0" step="0.01" value={landedCharges} onChange={event => setLandedCharges(event.target.value)} /></Field>}</CardContent></Card>
      <Section title="Line items" description={kind === "bill" ? "Add batch dates where available. Each received quantity is posted into the selected godown." : "Rates are per product price unit; the editor converts litres and kilograms to base stock units."}><LineItemsEditor lines={lines} onChange={setLines} products={productRows} interstate={interstate} defaultRate={product => Number(product.purchasePrice ?? 0)} showBatch={kind === "bill"} /></Section>
      <TotalsPanel totals={computeAll(lines, productRows, interstate, kind === "bill" ? Number(landedCharges || 0) : 0).totals} interstate={interstate} />
    </form>
  );
}

export function PurchaseView({ kind, id }: { kind: "order" | "bill"; id?: number }) {
  const [, navigate] = useLocation();
  const order = trpc.purchases.orders.get.useQuery({ id: id ?? 0 }, { enabled: kind === "order" && Boolean(id), retry: false });
  const bill = trpc.purchases.bills.get.useQuery({ id: id ?? 0 }, { enabled: kind === "bill" && Boolean(id), retry: false });
  const cancelBill = trpc.purchases.bills.cancel.useMutation();
  const cancelOrder = trpc.purchases.orders.setStatus.useMutation();
  const utils = trpc.useUtils();
  const canWrite = useWriteAccess("purchases");
  const query = kind === "order" ? order : bill;
  if (!id) return <ErrorState error="A document id is required." />;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorState error={query.error} />;
  const data = query.data;
  if (!data) return <EmptyState title="Document not found" />;
  const isOrder = "poNo" in data;
  const cancel = async () => {
    try {
      if (kind === "order") await cancelOrder.mutateAsync({ id, status: "cancelled" });
      else await cancelBill.mutateAsync({ id });
      await Promise.all([utils.purchases.orders.list.invalidate(), utils.purchases.bills.list.invalidate(), utils.purchases.orders.get.invalidate({ id }), utils.purchases.bills.get.invalidate({ id }), utils.inventory.balances.invalidate(), utils.inventory.batches.invalidate(), utils.inventory.ledger.invalidate()]);
      toast.success("Document cancelled.");
    } catch (error: unknown) { toast.error(errMsg(error)); }
  };
  return <div className="print-area space-y-7"><PageHeader back="Back to purchases" eyebrow={isOrder ? "Purchase order" : "Purchase bill"} title={isOrder ? data.poNo : data.purchaseNo} description={isOrder ? `Placed ${fmtDate(data.poDate)} with ${data.supplier?.name ?? "supplier"}.` : `Posted ${fmtDate(data.billDate)} into ${data.godown?.name ?? "godown"}.`} actions={<div className="flex flex-wrap gap-2"><Button className="no-print" variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>{canWrite && data.status !== "cancelled" && <ConfirmButton onConfirm={cancel} title="Cancel this document?" description={!isOrder ? "Stock reversal will be refused if any received batch has been consumed." : "An order can be cancelled only before receipt."}>Cancel</ConfirmButton>}</div>} />
    <div className="grid gap-5 sm:grid-cols-3"><Card className="ledger-card"><CardContent className="p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Supplier</p><p className="mt-2 font-display font-bold text-olive">{data.supplier?.name ?? "—"}</p><p className="text-sm text-muted-foreground">{data.supplier?.stateCode ?? ""}</p></CardContent></Card><Card className="ledger-card"><CardContent className="p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Status</p><div className="mt-3"><StatusBadge status={data.status} /></div></CardContent></Card><Card className="ledger-card"><CardContent className="p-5"><p className="text-xs uppercase tracking-wider text-muted-foreground">Total</p><p className="tabular mt-2 font-display text-2xl font-bold text-olive"><Money value={Number(data.total)} /></p></CardContent></Card></div>
    <TableCard><table><thead><tr><th>#</th><th>Product</th><th>Qty</th><th className="numeric">Rate</th><th className="numeric">Taxable</th><th className="numeric">Total</th></tr></thead><tbody>{data.items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td><strong>{item.productName}</strong><div className="text-xs text-muted-foreground">{item.stockUnit}</div></td><td>{item.enteredQty} {item.enteredUnit}</td><td className="numeric"><Money value={Number(item.rate)} /></td><td className="numeric"><Money value={Number(item.taxable)} /></td><td className="numeric"><Money value={Number(item.lineTotal)} /></td></tr>)}</tbody></table></TableCard>
    <Card className="ledger-card"><CardContent className="grid gap-2 p-5 text-sm sm:ml-auto sm:w-80"><div className="flex justify-between"><span>Taxable</span><Money value={Number(data.taxable)} /></div>{!isOrder && <div className="flex justify-between"><span>Landed charges</span><Money value={Number(data.landedCharges)} /></div>}<div className="flex justify-between border-t border-stone-200 pt-2 font-bold text-olive"><span>Total</span><Money value={Number(data.total)} /></div></CardContent></Card>
  </div>;
}

export default Purchases;
