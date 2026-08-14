"use client";

import Link from "next/link";
import { trpc } from "@/lib/trpc";
import { formatMoney, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton, TileSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Alert } from "@/components/ui/alert";

export default function AdminPage() {
  const { data: stats, isLoading, error } = trpc.admin.stats.useQuery(undefined, {
    retry: false,
  });
  const { data: utilisation } = trpc.admin.classUtilisation.useQuery({ limit: 8 });
  const { data: payments } = trpc.payments.all.useQuery({ limit: 10 });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Admin" />
        <TileSkeleton count={6} />
        <ListSkeleton rows={4} />
      </div>
    );
  }
  if (error) return <Alert tone="error">{error.message}</Alert>;

  const tiles: { label: string; value: string; emphasize?: boolean }[] = [
    { label: "Members", value: String(stats!.totalMembers) },
    { label: "Active memberships", value: String(stats!.activeMemberships) },
    { label: "Upcoming classes", value: String(stats!.upcomingClasses) },
    { label: "Revenue", value: formatMoney(stats!.revenueCents), emphasize: true },
    { label: "Check-ins", value: String(stats!.totalCheckins) },
    { label: "Pending payments", value: String(stats!.pendingPayments) },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Admin"
        actions={
          <>
            <Link href="/admin/companies" className="btn btn-sm">
              Corporate Memberships
            </Link>
            <Link href="/admin/reports" className="btn btn-sm">
              Reports
            </Link>
            <Link href="/admin/announcements" className="btn btn-sm">
              Send announcement
            </Link>
          </>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <StatTile
            key={tile.label}
            label={tile.label}
            value={tile.value}
            emphasize={tile.emphasize}
          />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Class utilisation</h2>
        {utilisation && utilisation.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {utilisation.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="flex-1 font-medium">{c.name}</span>
                <span className="muted">{formatDateTime(c.startsAt)}</span>
                <span className="muted tabular-nums">
                  {c.booked}/{c.capacity}
                </span>
                <div className="flex items-center gap-2 sm:w-28">
                  <div className="stat-bar flex-1">
                    <span style={{ width: `${Math.round(c.utilisation * 100)}%` }} />
                  </div>
                  <span
                    className="tabular-nums"
                    style={{ color: c.utilisation > 0.8 ? "var(--primary)" : undefined }}
                  >
                    {Math.round(c.utilisation * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No utilisation data" />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Recent payments</h2>
        {payments && payments.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="flex-1 font-medium">{p.memberName}</span>
                <span className="muted capitalize">{p.method}</span>
                <StatusBadge status={p.status} />
                <span className="tabular-nums">{formatMoney(p.amountCents)}</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No recent payments" />
        )}
      </section>
    </div>
  );
}
