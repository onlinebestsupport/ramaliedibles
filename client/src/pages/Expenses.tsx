import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ConfirmButton,
  EmptyState,
  Field,
  LoadingBlock,
  Money,
  PageHeader,
  Section,
  TableCard,
} from "@/components/erp/kit";
import { today } from "@shared/erp";

const modes = ["cash", "bank", "upi", "cheque"] as const;

export default function Expenses() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    expDate: today(),
    category: "",
    description: "",
    amount: "",
    paidTo: "",
    mode: "cash" as (typeof modes)[number],
  });
  const expenses = trpc.expenses.list.useQuery({});
  const utils = trpc.useUtils();
  const create = trpc.expenses.create.useMutation({
    onSuccess: () => {
      setOpen(false);
      setForm({
        expDate: today(),
        category: "",
        description: "",
        amount: "",
        paidTo: "",
        mode: "cash",
      });
      void utils.expenses.invalidate();
      void utils.dashboard.invalidate();
    },
  });
  const remove = trpc.expenses.remove.useMutation({
    onSuccess: () => {
      void utils.expenses.invalidate();
      void utils.reports.invalidate();
      void utils.dashboard.invalidate();
    },
  });
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.category.trim() || Number(form.amount) <= 0) return;
    create.mutate({
      expDate: form.expDate,
      category: form.category.trim(),
      description: form.description || undefined,
      amount: Number(form.amount),
      paidTo: form.paidTo || undefined,
      mode: form.mode,
    });
  }
  const total = (expenses.data ?? []).reduce(
    (sum: number, row: { amount: number }) => sum + Number(row.amount),
    0
  );
  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-7">
      <PageHeader
        eyebrow="Money"
        title="Expenses"
        description="Keep operating expenses separate from purchase freight and stock cost."
        actions={
          <Button
            className="bg-amber-700 hover:bg-amber-800"
            onClick={() => setOpen(true)}
          >
            <Plus className="mr-2 size-4" />
            Record expense
          </Button>
        }
      />
      {expenses.error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            Unable to load expenses: {expenses.error.message}
          </CardContent>
        </Card>
      )}
      <Section
        title="Expense register"
        description={
          expenses.data
            ? `${expenses.data.length} entries · ${total.toLocaleString("en-IN", { style: "currency", currency: "INR" })} recorded`
            : "Loading the register…"
        }
      >
        <TableCard>
          {expenses.isLoading ? (
            <LoadingBlock />
          ) : (expenses.data ?? []).length === 0 ? (
            <EmptyState
              title="No expenses recorded"
              description="Add rent, utilities, wages, travel or other operating costs here."
              action={
                <Button
                  onClick={() => setOpen(true)}
                  className="bg-amber-700 hover:bg-amber-800"
                >
                  <Plus className="mr-2 size-4" />
                  Record first expense
                </Button>
              }
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left">Date</th>
                  <th className="text-left">Category</th>
                  <th className="text-left">Description</th>
                  <th className="text-left">Paid to</th>
                  <th className="text-left">Mode</th>
                  <th className="text-right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(expenses.data ?? []).map(
                  (row: {
                    id: number;
                    expDate: string;
                    category: string;
                    description?: string | null;
                    paidTo?: string | null;
                    mode: string;
                    amount: number;
                  }) => (
                    <tr key={row.id}>
                      <td>{row.expDate}</td>
                      <td className="font-semibold text-olive">
                        {row.category}
                      </td>
                      <td className="max-w-xs truncate">
                        {row.description || "—"}
                      </td>
                      <td>{row.paidTo || "—"}</td>
                      <td className="capitalize">{row.mode}</td>
                      <td className="text-right font-semibold">
                        <Money value={Number(row.amount)} />
                      </td>
                      <td className="text-right">
                        <ConfirmButton
                          title="Delete this expense?"
                          description="This removes the entry from the expense register and reports."
                          onConfirm={() => remove.mutate({ id: row.id })}
                          disabled={remove.isPending}
                          variant="ghost"
                        >
                          <Trash2 className="mr-1 size-4" />
                          Delete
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-olive">
              Record an expense
            </DialogTitle>
            <DialogDescription>
              Enter the expense once; reports will include it in the selected
              date.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Expense date" required>
                <Input
                  type="date"
                  value={form.expDate}
                  onChange={event =>
                    setForm({ ...form, expDate: event.target.value })
                  }
                />
              </Field>
              <Field label="Category" required>
                <Input
                  required
                  maxLength={60}
                  placeholder="Rent, utilities, wages…"
                  value={form.category}
                  onChange={event =>
                    setForm({ ...form, category: event.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="Amount" required>
              <Input
                required
                min="0.01"
                step="0.01"
                type="number"
                value={form.amount}
                onChange={event =>
                  setForm({ ...form, amount: event.target.value })
                }
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Paid to">
                <Input
                  maxLength={120}
                  value={form.paidTo}
                  onChange={event =>
                    setForm({ ...form, paidTo: event.target.value })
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
            <Field label="Description">
              <Textarea
                maxLength={300}
                value={form.description}
                onChange={event =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-amber-700 hover:bg-amber-800"
                disabled={create.isPending}
              >
                {create.isPending ? "Saving…" : "Save expense"}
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
