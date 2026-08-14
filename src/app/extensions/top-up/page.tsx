"use client";

import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { StatTile } from "@/components/ui/stat-tile";
import { useToast } from "@/components/ui/toast";

const PACKS = [5, 10, 20] as const;

export default function TopUpPage() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const { data: user } = trpc.auth.me.useQuery();
  const status = trpc.selfService.creditStatus.useQuery(undefined, { enabled: !!user });
  const history = trpc.selfService.history.useQuery(undefined, { enabled: !!user });
  const topUp = trpc.selfService.topUp.useMutation({
    onSuccess: async (result) => {
      await utils.selfService.creditStatus.invalidate();
      await utils.selfService.history.invalidate();
      await utils.members.profile.invalidate();
      toast.success(`Added ${result.creditsAdded} credits`);
    },
  });

  if (!user) return <p className="muted">Sign in to top up credits.</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Credit top-up"
        description="Adds credits through the existing setCredits write and logs a member-initiated row. Core subscribe and booking deducts are unchanged."
      />

      {status.data?.low && (
        <Alert tone="warning">Your credit balance is low. Top up to keep booking classes.</Alert>
      )}

      {status.data?.unlimited && (
        <Alert tone="success">Unlimited plan — no top-up needed.</Alert>
      )}

      {!status.data?.hasMembership && (
        <EmptyState title="No active membership" hint="Subscribe to a plan before topping up." />
      )}

      {status.data?.hasMembership && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile
            label="Credits remaining"
            value={status.data.unlimited ? "Unlimited" : status.data.creditsRemaining}
            emphasize={status.data.low}
          />
        </div>
      )}

      {topUp.error && <Alert tone="error">{topUp.error.message}</Alert>}

      {status.data?.hasMembership && !status.data.unlimited && (
        <div className="flex flex-wrap gap-2">
          {PACKS.map((n) => (
            <button
              key={n}
              className="btn btn-primary"
              disabled={topUp.isPending}
              onClick={() => topUp.mutate({ credits: n })}
            >
              Add {n} credits
            </button>
          ))}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="font-medium">Recent top-ups</h2>
        {history.data?.length ? (
          <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
            {history.data.map((row) => (
              <div key={row.id} className="flex items-center justify-between p-3 text-sm">
                <span className="muted">{row.source}</span>
                <span className="tabular-nums">+{row.creditsAdded} → {row.balanceAfter}</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No top-ups yet." />
        )}
      </section>
    </div>
  );
}
