"use client";

import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { StatTile } from "@/components/ui/stat-tile";
import { useToast } from "@/components/ui/toast";

export default function NoShowsPage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: user } = trpc.auth.me.useQuery();
  const summary = trpc.extensions.noShowSummary.useQuery(undefined, {
    enabled: user?.role === "admin" || user?.role === "trainer",
  });
  const record = trpc.extensions.recordNoShows.useMutation({
    onSuccess: async (result) => {
      await utils.extensions.noShowSummary.invalidate();
      toast.success(
        result.recorded === 0
          ? "No new no-shows"
          : `Recorded ${result.recorded} no-show${result.recorded === 1 ? "" : "s"}`,
      );
    },
  });

  if (user?.role !== "admin" && user?.role !== "trainer") {
    return <p className="muted">Staff only.</p>;
  }

  if (summary.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="No-show log" />
        <ListSkeleton rows={4} />
      </div>
    );
  }

  const flagged = summary.data?.members.filter((m) => m.flagged).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="No-show log"
        description="Derived after class end from booked rows with no check-in. Does not change booking status or front-desk check-in."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Members with no-shows" value={summary.data?.members.length ?? 0} />
        <StatTile label="Flagged (3+)" value={flagged} emphasize={flagged > 0} />
        <StatTile label="Events logged" value={summary.data?.events.length ?? 0} />
      </div>

      <button
        className="btn btn-primary"
        disabled={record.isPending}
        onClick={() => record.mutate()}
      >
        {record.isPending ? "Scanning..." : "Record ended classes"}
      </button>

      {record.error && <Alert tone="error">{record.error.message}</Alert>}

      <section className="space-y-3">
        <h2 className="font-medium">Per member</h2>
        {summary.data?.members.length ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {summary.data.members.map((m) => (
              <div
                key={m.userId}
                className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-medium">{m.memberName}</div>
                  <div className="muted text-xs">{m.memberEmail}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-sm">{m.noShowCount}</span>
                  {m.flagged && <StatusBadge tone="danger">Pattern</StatusBadge>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No no-shows recorded yet"
            hint="Run the scan after a class ends. Checked-in members are skipped."
          />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Events</h2>
        {summary.data?.events.length ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {summary.data.events.map((e) => (
              <div key={e.id} className="p-3 text-sm">
                <div className="font-medium">{e.memberName}</div>
                <div className="muted text-xs">
                  {e.className} · {formatDateTime(e.classStartsAt)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No events logged." />
        )}
      </section>
    </div>
  );
}
