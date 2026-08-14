"use client";

import { trpc } from "@/lib/trpc";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { TileSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

export default function PlansPage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: user } = trpc.auth.me.useQuery();
  const { data: plans, isLoading } = trpc.plans.list.useQuery({});

  const subscribe = trpc.plans.subscribe.useMutation({
    onSuccess: async () => {
      await utils.members.profile.invalidate();
      await utils.payments.mine.invalidate();
      toast.success("Membership activated.");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Membership plans" />
        <TileSkeleton count={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Membership plans" />

      {subscribe.error && (
        <Alert tone="error">{subscribe.error.message}</Alert>
      )}

      {subscribe.isSuccess && (
        <Alert tone="success">Membership activated.</Alert>
      )}

      {plans?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {plans.map((p) => (
            <div key={p.id} className="panel flex flex-col gap-3 p-5">
              <div>
                <h2 className="font-medium">{p.name}</h2>
                <p className="muted mt-1 text-sm">{p.description}</p>
              </div>

              <div className="text-2xl font-semibold tabular-nums">
                {formatMoney(p.priceCents)}
              </div>

              <p className="muted text-sm">
                {p.durationDays} days &middot;{" "}
                {p.classCredits >= 999 ? "Unlimited classes" : `${p.classCredits} credits`}
              </p>

              <button
                className="btn btn-primary mt-auto"
                disabled={!user || subscribe.isPending}
                onClick={() => subscribe.mutate({ planId: p.id, method: "card" })}
              >
                {user ? "Subscribe" : "Sign in to subscribe"}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No plans available." />
      )}
    </div>
  );
}
