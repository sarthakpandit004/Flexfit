"use client";

import { trpc } from "@/lib/trpc";
import { formatMoney, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton, TileSkeleton } from "@/components/ui/skeleton";

export default function AdminReportsPage() {
  const { data: revenueByMonth, isLoading: monthLoading } =
    trpc.admin.revenueByMonth.useQuery();
  const { data: revenueByMethod, isLoading: methodLoading } =
    trpc.admin.revenueByMethod.useQuery();
  const { data: expiringMembers, isLoading: expiringLoading } =
    trpc.admin.expiringMemberships.useQuery();
  const { data: refundData, isLoading: refundLoading } =
    trpc.admin.refundCount.useQuery();

  const isLoading = monthLoading || methodLoading || expiringLoading || refundLoading;

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title="Reports" description="Payment analytics and member insights" />
        <TileSkeleton count={4} />
        <ListSkeleton rows={4} />
      </div>
    );
  }

  const totalRevenue = (revenueByMonth || []).reduce(
    (sum, row) => sum + row.totalCents,
    0,
  );
  const maxMonth = Math.max(1, ...(revenueByMonth || []).map((row) => row.totalCents));
  const maxMethod = Math.max(1, ...(revenueByMethod || []).map((row) => row.totalCents));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Reports"
        description="Payment analytics and member insights"
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total Revenue" value={formatMoney(totalRevenue)} emphasize />
        <StatTile label="Refunds Issued" value={refundData?.count ?? 0} />
        <StatTile label="Payment Methods" value={revenueByMethod?.length ?? 0} />
        <StatTile label="Expiring Soon" value={expiringMembers?.length ?? 0} />
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-medium">Revenue by Month</h2>
          {revenueByMonth && revenueByMonth.length > 0 ? (
            <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
              {revenueByMonth.map((row) => (
                <div key={row.month} className="space-y-2 p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="muted">{row.month}</span>
                    <span className="font-medium tabular-nums">{formatMoney(row.totalCents)}</span>
                  </div>
                  <div className="stat-bar">
                    <span style={{ width: `${Math.round((row.totalCents / maxMonth) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No revenue data available." />
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-medium">Revenue by Payment Method</h2>
          {revenueByMethod && revenueByMethod.length > 0 ? (
            <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
              {revenueByMethod.map((row) => (
                <div key={row.method} className="space-y-2 p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="capitalize">{row.method}</div>
                      <div className="muted text-xs">{row.count} transactions</div>
                    </div>
                    <span className="font-medium tabular-nums">{formatMoney(row.totalCents)}</span>
                  </div>
                  <div className="stat-bar">
                    <span style={{ width: `${Math.round((row.totalCents / maxMethod) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No payment method data available." />
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="font-medium">Memberships Expiring in 14 Days</h2>
        {expiringMembers && expiringMembers.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {expiringMembers.map((member) => (
              <div key={member.memberId} className="p-3 text-sm">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="font-medium">{member.memberName}</div>
                    <div className="muted text-xs">{member.memberEmail}</div>
                  </div>
                  <div className="sm:text-right">
                    <div className="muted text-xs">{member.planName}</div>
                    <div className="text-xs">{formatDate(member.expiresAt)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No memberships expiring in the next 14 days." />
        )}
      </section>
    </div>
  );
}
