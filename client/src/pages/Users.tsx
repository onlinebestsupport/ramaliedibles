import * as React from "react";
import { Plus, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  Field,
  LoadingBlock,
  StatusBadge,
} from "@/components/erp/kit";
import { trpc } from "@/lib/trpc";
import { errMsg, fmtDateTime } from "@/lib/format";
import { ROLES, type Role } from "@shared/erp";

type StaffRole = "accounts" | "stores" | "sales";

const STAFF_ROLES: {
  value: StaffRole;
  label: string;
  description: string;
}[] = [
  {
    value: "sales",
    label: "Sales",
    description: "Customer and sales work; no user-management access.",
  },
  {
    value: "stores",
    label: "Stores",
    description: "Inventory and operations reads, with operational writes.",
  },
  {
    value: "accounts",
    label: "Accounts",
    description:
      "Finance and document writes; user management stays admin-only.",
  },
];

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: "sales" as StaffRole,
};

export default function Users() {
  const query = (trpc as any).users.list.useQuery();
  const utils = trpc.useUtils() as any;
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState(emptyForm);
  const setRole = (trpc as any).users.setRole.useMutation({
    onSuccess: () => {
      toast.success("User role updated");
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const createStaff = (trpc as any).users.createStaff.useMutation({
    onSuccess: () => {
      setForm(emptyForm);
      setOpen(false);
      void utils.users.list.invalidate();
      toast.success("Staff account created");
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim();
    if (!name || !email || form.password.length < 8) return;
    createStaff.mutate({
      name,
      email,
      password: form.password,
      role: form.role,
    });
  }

  const selectedRole = STAFF_ROLES.find(role => role.value === form.role);
  const rows = query.data ?? [];
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Staff & access"
        eyebrow="Access control"
        description="Assign the least privilege needed for each staff member. The server also prevents removing the last administrator."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <ShieldCheck className="size-4" /> Roles are enforced on the
              server
            </div>
            <Button
              className="bg-amber-700 hover:bg-amber-800"
              onClick={() => setOpen(true)}
            >
              <Plus className="mr-2 size-4" />
              Add staff
            </Button>
          </div>
        }
      />
      <Section
        title="Staff accounts"
        description="Create non-client staff credentials here; authorized staff sign in with the existing Railway email/password login."
      >
        {query.isLoading ? (
          <LoadingBlock />
        ) : query.isError ? (
          <EmptyState
            title="Users could not be loaded"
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
              title="No staff accounts"
              description="No staff accounts are listed yet. Use Add staff to create a non-client account."
              icon={<UserRound className="size-5" />}
              action={
                <Button onClick={() => setOpen(true)}>
                  <Plus className="mr-2 size-4" />
                  Add staff
                </Button>
              }
            />
          </TableCard>
        ) : (
          <TableCard>
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Last sign-in</th>
                  <th>Role</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row: any) => (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold text-olive">
                        {row.name || "Unnamed user"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Account #{row.id}
                      </div>
                    </td>
                    <td>{row.email || "—"}</td>
                    <td>{fmtDateTime(row.lastSignedIn)}</td>
                    <td>
                      <StatusBadge
                        status={
                          row.role === "admin" ? "Administrator" : row.role
                        }
                      />
                    </td>
                    <td className="text-right">
                      <select
                        aria-label={`Role for ${row.name || row.email || row.id}`}
                        className="h-9 rounded-md border bg-white px-2 text-sm"
                        value={row.role}
                        disabled={setRole.isPending}
                        onChange={event =>
                          setRole.mutate({
                            id: row.id,
                            role: event.target.value as Role,
                          })
                        }
                      >
                        {ROLES.map(role => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )}
      </Section>
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Admin: all modules. Accounts: finance and document writes. Stores:
        inventory and operations reads. Sales: customer and sales work. These
        are fixed role presets; there are no custom per-user permissions.
      </p>

      <Dialog
        open={open}
        onOpenChange={nextOpen => {
          setOpen(nextOpen);
          if (!nextOpen) setForm(emptyForm);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-olive">
              Add staff account
            </DialogTitle>
            <DialogDescription>
              Create a non-client staff login with one of the existing role
              presets. Share the initial password securely; no notification is
              sent automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Name" required>
              <Input
                id="staff-name"
                required
                autoComplete="name"
                maxLength={120}
                value={form.name}
                onChange={event =>
                  setForm(current => ({ ...current, name: event.target.value }))
                }
              />
            </Field>
            <Field label="Email" required>
              <Input
                id="staff-email"
                required
                type="email"
                autoComplete="email"
                maxLength={320}
                value={form.email}
                onChange={event =>
                  setForm(current => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
              />
            </Field>
            <Field
              label="Initial password"
              required
              hint="At least 8 characters; maximum 72 bytes."
            >
              <Input
                id="staff-password"
                required
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={form.password}
                onChange={event =>
                  setForm(current => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Role" required>
              <select
                id="staff-role"
                required
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={form.role}
                onChange={event =>
                  setForm(current => ({
                    ...current,
                    role: event.target.value as StaffRole,
                  }))
                }
              >
                {STAFF_ROLES.map(role => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {selectedRole?.description} Fixed presets only; the admin can
                change this assignment later in the table.
              </p>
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
                disabled={createStaff.isPending}
              >
                {createStaff.isPending ? "Creating…" : "Create staff"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
