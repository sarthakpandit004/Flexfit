"use client";

import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";

export default function NotificationsPage() {
  const utils = trpc.useUtils();
  const { data: notifications, isLoading, error } = trpc.notifications.list.useQuery(
    undefined,
    { retry: false }
  );
  const markAllAsRead = trpc.notifications.markAllAsRead.useMutation({
    onSuccess: () => {
      utils.notifications.list.invalidate();
      utils.notifications.unreadCount.invalidate();
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Notifications" />
        <ListSkeleton rows={4} />
      </div>
    );
  }
  if (error) return <Alert tone="error">{error.message}</Alert>;

  const unreadCount = notifications?.filter((n) => !n.read).length || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        actions={
          unreadCount > 0 ? (
            <button
              className="btn btn-sm"
              onClick={() => markAllAsRead.mutate()}
              disabled={markAllAsRead.isPending}
            >
              Mark all as read
            </button>
          ) : undefined
        }
      />

      {!notifications || notifications.length === 0 ? (
        <EmptyState title="No notifications yet." />
      ) : (
        <div className="space-y-2">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              className="panel p-4"
              style={{
                opacity: notif.read ? 0.65 : 1,
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="font-medium">{notif.title}</div>
                  <div className="mt-1 text-sm muted">{notif.message}</div>
                  <div className="mt-2 text-xs muted">{formatDateTime(notif.createdAt)}</div>
                </div>
                {!notif.read && (
                  <div
                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: "var(--primary)" }}
                    aria-label="Unread"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
