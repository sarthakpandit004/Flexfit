"use client";

import { trpc } from "@/lib/trpc";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton, TileSkeleton } from "@/components/ui/skeleton";

export default function AdminAttendancePage() {
  const { data: user } = trpc.auth.me.useQuery();
  const { data: checkinsPerDay, isLoading: checkinsLoading } =
    trpc.admin.checkinsPerDay.useQuery();
  const { data: topTrainers, isLoading: trainersLoading } =
    trpc.admin.topTrainers.useQuery();
  const { data: noShowList, isLoading: noShowLoading } =
    trpc.admin.noShowList.useQuery();

  const isLoading = checkinsLoading || trainersLoading || noShowLoading;

  if (user?.role !== "admin") {
    return <p className="muted">Access denied. Admins only.</p>;
  }

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Attendance" description="Last 14 days of check-ins and class attendance" />
        <TileSkeleton count={3} />
        <ListSkeleton rows={4} />
      </div>
    );
  }

  const totalCheckins = (checkinsPerDay || []).reduce((sum, row) => sum + row.count, 0);
  const maxCheckins = Math.max(1, ...(checkinsPerDay || []).map((row) => row.count));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Attendance"
        description="Last 14 days of check-ins and class attendance"
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Total Check-ins (14d)" value={totalCheckins} emphasize />
        <StatTile
          label="Top Trainer"
          value={
            topTrainers && topTrainers.length > 0
              ? topTrainers[0].trainerName
              : "N/A"
          }
        />
        <StatTile label="No-shows (14d)" value={noShowList?.length ?? 0} />
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Check-ins by Day (Last 14 Days)</h2>
        {checkinsPerDay && checkinsPerDay.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {checkinsPerDay.map((row) => (
              <div key={row.date} className="space-y-2 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="muted">{formatDate(row.date)}</span>
                  <span className="font-medium tabular-nums">{row.count} check-ins</span>
                </div>
                <div className="stat-bar">
                  <span style={{ width: `${Math.round((row.count / maxCheckins) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No check-in data available." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Top Trainers by Attended Classes</h2>
        {topTrainers && topTrainers.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {topTrainers.map((trainer) => (
              <div key={trainer.trainerId} className="p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{trainer.trainerName}</div>
                    <div className="muted text-xs">{trainer.classCount} classes taught</div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium tabular-nums">{trainer.attendedCount}</div>
                    <div className="muted text-xs">attendees</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No trainer data available." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">No-shows (Last 14 Days)</h2>
        {noShowList && noShowList.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {noShowList.map((item) => (
              <div key={item.bookingId} className="p-4 text-sm">
                <div className="font-medium">{item.memberName}</div>
                <div className="muted text-xs">{item.memberEmail}</div>
                <div className="mt-2 text-sm">{item.className}</div>
                <div className="muted text-xs">{formatDateTime(item.classDate)}</div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No no-shows in the last 14 days." />
        )}
      </section>
    </div>
  );
}
