import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCan } from "@/hooks/useMasters";
import {
  EmptyState,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  TableCard,
} from "@/components/erp/kit";

export default function Notifications() {
  const can = useCan();
  const notifications = trpc.notifications.list.useQuery(undefined, {
    retry: 1,
  });
  const unread = trpc.notifications.unreadCount.useQuery(undefined, {
    retry: 1,
  });
  const utils = trpc.useUtils();
  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      void utils.notifications.list.invalidate();
      void utils.notifications.unreadCount.invalidate();
    },
  });
  const scan = trpc.notifications.scan.useMutation({
    onSuccess: () => {
      void utils.notifications.list.invalidate();
      void utils.notifications.unreadCount.invalidate();
    },
  });
  const error = notifications.error || unread.error;
  return (
    <main className="mx-auto max-w-5xl space-y-8 p-4 sm:p-7">
      <PageHeader
        eyebrow="Operations"
        title="Notifications"
        description="Persistent low-stock and overdue reminders for the ledger owner."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => scan.mutate()}
              disabled={scan.isPending || !can("dashboard", "write")}
            >
              <RefreshCw
                className={`mr-2 size-4 ${scan.isPending ? "animate-spin" : ""}`}
              />
              Scan now
            </Button>
            <Button
              onClick={() => markRead.mutate({})}
              disabled={markRead.isPending || !unread.data}
            >
              <CheckCheck className="mr-2 size-4" />
              Mark all read
            </Button>
          </div>
        }
      />
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            Unable to load notifications: {error.message}
          </CardContent>
        </Card>
      )}
      {scan.error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-sm text-red-800">
            Scan failed: {scan.error.message}
          </CardContent>
        </Card>
      )}
      <Card className="border-amber-200 bg-amber-50/70">
        <CardContent className="flex items-center gap-3 p-5">
          <Bell className="size-6 text-amber-800" />
          <div>
            <p className="font-display text-xl font-bold text-olive">
              {unread.isLoading ? "…" : (unread.data ?? 0)} unread
            </p>
            <p className="text-sm text-muted-foreground">
              Alerts are deduplicated by document and day.
            </p>
          </div>
        </CardContent>
      </Card>
      <TableCard>
        {notifications.isLoading ? (
          <LoadingBlock />
        ) : (notifications.data ?? []).length === 0 ? (
          <EmptyState
            title="No notifications"
            description="Run a scan when you want to check low stock and overdue customer invoices."
          />
        ) : (
          <div className="divide-y divide-stone-100">
            {(notifications.data ?? []).map(
              (row: {
                id: number;
                title: string;
                body?: string | null;
                type: string;
                isRead: boolean;
                createdAt: Date | string;
                link?: string | null;
              }) => (
                <div
                  key={row.id}
                  className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between ${row.isRead ? "opacity-70" : "bg-amber-50/30"}`}
                >
                  <div className="flex gap-3">
                    <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                      <Bell className="size-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-olive">{row.title}</p>
                        {!row.isRead && <StatusBadge status="Unread" />}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {row.body}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {new Date(row.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {row.link && (
                      <Button asChild size="sm" variant="outline">
                        <Link href={row.link}>Open</Link>
                      </Button>
                    )}
                    {!row.isRead && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => markRead.mutate({ id: row.id })}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </TableCard>
    </main>
  );
}
