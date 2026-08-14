"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { formatDate, formatDateTime } from "@/lib/format";
import { RescheduleModal } from "@/components/reschedule-modal";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

export default function DashboardPage() {
  const [rescheduleModal, setRescheduleModal] = useState<{
    isOpen: boolean;
    bookingId: number;
    className: string;
    classTime: string;
  }>({
    isOpen: false,
    bookingId: 0,
    className: "",
    classTime: "",
  });

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const toast = useToast();

  const utils = trpc.useUtils();
  const { data: profile, isLoading } = trpc.members.profile.useQuery(undefined, {
    retry: false,
  });
  const { data: bookings } = trpc.bookings.mine.useQuery({ includePast: false });
  const { data: rescheduleHistory } = trpc.reschedules.history.useQuery();

  const cancel = trpc.bookings.cancel.useMutation({
    onSuccess: async () => {
      await utils.bookings.mine.invalidate();
      await utils.members.profile.invalidate();
      await utils.classes.list.invalidate();
      toast.success("Booking cancelled");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title="My bookings" />
        <ListSkeleton rows={3} />
      </div>
    );
  }
  if (!profile) return <p className="muted">Please sign in to view your bookings.</p>;

  const ms = profile.membership;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Hello, ${profile.name.split(" ")[0]}`}
        description={`${profile.classesAttended} classes attended`}
      />

      <section className="panel p-5">
        <h2 className="font-medium">Membership</h2>
        {ms ? (
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="muted">Plan</dt>
              <dd>{ms.planName}</dd>
            </div>
            <div>
              <dt className="muted">Status</dt>
              <dd className="mt-1">
                <StatusBadge status={ms.status} />
              </dd>
            </div>
            <div>
              <dt className="muted">Valid until</dt>
              <dd>{formatDate(ms.endDate)}</dd>
            </div>
            <div>
              <dt className="muted">Credits</dt>
              <dd>
                {ms.creditsRemaining >= 999 ? "Unlimited" : ms.creditsRemaining}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="muted mt-2 text-sm">
            No active membership. Pick a plan to start booking classes.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Upcoming bookings</h2>

        {successMessage && (
          <Alert tone="success">{successMessage}</Alert>
        )}

        {cancel.error && (
          <Alert tone="error">{cancel.error.message}</Alert>
        )}

        {bookings?.length ? (
          <div className="space-y-2">
            {bookings.map((b) => (
              <div key={b.id} className="panel flex items-center gap-2 p-4 flex-wrap sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium">{b.className}</h3>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="muted mt-0.5 text-sm">
                    {formatDateTime(b.startsAt)} &middot; {b.room}
                  </p>
                </div>

                {(b.status === "booked" || b.status === "waitlisted") && (
                  <div className="flex gap-2 w-full sm:w-auto">
                    {b.status === "booked" && (
                      <button
                        className="btn text-sm flex-1 sm:flex-none"
                        disabled={cancel.isPending}
                        onClick={() => {
                          setRescheduleModal({
                            isOpen: true,
                            bookingId: b.id,
                            className: b.className,
                            classTime: b.startsAt,
                          });
                        }}
                      >
                        Reschedule
                      </button>
                    )}
                    <button
                      className="btn text-sm flex-1 sm:flex-none"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate({ bookingId: b.id })}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No upcoming bookings."
            hint="Open the schedule to book your next class."
          />
        )}
      </section>

      {rescheduleHistory && rescheduleHistory.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-medium">Reschedule history</h2>
          <div className="space-y-2">
            {rescheduleHistory.map((r) => (
              <div key={r.id} className="panel p-4">
                <div className="text-sm">
                  <p className="font-medium">
                    {r.fromClassName}
                  </p>
                  <p className="muted text-xs mt-1">
                    From: {formatDateTime(r.fromClassTime ?? "")} • {r.fromClassRoom}
                  </p>
                  <p className="muted text-xs">
                    To: {formatDateTime(r.toClassTime ?? "")} • {r.toClassRoom}
                  </p>
                  <p className="muted text-xs mt-1">
                    Rescheduled {formatDate(r.rescheduledAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <RescheduleModal
        isOpen={rescheduleModal.isOpen}
        onClose={() =>
          setRescheduleModal({ ...rescheduleModal, isOpen: false })
        }
        fromBookingId={rescheduleModal.bookingId}
        fromClassName={rescheduleModal.className}
        fromClassTime={rescheduleModal.classTime}
        onSuccess={() => {
          setSuccessMessage("Class rescheduled successfully!");
          toast.success("Class rescheduled successfully!");
          setTimeout(() => setSuccessMessage(null), 3000);
        }}
      />
    </div>
  );
}
