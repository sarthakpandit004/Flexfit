"use client";

import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { PromotionBell } from "@/components/promotion-bell";
import { useToast } from "@/components/ui/toast";

export default function PromotionNoticesPage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: user } = trpc.auth.me.useQuery();
  const notices = trpc.extensions.myPromotionNotices.useQuery(undefined, {
    enabled: !!user,
  });
  const sync = trpc.extensions.syncPromotions.useMutation({
    onSuccess: async (result) => {
      await utils.extensions.myPromotionNotices.invalidate();
      await utils.extensions.promotionUnreadCount.invalidate();
      if (result.created > 0) {
        toast.success(
          result.created === 1
            ? "A waitlist promotion was detected"
            : `${result.created} waitlist promotions detected`,
        );
      }
    },
  });
  const confirm = trpc.extensions.confirmPromotion.useMutation({
    onSuccess: async () => {
      await utils.extensions.myPromotionNotices.invalidate();
      await utils.extensions.promotionUnreadCount.invalidate();
      toast.success("Spot confirmed");
    },
  });
  const markRead = trpc.extensions.markPromotionNoticesRead.useMutation({
    onSuccess: async () => {
      await utils.extensions.promotionUnreadCount.invalidate();
      await utils.extensions.myPromotionNotices.invalidate();
    },
  });

  useEffect(() => {
    if (user) sync.mutate();
    // Run once per sign-in so we detect promotions without touching bookings.cancel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) return <p className="muted">Sign in to see promotion notices.</p>;
  if (notices.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Waitlist promotions" />
        <ListSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Waitlist promotions"
        description="Detected after the existing waitlist promotion runs. Confirming records the notice only — your booking is already held by core logic."
        actions={<PromotionBell />}
      />

      <Alert tone="warning">
        Lapsing a notice does not cancel the booking. Auto-passing the seat would change
        preserved occupancy, so this demo stops at the notice.
      </Alert>

      {confirm.error && <Alert tone="error">{confirm.error.message}</Alert>}

      <div className="flex flex-wrap gap-2">
        <button
          className="btn btn-sm"
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
        >
          {sync.isPending ? "Scanning..." : "Scan for promotions"}
        </button>
        <button
          className="btn btn-sm btn-ghost"
          disabled={markRead.isPending}
          onClick={() => markRead.mutate()}
        >
          Mark notices read
        </button>
      </div>

      {notices.data?.length ? (
        <div className="space-y-2">
          {notices.data.map((n) => (
            <div key={n.id} className="panel space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium">{n.className}</h2>
                <StatusBadge
                  tone={
                    n.status === "confirmed"
                      ? "success"
                      : n.status === "lapsed"
                        ? "danger"
                        : "warning"
                  }
                >
                  {n.status}
                </StatusBadge>
              </div>
              <p className="muted text-sm">
                {formatDateTime(n.classStartsAt)} · confirm by {formatDateTime(n.expiresAt)}
              </p>
              {n.status === "pending" && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={confirm.isPending}
                  onClick={() => confirm.mutate({ noticeId: n.id })}
                >
                  Confirm spot
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No promotion notices yet"
          hint="Join a full class, have someone cancel, then scan. Core waitlist promotion is unchanged."
        />
      )}
    </div>
  );
}
