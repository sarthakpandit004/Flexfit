"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

export default function SchedulePage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: user } = trpc.auth.me.useQuery();
  // Pin once per mount. A fresh ISO string every render is a new React Query
  // key, so the page never leaves "Loading schedule...".
  const [from] = useState(() => new Date().toISOString());
  const { data: classes, isLoading } = trpc.classes.list.useQuery({ from });

  const book = trpc.bookings.book.useMutation({
    onSuccess: async (created) => {
      await utils.classes.list.invalidate();
      await utils.bookings.mine.invalidate();
      if (created?.status === "waitlisted") {
        toast.success("Added to waitlist");
      } else {
        toast.success("Class booked");
      }
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Class schedule" />
        <ListSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Class schedule"
        description={`${classes?.length ?? 0} upcoming classes`}
      />

      {book.error && <Alert tone="error">{book.error.message}</Alert>}

      {classes?.length ? (
        <div className="space-y-2">
          {classes.map((c) => (
            <div
              key={c.id}
              className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{c.name}</h2>
                  {c.full && <StatusBadge tone="warning">Full</StatusBadge>}
                </div>
                <p className="muted mt-0.5 text-sm">
                  {formatDateTime(c.startsAt)} &middot; {c.room} &middot;{" "}
                  {c.trainerName ?? "Unassigned"} &middot; {c.durationMin} min
                </p>
              </div>

              <div className="text-sm muted sm:text-right">
                <div>
                  {c.spotsLeft} / {c.capacity} left
                </div>
                <div>
                  {c.creditCost} credit{c.creditCost === 1 ? "" : "s"}
                </div>
              </div>

              <button
                className="btn btn-primary w-full sm:w-auto"
                disabled={!user || book.isPending}
                onClick={() => book.mutate({ classId: c.id })}
              >
                {c.full ? "Join waitlist" : "Book"}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No upcoming classes"
          hint="Check back soon for the next timetable."
        />
      )}

      {!user && (
        <p className="muted text-sm">Sign in to book a class.</p>
      )}
    </div>
  );
}
