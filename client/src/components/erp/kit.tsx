import * as React from "react";
import { ArrowLeft, CheckCircle2, CircleAlert, Info, Loader2, XCircle } from "lucide-react";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { inr } from "@shared/erp";
import { Link } from "wouter";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg aria-label="Oil Ledger" className={cn("shrink-0", className)} width={size} height={size} viewBox="0 0 32 32" fill="none" role="img">
      <rect width="32" height="32" rx="9" fill="currentColor" className="text-olive" />
      <path d="M16 5.5c-1.75 3.4-7 8.45-7 13.15a7 7 0 1 0 14 0C23 13.95 17.75 8.9 16 5.5Z" fill="#B7791F" />
      <path d="M12.1 21.1c.62 1.55 1.86 2.34 3.72 2.4" stroke="#FFFDF7" strokeWidth="1.55" strokeLinecap="round" opacity=".9" />
    </svg>
  );
}

export function Wordmark({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn("font-display text-lg font-bold tracking-tight", light ? "text-white" : "text-olive", className)}>
      Oil <span className={light ? "text-amber-200" : "text-amber-700"}>Ledger</span>
    </span>
  );
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  back,
}: {
  title: string;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  back?: string;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.startsWith("/") ? back : "/"} className="no-print mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-olive">
            <ArrowLeft className="size-4" /> Back to ledger
          </Link>
        )}
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-bold tracking-tight text-olive sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="no-print flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, description, actions, children, className }: { title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-4", className)}>
      {(title || description || actions) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>{title && <h2 className="font-display text-xl font-bold text-olive">{title}</h2>}{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
          {actions && <div className="no-print flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function TableCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Card className={cn("ledger-card overflow-hidden border-stone-200/80 py-0 shadow-[0_10px_30px_rgba(63,74,43,0.06)]", className)}><div className="ledger-table w-full overflow-x-auto">{children}</div></Card>;
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">{icon ?? <Info className="size-5" />}</div>
      <h3 className="font-display text-lg font-bold text-olive">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>}
      {action && <div className="no-print mt-5">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ className }: { className?: string }) {
  return <div className={cn("space-y-3 rounded-xl border border-stone-200/80 bg-white p-5", className)} aria-busy="true" aria-label="Loading"><Skeleton className="h-5 w-2/5" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-24 w-full" /></div>;
}

export function Money({ value }: { value: number | null | undefined }) {
  return <span className="tabular whitespace-nowrap">{value === null || value === undefined ? "—" : inr(value)}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const positive = ["paid", "active", "approved", "completed", "received", "in stock", "confirmed"].some(value => normalized.includes(value));
  const negative = ["cancel", "overdue", "rejected", "failed", "out of stock"].some(value => normalized.includes(value));
  const Icon = positive ? CheckCircle2 : negative ? XCircle : CircleAlert;
  return <Badge variant="outline" className={cn("gap-1.5 capitalize", positive && "border-emerald-200 bg-emerald-50 text-emerald-700", negative && "border-red-200 bg-red-50 text-red-700", !positive && !negative && "border-amber-200 bg-amber-50 text-amber-700")}><Icon className="size-3" />{status}</Badge>;
}

export function PaymentBadge({ paid, total }: { paid: number; total: number }) {
  const settled = total > 0 && paid >= total - 0.01;
  const partial = paid > 0 && !settled;
  return <StatusBadge status={settled ? "Paid" : partial ? "Part paid" : "Pending"} />;
}

export function StatCard({ label, value, sub, icon, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode; className?: string }) {
  return <Card className={cn("ledger-card border-stone-200/80 py-0 shadow-[0_10px_30px_rgba(63,74,43,0.06)]", className)}><CardContent className="p-5"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p><p className="tabular mt-3 font-display text-2xl font-bold text-olive">{value}</p>{sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}</div>{icon && <div className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">{icon}</div>}</div></CardContent></Card>;
}

export function Field({ label, hint, required, children, className }: { label: React.ReactNode; hint?: React.ReactNode; required?: boolean; children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-1.5", className)}><label className="text-sm font-semibold text-olive">{label}{required && <span className="ml-1 text-amber-700">*</span>}</label>{children}{hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}</div>;
}

export function ConfirmButton({ onConfirm, children, title = "Are you sure?", description = "This action cannot be undone.", disabled, variant = "destructive" }: { onConfirm: () => void | Promise<void>; children: React.ReactNode; title?: React.ReactNode; description?: React.ReactNode; disabled?: boolean; variant?: React.ComponentProps<typeof Button>["variant"] }) {
  const [open, setOpen] = React.useState(false);
  return <AlertDialog open={open} onOpenChange={setOpen}><AlertDialogTrigger asChild><Button type="button" variant={variant} disabled={disabled}>{children}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { void onConfirm(); }}>Confirm</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>;
}

export { Loader2 };
