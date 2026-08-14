"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import type { AppRouter } from "@/server/routers/_app";
import type { inferRouterOutputs } from "@trpc/server";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

type MemberLookup = inferRouterOutputs<AppRouter>["members"]["lookupByEmailOrPhone"];

export default function KioskPage() {
  const { data: user } = trpc.auth.me.useQuery();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<MemberLookup | null>(null);
  const [checkinSuccess, setCheckinSuccess] = useState<{ memberName: string; className: string } | null>(null);

  const lookupMember = trpc.members.lookupByEmailOrPhone.useQuery(
    { query: searchQuery },
    { enabled: !!searchQuery && searchQuery.length > 2 },
  );

  const upcomingClasses = trpc.bookings.upcomingForMember.useQuery(
    { userId: selectedMember?.id || 0, hoursAhead: 2 },
    { enabled: !!selectedMember },
  );

  const memberDetails = trpc.members.byId.useQuery(
    { id: selectedMember?.id || 0 },
    { enabled: !!selectedMember },
  );

  const markAttended = trpc.bookings.markAttended.useMutation({
    onSuccess: (_, variables) => {
      const classInfo = upcomingClasses.data?.find((c) => c.bookingId === variables.bookingId);
      if (classInfo && selectedMember) {
        setCheckinSuccess({
          memberName: selectedMember.name,
          className: classInfo.className,
        });
        toast.success(`${selectedMember.name} checked in to ${classInfo.className}`);
        setTimeout(() => {
          setCheckinSuccess(null);
          setSearchQuery("");
          setSelectedMember(null);
        }, 3000);
        upcomingClasses.refetch();
      }
    },
  });

  if (user?.role !== "admin" && user?.role !== "trainer") {
    return <p className="muted">Access denied. Staff only.</p>;
  }

  const isMembershipExpired = memberDetails.data && memberDetails.data.memberships && memberDetails.data.memberships.length > 0
    ? new Date(memberDetails.data.memberships[0].endDate) < new Date()
    : false;

  const hasNoCredits = memberDetails.data?.memberships?.[0]?.creditsRemaining === 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Check-in kiosk"
        description="Look up a member and check them in to upcoming classes"
      />

      {checkinSuccess && (
        <Alert tone="success">
          <div className="font-medium">Check-in successful</div>
          <div className="mt-1 text-sm opacity-90">
            {checkinSuccess.memberName} checked in to {checkinSuccess.className}
          </div>
        </Alert>
      )}

      <section className="space-y-3">
        <h2 className="font-medium">Find member</h2>
        <div>
          <label htmlFor="kiosk-search" className="mb-1.5 block text-sm muted">
            Email or phone number
          </label>
          <input
            id="kiosk-search"
            type="text"
            placeholder="Email or phone number"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input"
            autoComplete="off"
          />
        </div>

        {lookupMember.isLoading && <p className="muted text-sm">Searching...</p>}
        {lookupMember.error && (
          <Alert tone="error">Member not found</Alert>
        )}
        {lookupMember.data && !selectedMember && (
          <div className="panel p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-medium">{lookupMember.data.name}</div>
                <div className="muted mt-1 text-xs">{lookupMember.data.email}</div>
                {lookupMember.data.phone && (
                  <div className="muted text-xs">{lookupMember.data.phone}</div>
                )}
              </div>
              <button
                onClick={() => setSelectedMember(lookupMember.data)}
                className="btn btn-primary btn-sm"
              >
                Select
              </button>
            </div>
          </div>
        )}
      </section>

      {selectedMember && (
        <section className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-medium">Member: {selectedMember.name}</h2>
            <button
              onClick={() => {
                setSelectedMember(null);
                setSearchQuery("");
              }}
              className="btn btn-sm btn-ghost self-start"
            >
              Change member
            </button>
          </div>

          {memberDetails.data?.memberships && memberDetails.data.memberships.length > 0 && (
            <div className="space-y-2">
              {isMembershipExpired && (
                <Alert tone="warning">Membership has expired</Alert>
              )}
              {hasNoCredits && (
                <Alert tone="warning">No credits remaining</Alert>
              )}
            </div>
          )}

          {upcomingClasses.isLoading && <ListSkeleton rows={2} />}
          {upcomingClasses.data && upcomingClasses.data.length === 0 && (
            <EmptyState
              title="No classes in the next 2 hours"
              hint="This member has no upcoming bookings in the check-in window."
            />
          )}
          {upcomingClasses.data && upcomingClasses.data.length > 0 && (
            <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
              {upcomingClasses.data.map((cls) => (
                <div key={cls.bookingId} className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{cls.className}</div>
                      <div className="muted mt-1 text-sm">
                        {formatDateTime(cls.startsAt)} · {cls.room} · {cls.durationMin} min
                      </div>
                      {cls.trainerName && (
                        <div className="muted mt-1 text-xs">Trainer: {cls.trainerName}</div>
                      )}
                    </div>
                    <button
                      onClick={() =>
                        markAttended.mutate({
                          bookingId: cls.bookingId,
                          source: "kiosk",
                        })
                      }
                      disabled={markAttended.isPending || isMembershipExpired || hasNoCredits}
                      className="btn btn-primary btn-sm sm:ml-4"
                    >
                      Check in
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
