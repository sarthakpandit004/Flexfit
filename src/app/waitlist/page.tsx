"use client";

import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

export default function WaitlistPage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: waitlisted, isLoading } = trpc.bookings.waitlisted.useQuery();
  const cancel = trpc.bookings.cancel.useMutation({
    onSuccess: async () => {
      await utils.bookings.waitlisted.invalidate();
      await utils.bookings.mine.invalidate();
      await utils.classes.list.invalidate();
      toast.success("Left waitlist");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Waitlist" description="Classes you're waitlisted for" />
        <ListSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Waitlist" description="Classes you're waitlisted for" />

      {cancel.error && <Alert tone="error">{cancel.error.message}</Alert>}

      {waitlisted?.length ? (
        <div className="space-y-2">
          {waitlisted.map((w) => (
            <div
              key={w.bookingId}
              className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{w.className}</h3>
                  <StatusBadge tone="warning">#{w.position} in queue</StatusBadge>
                </div>
                <p className="muted mt-0.5 text-sm">
                  {formatDateTime(w.startsAt)} &middot; {w.room} &middot; {w.durationMin} min
                </p>
              </div>

              <button
                className="btn w-full sm:w-auto"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate({ bookingId: w.bookingId })}
              >
                Leave waitlist
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="You're not waitlisted for any classes."
          hint="When a class is full, joining from the schedule places you here."
        />
      )}
    </div>
  );
}
