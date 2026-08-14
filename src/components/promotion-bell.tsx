"use client";

import Link from "next/link";
import { trpc } from "@/lib/trpc";

export function PromotionBell() {
  const { data: unread } = trpc.extensions.promotionUnreadCount.useQuery(undefined, {
    refetchInterval: 15000,
  });

  return (
    <Link
      href="/extensions/promotions"
      className="relative inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm"
      aria-label={
        unread && unread > 0
          ? `Waitlist promotions, ${unread} unread`
          : "Waitlist promotions"
      }
    >
      <span aria-hidden="true">🎟️</span>
      <span className="hidden sm:inline">Promotions</span>
      {unread && unread > 0 ? (
        <span
          className="flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold"
          style={{ backgroundColor: "var(--primary)", color: "var(--primary-fg)" }}
        >
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
