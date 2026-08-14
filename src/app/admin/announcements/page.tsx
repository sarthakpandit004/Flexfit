"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";

export default function AnnouncementsPage() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const broadcast = trpc.notifications.broadcast.useMutation({
    onSuccess: () => {
      setTitle("");
      setMessage("");
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim() && message.trim()) {
      broadcast.mutate({ title, message });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Broadcast Announcement" />

      <div className="panel p-6 max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="announcement-title" className="mb-2 block text-sm font-medium">
              Title
            </label>
            <input
              id="announcement-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              placeholder="Announcement title"
              disabled={broadcast.isPending}
            />
          </div>

          <div>
            <label htmlFor="announcement-message" className="mb-2 block text-sm font-medium">
              Message
            </label>
            <textarea
              id="announcement-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="input"
              placeholder="Announcement message"
              rows={6}
              disabled={broadcast.isPending}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={broadcast.isPending || !title.trim() || !message.trim()}
          >
            {broadcast.isPending ? "Sending..." : "Send to all members"}
          </button>
        </form>

        {success && (
          <div className="mt-4">
            <Alert tone="success">
              Announcement sent to {broadcast.data?.count || 0} members!
            </Alert>
          </div>
        )}

        {broadcast.error && (
          <div className="mt-4">
            <Alert tone="error">{broadcast.error.message}</Alert>
          </div>
        )}
      </div>
    </div>
  );
}
