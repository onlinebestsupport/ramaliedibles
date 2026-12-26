import * as React from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  EmptyState,
  Field,
  LoadingBlock,
  PageHeader,
  Section,
  StatusBadge,
  TableCard,
} from "@/components/erp/kit";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { errMsg, fmtDateTime } from "@/lib/format";

const FILTERS = ["all", "pending", "approved", "rejected"] as const;
type Filter = (typeof FILTERS)[number];

type Application = {
  id: number;
  userId: number;
  name: string;
  email: string;
  businessName: string;
  phone: string;
  gstin?: string | null;
  address: string;
  city: string;
  stateCode: string;
  pincode: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason?: string | null;
  createdAt?: string | Date | null;
  reviewedAt?: string | Date | null;
  reviewedBy?: number | null;
};

function Detail({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-foreground">
        {value === null || value === undefined || value === ""
          ? "—"
          : String(value)}
      </dd>
    </div>
  );
}

export default function Distributors() {
  const { user } = useAuth();
  const [filter, setFilter] = React.useState<Filter>("all");
  const [reasons, setReasons] = React.useState<Record<number, string>>({});
  const utils = trpc.useUtils() as any;
  const applicationsQuery = (
    trpc as any
  ).distributors.listApplications.useQuery(undefined, {
    enabled: user?.role === "admin",
  });
  const review = (trpc as any).distributors.review.useMutation({
    onSuccess: (result: any) => {
      toast.success(
        result?.status === "approved"
          ? "Distributor approved"
          : "Distributor application rejected"
      );
      void applicationsQuery.refetch();
      void utils.invalidate();
    },
    onError: (error: unknown) => toast.error(errMsg(error)),
  });

  if (user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-4xl p-4 sm:p-7">
        <EmptyState
          title="Administrator access required"
          description="Distributor applications are restricted to the manufacturer administrator."
        />
      </main>
    );
  }

  const rows = (applicationsQuery.data ?? []) as Application[];
  const visible =
    filter === "all" ? rows : rows.filter(row => row.status === filter);
  const count = (status: Filter) =>
    status === "all"
      ? rows.length
      : rows.filter(row => row.status === status).length;
  const decide = (
    application: Application,
    decision: "approved" | "rejected"
  ) => {
    const reason = (reasons[application.id] ?? "").trim();
    if (decision === "rejected" && !reason) {
      toast.error(
        "Add a rejection reason so the applicant knows what to correct."
      );
      return;
    }
    review.mutate({
      id: application.id,
      decision,
      ...(decision === "rejected" ? { reason } : {}),
    });
  };

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-7">
      <PageHeader
        title="Distributor approvals"
        eyebrow="Administration / users"
        description="Review distributor requests before they can sign in or place wholesale orders. Approval creates the linked distributor customer; it does not grant a staff role."
        actions={
          <Button
            variant="outline"
            onClick={() => void applicationsQuery.refetch()}
            disabled={applicationsQuery.isFetching}
          >
            <RefreshCw className="size-4" />
            {applicationsQuery.isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />
      <Section
        title="Application register"
        description="All requests remain visible after review, including the reason for a rejection."
      >
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Filter distributor applications"
        >
          {FILTERS.map(option => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={filter === option ? "default" : "outline"}
              onClick={() => setFilter(option)}
              role="tab"
              aria-selected={filter === option}
            >
              {option[0].toUpperCase() + option.slice(1)} ({count(option)})
            </Button>
          ))}
        </div>
        {applicationsQuery.isLoading ? (
          <LoadingBlock className="mt-4" />
        ) : applicationsQuery.isError ? (
          <EmptyState
            title="Applications could not be loaded"
            description={errMsg(applicationsQuery.error)}
            action={
              <Button
                variant="outline"
                onClick={() => void applicationsQuery.refetch()}
              >
                Try again
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <TableCard className="mt-4">
            <EmptyState
              title={
                filter === "all"
                  ? "No distributor applications"
                  : `No ${filter} applications`
              }
              description="New distributor requests will appear here after the application form is submitted."
            />
          </TableCard>
        ) : (
          <div className="mt-4 space-y-4">
            {visible.map(application => {
              const pending = application.status === "pending";
              return (
                <article
                  key={application.id}
                  className="rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm sm:p-5"
                >
                  <div className="flex flex-col gap-3 border-b border-stone-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="font-display text-xl font-bold text-olive">
                        {application.businessName || application.name}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {application.name} · {application.email} · Submitted{" "}
                        {fmtDateTime(application.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={application.status} />
                  </div>
                  <dl className="mt-4 grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Detail label="Applicant name" value={application.name} />
                    <Detail label="Email" value={application.email} />
                    <Detail
                      label="Business name"
                      value={application.businessName}
                    />
                    <Detail label="Phone" value={application.phone} />
                    <Detail label="GSTIN" value={application.gstin} />
                    <Detail label="Address" value={application.address} />
                    <Detail label="City" value={application.city} />
                    <Detail label="State code" value={application.stateCode} />
                    <Detail label="Pincode" value={application.pincode} />
                    <Detail label="User ID" value={application.userId} />
                    <Detail
                      label="Reviewed at"
                      value={fmtDateTime(application.reviewedAt)}
                    />
                    <Detail
                      label="Reviewed by"
                      value={application.reviewedBy}
                    />
                  </dl>
                  {application.status === "rejected" &&
                    application.rejectionReason && (
                      <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                        <strong>Rejection reason:</strong>{" "}
                        {application.rejectionReason}
                      </p>
                    )}
                  {pending && (
                    <div className="mt-5 border-t border-stone-200 pt-4">
                      <Field
                        label="Rejection reason"
                        hint="Required when rejecting. This is stored with the application and can be shown to the applicant."
                      >
                        <Textarea
                          value={reasons[application.id] ?? ""}
                          onChange={event =>
                            setReasons(current => ({
                              ...current,
                              [application.id]: event.target.value,
                            }))
                          }
                          rows={2}
                          maxLength={1000}
                          placeholder="Explain what needs to be corrected"
                          aria-label={`Rejection reason for ${application.businessName || application.name}`}
                        />
                      </Field>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          onClick={() => decide(application, "approved")}
                          disabled={review.isPending}
                        >
                          <Check className="size-4" />
                          {review.isPending
                            ? "Reviewing…"
                            : "Approve distributor"}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => decide(application, "rejected")}
                          disabled={review.isPending}
                        >
                          <X className="size-4" />
                          Reject application
                        </Button>
                      </div>
                    </div>
                  )}
                  {review.error && (
                    <p role="alert" className="mt-3 text-sm text-destructive">
                      {errMsg(review.error)}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Section>
    </main>
  );
}
