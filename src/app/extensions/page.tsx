"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { PromotionBell } from "@/components/promotion-bell";
import { trpc } from "@/lib/trpc";

export default function ExtensionsHubPage() {
  const { data: user } = trpc.auth.me.useQuery();

  if (!user) {
    return <p className="muted">Sign in to use demonstration extensions.</p>;
  }

  const staff = user.role === "admin" || user.role === "trainer";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Studio extensions"
        description="Demonstration-only features on a separate branch. They do not change core booking, check-in, or credit rules."
        actions={<PromotionBell />}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/extensions/promotions" className="panel block p-5 hover:bg-[var(--panel-hover)]">
          <h2 className="font-medium">Waitlist promotion notices</h2>
          <p className="muted mt-1 text-sm">
            After a spot opens, detect the existing promotion and notify the member.
          </p>
        </Link>
        {staff && (
          <Link href="/extensions/no-shows" className="panel block p-5 hover:bg-[var(--panel-hover)]">
            <h2 className="font-medium">No-show log</h2>
            <p className="muted mt-1 text-sm">
              Derived booked-but-not-checked-in counts. Front desk check-in is unchanged.
            </p>
          </Link>
        )}
        <Link href="/extensions/top-up" className="panel block p-5 hover:bg-[var(--panel-hover)]">
          <h2 className="font-medium">Credit top-up</h2>
          <p className="muted mt-1 text-sm">
            Member-initiated credits via the existing setCredits write, logged separately.
          </p>
        </Link>
      </div>
    </div>
  );
}
