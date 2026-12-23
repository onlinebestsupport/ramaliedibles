import * as React from "react";
import { ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  Section,
  TableCard,
  EmptyState,
  LoadingBlock,
  StatusBadge,
} from "@/components/erp/kit";
import { trpc } from "@/lib/trpc";
import { errMsg, fmtDateTime } from "@/lib/format";
import { ROLES, type Role } from "@shared/erp";

export default function Users() {
  const query = (trpc as any).users.list.useQuery();
  const utils = trpc.useUtils() as any;
  const setRole = (trpc as any).users.setRole.useMutation({
    onSuccess: () => {
      toast.success("User role updated");
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });
  const rows = query.data ?? [];
  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Users"
        eyebrow="Access control"
        description="Assign the least privilege needed for each staff member. The server also prevents removing the last administrator."
        actions={
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <ShieldCheck className="size-4" /> Roles are enforced on the server
          </div>
        }
      />
      <Section
        title="Staff accounts"
        description="First sign-in bootstrap is handled by the platform; later changes belong here."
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
              description="Staff accounts appear after sign-in."
              icon={<UserRound className="size-5" />}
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
        inventory and operations reads. Sales: customer and sales work. User: no
        business permissions until assigned.
      </p>
    </main>
  );
}
