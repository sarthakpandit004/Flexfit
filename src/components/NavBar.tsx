"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";

function NavItem({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link href={href} className={`nav-link ${active ? "nav-link-active" : ""}`}>
      {children}
    </Link>
  );
}

export function NavBar() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: user } = trpc.auth.me.useQuery();
  const { data: unreadCount } = trpc.notifications.unreadCount.useQuery(undefined, {
    enabled: !!user,
    refetchInterval: 30000,
  });

  const logout = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      router.push("/login");
    },
  });

  return (
    <header className="border-b" style={{ borderColor: "var(--border)" }}>
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:py-4">
        <Link href="/" className="font-semibold tracking-tight">
          FlexFit<span style={{ color: "var(--primary)" }}>.</span>
        </Link>

        <NavItem href="/schedule">Schedule</NavItem>

        {user && (
          <>
            <NavItem href="/dashboard">My bookings</NavItem>
            <NavItem href="/waitlist">Waitlist</NavItem>
            <NavItem href="/extensions">Extensions</NavItem>
          </>
        )}

        {user?.role === "trainer" && (
          <NavItem href="/trainer/schedule">My schedule</NavItem>
        )}

        {user?.role === "admin" && (
          <>
            <NavItem href="/admin">Admin</NavItem>
            <NavItem href="/admin/attendance">Attendance</NavItem>
          </>
        )}

        {(user?.role === "admin" || user?.role === "trainer") && (
          <NavItem href="/kiosk">Kiosk</NavItem>
        )}

        <div className="ml-auto flex items-center gap-3">
          {user && (
            <Link
              href="/notifications"
              className="relative rounded-md p-1"
              aria-label={
                unreadCount && unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : "Notifications"
              }
            >
              <span aria-hidden="true" className="text-sm">
                🔔
              </span>
              {unreadCount && unreadCount > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold"
                  style={{ backgroundColor: "var(--primary)", color: "var(--primary-fg)" }}
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          )}
          {user ? (
            <>
              <span className="hidden text-sm muted sm:inline">{user.name}</span>
              <button
                className="btn btn-sm"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
              >
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="btn btn-sm">
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
