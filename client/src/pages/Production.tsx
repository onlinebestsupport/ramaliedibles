import * as React from "react";
import { Link, useLocation } from "wouter";
import { Factory, Plus, Printer, Save, X } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/_core/hooks/useAuth";
import { ConfirmButton, EmptyState, Field, LoadingBlock, Money, PageHeader, Section, StatusBadge, TableCard } from "@/components/erp/kit";
import { SearchSelect } from "@/components/erp/pickers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errMsg, fmtDate } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { can, priceFactor, priceUnitLabel, type StockUnit } from "@shared/erp";

const inputClass = "h-10 bg-white";

type RecipeDraftLine = { key: string; productId: number | null; qtyPerUnit: string };
function blankRecipeLine(): RecipeDraftLine { return { key: `${Date.now()}-${Math.random()}`, productId: null, qtyPerUnit: "" }; }

function ErrorState({ error }: { error: unknown }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">{errMsg(error)}</div>;
}

function useProductionWriteAccess() {
  const { user } = useAuth();
  return Boolean(user && can(user.role, "production", "write"));
}

export function Production() {
  const recipes = trpc.production.recipes.list.useQuery(undefined, { retry: false });
  const batches = trpc.production.batches.list.useQuery(undefined, { retry: false });
  const canWrite = useProductionWriteAccess();
  const [, navigate] = useLocation();
  const [showRecipeEditor, setShowRecipeEditor] = React.useState(false);
  if (recipes.isLoading || batches.isLoading) return <LoadingBlock />;
  if (recipes.error) return <ErrorState error={recipes.error} />;
  if (batches.error) return <ErrorState error={batches.error} />;
  const recipeRows = recipes.data ?? [];
  const batchRows = batches.data ?? [];
  return <div className="space-y-9">
    <PageHeader eyebrow="Press / pack ledger" title="Production" description="Recipes convert oils and packaging into traceable finished batches." actions={canWrite ? <div className="flex flex-wrap gap-2"><Button onClick={() => navigate("/production/new")}><Plus className="size-4" /> New batch</Button><Button variant="outline" onClick={() => setShowRecipeEditor(value => !value)}><Factory className="size-4" /> {showRecipeEditor ? "Close recipe editor" : "Edit recipes"}</Button></div> : undefined} />
    {showRecipeEditor && canWrite && <RecipeEditor onSaved={() => { void recipes.refetch(); setShowRecipeEditor(false); }} />}
    <Section title="Production batches" description="Material consumption is FIFO; good output is received at material plus conversion cost.">
      <TableCard>{batchRows.length === 0 ? <EmptyState title="No production batches yet" description="Create a recipe, then record a planned and actual yield." action={canWrite ? <Button onClick={() => navigate("/production/new")}><Plus className="size-4" /> Record batch</Button> : undefined} /> : <table><thead><tr><th>Batch</th><th>Date</th><th>Finished product</th><th>Godown</th><th className="numeric">Good</th><th className="numeric">Yield</th><th>Status</th></tr></thead><tbody>{batchRows.map(row => <tr key={row.id} className="cursor-pointer" onClick={() => navigate(`/production/${row.id}`)}><td><Link href={`/production/${row.id}`} className="font-semibold text-olive hover:underline">{row.batchNo}</Link><div className="text-xs text-muted-foreground">{row.recipeName}</div></td><td>{fmtDate(row.prodDate)}</td><td>{row.productName}</td><td>{row.godownName}</td><td className="numeric">{row.goodQty}</td><td className="numeric">{Number(row.yieldPct).toFixed(1)}%</td><td><StatusBadge status={row.status} /></td></tr>)}</tbody></table>}</TableCard>
    </Section>
    <Section title="Active recipes" description="Component quantities are base stock units for one output price unit."><TableCard>{recipeRows.length === 0 ? <EmptyState title="No recipes yet" description="Define the oil and packing components for a finished product." action={canWrite ? <Button onClick={() => setShowRecipeEditor(true)}><Plus className="size-4" /> Create recipe</Button> : undefined} /> : <table><thead><tr><th>Recipe</th><th>Finished product</th><th>Components</th><th className="numeric">Conversion cost</th><th>Status</th></tr></thead><tbody>{recipeRows.map(row => <tr key={row.id}><td className="font-semibold text-olive">{row.name}</td><td>{row.productName}</td><td>{row.items.map(item => `${item.productName} (${item.qtyPerUnit} ${item.stockUnit})`).join(", ")}</td><td className="numeric"><Money value={Number(row.conversionCost)} /></td><td><StatusBadge status={row.active ? "active" : "inactive"} /></td></tr>)}</tbody></table>}</TableCard></Section>
  </div>;
}

function RecipeEditor({ onSaved }: { onSaved: () => void }) {
  const recipes = trpc.production.recipes.list.useQuery(undefined, { retry: false });
  const products = trpc.products.list.useQuery({ active: true }, { retry: false });
  const save = trpc.production.recipes.upsert.useMutation();
  const canWrite = useProductionWriteAccess();
  const [id, setId] = React.useState<number | undefined>();
  const [name, setName] = React.useState("");
  const [finishedProductId, setFinishedProductId] = React.useState<number | null>(null);
  const [conversionCost, setConversionCost] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [items, setItems] = React.useState<RecipeDraftLine[]>([blankRecipeLine()]);
  const selected = recipes.data?.find(recipe => recipe.id === id);
  const productRows = products.data ?? [];
  const finished = productRows.find(product => product.id === finishedProductId);
  React.useEffect(() => {
    if (!selected) return;
    setName(selected.name); setFinishedProductId(selected.finishedProductId); setConversionCost(String(selected.conversionCost)); setNotes(selected.notes ?? ""); setItems(selected.items.map(item => ({ key: `recipe-${item.productId}`, productId: item.productId, qtyPerUnit: String(item.qtyPerUnit) })));
  }, [selected]);
  const reset = () => { setId(undefined); setName(""); setFinishedProductId(null); setConversionCost("0"); setNotes(""); setItems([blankRecipeLine()]); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canWrite) { toast.error("Your staff role cannot edit recipes."); return; }
    if (!name.trim() || !finishedProductId || items.some(item => !item.productId || Number(item.qtyPerUnit) <= 0)) { toast.error("Complete recipe name, finished product and every component quantity."); return; }
    try {
      await save.mutateAsync({ id, name: name.trim(), finishedProductId, conversionCost: Number(conversionCost || 0), notes: notes || undefined, items: items.map(item => ({ productId: item.productId!, qtyPerUnit: Number(item.qtyPerUnit) })) });
      await recipes.refetch(); toast.success("Recipe saved."); reset(); onSaved();
    } catch (error: unknown) { toast.error(errMsg(error)); }
  };
  if (products.isLoading || recipes.isLoading) return <LoadingBlock />;
  if (products.error || recipes.error) return <ErrorState error={products.error || recipes.error} />;
  return <Card className="ledger-card"><CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><CardTitle className="font-display text-olive">{id ? "Edit recipe" : "New recipe"}</CardTitle><p className="mt-1 text-sm text-muted-foreground">One output price unit can consume oil, packaging and other base-stock components.</p></div><div className="flex w-full gap-2 sm:w-72"><SearchSelect options={(recipes.data ?? []).map(recipe => ({ value: recipe.id, label: recipe.name, sub: recipe.productName }))} value={id ?? null} onChange={value => { if (value === null) reset(); else setId(Number(value)); }} placeholder="Load existing recipe" allowClear />{id && <Button type="button" variant="ghost" size="sm" onClick={reset}><X className="size-4" /> Clear</Button>}</div></CardHeader><CardContent><form className="space-y-5" onSubmit={submit}><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Field label="Recipe name" required><Input className={inputClass} value={name} onChange={event => setName(event.target.value)} placeholder="500 ml gingelly pack" /></Field><Field label="Finished product" required><SearchSelect options={productRows.filter(product => product.kind === "finished").map(product => ({ value: product.id, label: product.name, sub: `${product.sku} · ${priceUnitLabel(product.stockUnit)}` }))} value={finishedProductId} onChange={value => setFinishedProductId(value === null ? null : Number(value))} placeholder="Choose output" /></Field><Field label="Conversion cost"><Input className={inputClass} type="number" min="0" step="0.01" value={conversionCost} onChange={event => setConversionCost(event.target.value)} /></Field><Field label="Notes"><Input className={inputClass} value={notes} onChange={event => setNotes(event.target.value)} /></Field></div><div className="rounded-lg border border-stone-200"><div className="border-b bg-stone-50 px-4 py-3 text-sm font-semibold text-olive">Components {finished && <span className="font-normal text-muted-foreground">· qty in {finished.stockUnit} per 1 {priceUnitLabel(finished.stockUnit)} output</span>}</div><div className="space-y-3 p-4">{items.map((item, index) => <div key={item.key} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end"><Field label={`Component ${index + 1}`} required><SearchSelect options={productRows.filter(product => product.kind !== "finished" || product.id === item.productId).map(product => ({ value: product.id, label: product.name, sub: `${product.sku} · base ${product.stockUnit}` }))} value={item.productId} onChange={value => setItems(rows => rows.map(row => row.key === item.key ? { ...row, productId: value === null ? null : Number(value) } : row))} placeholder="Choose component" /></Field><Field label="Qty per output price unit" required><Input className={inputClass} type="number" min="0" step="any" value={item.qtyPerUnit} onChange={event => setItems(rows => rows.map(row => row.key === item.key ? { ...row, qtyPerUnit: event.target.value } : row))} /></Field><Button type="button" variant="ghost" className="text-destructive" onClick={() => setItems(rows => rows.length > 1 ? rows.filter(row => row.key !== item.key) : [blankRecipeLine()])}>Remove</Button></div>)}<Button type="button" variant="outline" size="sm" onClick={() => setItems(rows => [...rows, blankRecipeLine()])}><Plus className="size-4" /> Add component</Button></div></div><div className="flex justify-end"><Button type="submit" disabled={save.isPending}><Save className="size-4" /> {save.isPending ? "Saving…" : "Save recipe"}</Button></div></form></CardContent></Card>;
}

export function ProductionForm() {
  const [, navigate] = useLocation();
  const recipes = trpc.production.recipes.list.useQuery(undefined, { retry: false });
  const products = trpc.products.list.useQuery({ active: true }, { retry: false });
  const godowns = trpc.godowns.list.useQuery(undefined, { retry: false });
  const save = trpc.production.batches.create.useMutation();
  const canWrite = useProductionWriteAccess();
  const [recipeId, setRecipeId] = React.useState<number | null>(null);
  const [godownId, setGodownId] = React.useState<number | null>(null);
  const [prodDate, setProdDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [plannedQty, setPlannedQty] = React.useState("");
  const [goodQty, setGoodQty] = React.useState("");
  const [rejectedQty, setRejectedQty] = React.useState("0");
  const [conversionCost, setConversionCost] = React.useState("");
  const [mfgDate, setMfgDate] = React.useState("");
  const [expiryDate, setExpiryDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [actuals, setActuals] = React.useState<Record<number, string>>({});
  const selected = recipes.data?.find(recipe => recipe.id === recipeId);
  const finished = products.data?.find(product => product.id === selected?.finishedProductId);
  React.useEffect(() => { if (selected) { setConversionCost(String(selected.conversionCost)); setActuals({}); } }, [selected]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const planned = Number(plannedQty), good = Number(goodQty), rejected = Number(rejectedQty || 0);
    if (!canWrite) { toast.error("Your staff role cannot record production."); return; }
    if (!recipeId || !godownId || !prodDate || planned <= 0 || good < 0 || rejected < 0) { toast.error("Choose recipe and godown, then enter valid production quantities."); return; }
    if (good + rejected > planned + 0.0005) { toast.error("Good plus rejected quantity cannot exceed planned output."); return; }
    try {
      const items = Object.entries(actuals).filter(([, value]) => value !== "").map(([productId, value]) => ({ productId: Number(productId), actualQty: Number(value) }));
      if (items.some(item => !Number.isFinite(item.actualQty) || item.actualQty < 0)) { toast.error("Component actual quantities must be zero or positive."); return; }
      const created = await save.mutateAsync({ recipeId, godownId, prodDate, plannedQty: planned, goodQty: good, rejectedQty: rejected, conversionCost: conversionCost === "" ? undefined : Number(conversionCost), mfgDate: mfgDate || undefined, expiryDate: expiryDate || undefined, notes: notes || undefined, items: items.length ? items : undefined });
      toast.success(`Batch ${created.batchNo} posted.`); navigate(`/production/${created.id}`);
    } catch (error: unknown) { toast.error(errMsg(error)); }
  };
  if (recipes.isLoading || products.isLoading || godowns.isLoading) return <LoadingBlock />;
  if (recipes.error || products.error || godowns.error) return <ErrorState error={recipes.error || products.error || godowns.error} />;
  const productRows = products.data ?? [];
  return <form className="space-y-7" onSubmit={submit}><PageHeader back="Back to production" eyebrow="New output batch" title="Record production" description="Consume recipe components FIFO and receive only the good output into the godown." actions={<Button type="submit" disabled={save.isPending || !canWrite}>{save.isPending ? "Posting…" : "Post batch"}</Button>} /><Card className="ledger-card"><CardHeader><CardTitle className="font-display text-olive">Batch details</CardTitle></CardHeader><CardContent className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Field label="Recipe" required><SearchSelect options={(recipes.data ?? []).filter(recipe => recipe.active).map(recipe => ({ value: recipe.id, label: recipe.name, sub: recipe.productName }))} value={recipeId} onChange={value => setRecipeId(value === null ? null : Number(value))} placeholder="Choose recipe" /></Field><Field label="Godown" required><SearchSelect options={(godowns.data ?? []).filter(godown => godown.active).map(godown => ({ value: godown.id, label: godown.name, sub: godown.code ?? undefined }))} value={godownId} onChange={value => setGodownId(value === null ? null : Number(value))} placeholder="Choose godown" /></Field><Field label="Production date" required><Input className={inputClass} type="date" value={prodDate} onChange={event => setProdDate(event.target.value)} /></Field><Field label="Conversion cost"><Input className={inputClass} type="number" min="0" step="0.01" value={conversionCost} onChange={event => setConversionCost(event.target.value)} placeholder={selected ? String(selected.conversionCost) : "0"} /></Field><Field label={`Planned output${finished ? ` (${finished.stockUnit} base)` : ""}`} required><Input className={inputClass} type="number" min="0" step="any" value={plannedQty} onChange={event => setPlannedQty(event.target.value)} /></Field><Field label="Good output" required><Input className={inputClass} type="number" min="0" step="any" value={goodQty} onChange={event => setGoodQty(event.target.value)} /></Field><Field label="Rejected / wastage"><Input className={inputClass} type="number" min="0" step="any" value={rejectedQty} onChange={event => setRejectedQty(event.target.value)} /></Field><Field label="Manufactured"><Input className={inputClass} type="date" value={mfgDate} onChange={event => setMfgDate(event.target.value)} /></Field><Field label="Expiry"><Input className={inputClass} type="date" value={expiryDate} onChange={event => setExpiryDate(event.target.value)} /></Field><Field label="Notes" className="sm:col-span-2 lg:col-span-3"><Textarea value={notes} onChange={event => setNotes(event.target.value)} /></Field></CardContent></Card>{selected && <Section title="Component actual quantities" description={`Leave a component blank to consume the recipe standard: qty per ${finished ? priceUnitLabel(finished.stockUnit) : "output price unit"} × planned output.`}><TableCard><table><thead><tr><th>Component</th><th>Standard for plan</th><th>Actual base quantity</th></tr></thead><tbody>{selected.items.map(item => { const component = productRows.find(product => product.id === item.productId); const standard = finished ? Number(item.qtyPerUnit) * Number(plannedQty || 0) / priceFactor(finished.stockUnit) : 0; return <tr key={item.productId}><td><strong>{item.productName}</strong><div className="text-xs text-muted-foreground">{item.stockUnit} base</div></td><td>{Number.isFinite(standard) ? standard.toFixed(3) : "—"}</td><td><Input className="h-9 min-w-36 bg-white" type="number" min="0" step="any" value={actuals[item.productId] ?? ""} placeholder={standard > 0 ? standard.toFixed(3) : "standard"} onChange={event => setActuals(rows => ({ ...rows, [item.productId]: event.target.value }))} aria-label={`Actual ${component?.name ?? item.productName}`} /></td></tr>; })}</tbody></table></TableCard></Section>}</form>;
}

export function ProductionView({ id }: { id: number }) {
  const [, navigate] = useLocation();
  const batch = trpc.production.batches.get.useQuery({ id }, { retry: false });
  const cancel = trpc.production.batches.cancel.useMutation();
  const utils = trpc.useUtils();
  const canWrite = useProductionWriteAccess();
  if (batch.isLoading) return <LoadingBlock />;
  if (batch.error) return <ErrorState error={batch.error} />;
  const data = batch.data;
  if (!data) return <EmptyState title="Production batch not found" />;
  const onCancel = async () => { try { await cancel.mutateAsync({ id }); await Promise.all([utils.production.batches.list.invalidate(), utils.production.batches.get.invalidate({ id }), utils.inventory.balances.invalidate(), utils.inventory.batches.invalidate(), utils.inventory.ledger.invalidate()]); toast.success("Production batch cancelled and stock reversed."); } catch (error: unknown) { toast.error(errMsg(error)); } };
  return <div className="print-area space-y-7"><PageHeader back="Back to production" eyebrow="Production batch" title={data.batchNo} description={`${data.productName} · ${fmtDate(data.prodDate)} · ${data.godownName}`} actions={<div className="flex flex-wrap gap-2"><Button className="no-print" variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>{canWrite && data.status === "posted" && <ConfirmButton onConfirm={onCancel} title="Cancel this production batch?" description="The output will be removed and every FIFO component issue will be reversed. Cancellation is refused if output has been consumed.">Cancel batch</ConfirmButton>}</div>} /><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5"><Card className="ledger-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">Recipe</p><p className="mt-2 font-semibold text-olive">{data.recipeName}</p></CardContent></Card><Card className="ledger-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">Planned</p><p className="tabular mt-2 text-xl font-bold text-olive">{data.plannedQty}</p></CardContent></Card><Card className="ledger-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">Good</p><p className="tabular mt-2 text-xl font-bold text-olive">{data.goodQty}</p></CardContent></Card><Card className="ledger-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">Yield</p><p className="tabular mt-2 text-xl font-bold text-olive">{Number(data.yieldPct).toFixed(1)}%</p></CardContent></Card><Card className="ledger-card"><CardContent className="p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">Total cost</p><p className="tabular mt-2 text-xl font-bold text-olive"><Money value={Number(data.totalCost)} /></p></CardContent></Card></div><TableCard><table><thead><tr><th>Component</th><th>Standard</th><th>Actual consumed</th><th className="numeric">Rate</th><th className="numeric">Cost</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id}><td>{item.productName}</td><td>{item.stdQty} {item.stockUnit}</td><td>{item.actualQty} {item.stockUnit}</td><td className="numeric"><Money value={Number(item.costRate)} /></td><td className="numeric"><Money value={Number(item.cost)} /></td></tr>)}</tbody></table></TableCard><Card className="ledger-card"><CardContent className="grid gap-2 p-5 text-sm sm:ml-auto sm:w-80"><div className="flex justify-between"><span>Material cost</span><Money value={Number(data.totalCost) - Number(data.conversionCost)} /></div><div className="flex justify-between"><span>Conversion cost</span><Money value={Number(data.conversionCost)} /></div><div className="flex justify-between border-t border-stone-200 pt-2 font-bold text-olive"><span>Unit output cost</span><Money value={Number(data.unitCost)} /></div></CardContent></Card></div>;
}

export default Production;
