"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";

export default function CompanyDetailsPage() {
  const params = useParams();
  const id = parseInt(params.id as string);
  const { data: company, isLoading, refetch } = trpc.adminCompanies.getById.useQuery({ id });
  const toast = useToast();
  const [topUpAmount, setTopUpAmount] = useState("");
  const [showTopUpForm, setShowTopUpForm] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const { data: memberSearchData } = trpc.members.search.useQuery(
    { q: memberQuery },
    { enabled: memberQuery.length > 2 },
  );

  const topUpMutation = trpc.adminCompanies.topUp.useMutation({
    onSuccess: () => {
      setTopUpAmount("");
      setShowTopUpForm(false);
      toast.success("Credit pool topped up");
      refetch();
    },
  });

  const activeMutation = trpc.adminCompanies.updateActive.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const linkMutation = trpc.adminCompanies.linkMember.useMutation({
    onSuccess: () => {
      setMemberQuery("");
      setShowMemberForm(false);
      toast.success("Member linked");
      refetch();
    },
  });

  const unlinkMutation = trpc.adminCompanies.unlinkMember.useMutation({
    onSuccess: () => {
      toast.success("Member removed");
      refetch();
    },
  });

  const handleTopUp = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseInt(topUpAmount);
    if (amount > 0) {
      topUpMutation.mutate({ id, amount });
    }
  };

  const handleToggleActive = () => {
    if (company) {
      activeMutation.mutate({ id, active: !company.active });
    }
  };

  const handleLinkMember = (userId: number) => {
    linkMutation.mutate({ companyId: id, userId });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Company" />
        <ListSkeleton rows={3} />
      </div>
    );
  }
  if (!company) return <p className="muted">Company not found</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        title={company.name}
        description={company.contactEmail}
        actions={
          <button
            onClick={handleToggleActive}
            className={company.active ? "btn btn-danger btn-sm" : "btn btn-sm btn-primary"}
            disabled={activeMutation.isPending}
          >
            {company.active ? "Deactivate" : "Activate"}
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={company.active ? "success" : "danger"}>
          {company.active ? "Active" : "Inactive"}
        </StatusBadge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <StatTile label="Credit Pool Balance" value={company.creditPoolBalance} />
          <button
            onClick={() => setShowTopUpForm(!showTopUpForm)}
            className="btn btn-sm"
          >
            Top Up
          </button>
        </div>

        <div className="space-y-3">
          <StatTile label="Linked Members" value={company.members.length} />
          <button
            onClick={() => setShowMemberForm(!showMemberForm)}
            className="btn btn-sm"
          >
            Add Member
          </button>
        </div>
      </div>

      {showTopUpForm && (
        <div className="panel p-4">
          <form onSubmit={handleTopUp} className="space-y-3">
            <div>
              <label htmlFor="topup-amount" className="mb-2 block text-sm font-medium">
                Top Up Amount
              </label>
              <input
                id="topup-amount"
                type="number"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                className="input"
                placeholder="Number of credits"
                disabled={topUpMutation.isPending}
                min="1"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={topUpMutation.isPending || !topUpAmount}
              >
                {topUpMutation.isPending ? "Processing..." : "Top Up"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowTopUpForm(false)}
                disabled={topUpMutation.isPending}
              >
                Cancel
              </button>
            </div>
            {topUpMutation.error && (
              <Alert tone="error">{topUpMutation.error.message}</Alert>
            )}
          </form>
        </div>
      )}

      {showMemberForm && (
        <div className="panel p-4 space-y-3">
          <div>
            <label htmlFor="member-search" className="mb-2 block text-sm font-medium">
              Search Members
            </label>
            <input
              id="member-search"
              type="text"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              className="input"
              placeholder="Search by name or email (3+ chars)"
              disabled={linkMutation.isPending}
            />
          </div>

          {memberSearchData && memberSearchData.length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {memberSearchData
                .filter(
                  (user) => !company.members.some((m) => m.id === user.id),
                )
                .map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between gap-3 p-2"
                    style={{ border: "1px solid var(--border)", borderRadius: "8px" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm">{user.name}</div>
                      <div className="text-xs muted">{user.email}</div>
                    </div>
                    <button
                      onClick={() => handleLinkMember(user.id)}
                      className="btn btn-sm btn-primary"
                      disabled={linkMutation.isPending}
                    >
                      Add
                    </button>
                  </div>
                ))}
            </div>
          )}

          {linkMutation.error && (
            <Alert tone="error">{linkMutation.error.message}</Alert>
          )}

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setShowMemberForm(false);
              setMemberQuery("");
            }}
            disabled={linkMutation.isPending}
          >
            Done
          </button>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="font-medium">Linked Members ({company.members.length})</h2>
        {company.members.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {company.members.map((member) => (
              <div key={member.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex-1">
                  <div className="font-medium text-sm">{member.name}</div>
                  <div className="text-xs muted">{member.email}</div>
                </div>
                <button
                  onClick={() => unlinkMutation.mutate({ companyMemberId: member.companyMemberId })}
                  className="btn btn-outline btn-sm btn-danger self-start"
                  disabled={unlinkMutation.isPending}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No members linked yet" />
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-medium">Recent Corporate Bookings</h2>
        {company.recentBookings.length > 0 ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {company.recentBookings.map((booking) => (
              <div key={booking.id} className="p-3 text-sm space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{booking.className}</span>
                  <StatusBadge status={booking.status} />
                </div>
                <div className="muted">
                  {booking.memberName} · {formatDateTime(booking.startsAt)}
                </div>
                <div className="muted">Credits used: {booking.creditsUsed}</div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No bookings yet" />
        )}
      </div>
    </div>
  );
}
