"use client";

import Link from "next/link";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

export default function CompaniesPage() {
  const { data: companies, isLoading, refetch } = trpc.adminCompanies.list.useQuery();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [credits, setCredits] = useState("0");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const createMutation = trpc.adminCompanies.create.useMutation({
    onSuccess: () => {
      setName("");
      setEmail("");
      setCredits("0");
      setShowForm(false);
      setSuccess(true);
      toast.success("Company created successfully!");
      refetch();
      setTimeout(() => setSuccess(false), 3000);
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim()) {
      setError("Name and email are required");
      return;
    }
    createMutation.mutate({
      name: name.trim(),
      contactEmail: email.trim(),
      creditPoolBalance: parseInt(credits) || 0,
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Corporate Memberships" />
        <ListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Corporate Memberships"
        actions={
          !showForm ? (
            <button
              onClick={() => setShowForm(true)}
              className="btn btn-sm btn-primary"
            >
              New Company
            </button>
          ) : undefined
        }
      />

      {success && (
        <Alert tone="success">Company created successfully!</Alert>
      )}

      {showForm && (
        <div className="panel p-6 max-w-2xl">
          <h2 className="text-lg font-semibold mb-4">Create New Company</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label htmlFor="company-name" className="mb-2 block text-sm font-medium">
                Company Name
              </label>
              <input
                id="company-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input"
                placeholder="e.g. TechCorp Inc"
                disabled={createMutation.isPending}
              />
            </div>

            <div>
              <label htmlFor="company-email" className="mb-2 block text-sm font-medium">
                Contact Email
              </label>
              <input
                id="company-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                placeholder="contact@techcorp.com"
                disabled={createMutation.isPending}
              />
            </div>

            <div>
              <label htmlFor="company-credits" className="mb-2 block text-sm font-medium">
                Initial Credit Pool
              </label>
              <input
                id="company-credits"
                type="number"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                className="input"
                placeholder="0"
                disabled={createMutation.isPending}
                min="0"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={createMutation.isPending || !name.trim() || !email.trim()}
              >
                {createMutation.isPending ? "Creating..." : "Create Company"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setShowForm(false);
                  setError("");
                }}
                disabled={createMutation.isPending}
              >
                Cancel
              </button>
            </div>

            {error && <Alert tone="error">{error}</Alert>}
          </form>
        </div>
      )}

      {companies && companies.length > 0 ? (
        <div className="panel divide-y" style={{ borderColor: "var(--border)" }}>
          {companies.map((c) => (
            <Link
              key={c.id}
              href={`/admin/companies/${c.id}`}
              className="flex flex-col gap-2 p-4 transition hover:bg-[var(--panel-hover)] sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="flex-1">
                <div className="font-medium">{c.name}</div>
                <div className="text-sm muted">{c.contactEmail}</div>
              </div>
              <div className="sm:text-right">
                <div className="font-semibold tabular-nums">{c.creditPoolBalance} credits</div>
                <div className="mt-1">
                  <StatusBadge tone={c.active ? "success" : "danger"}>
                    {c.active ? "Active" : "Inactive"}
                  </StatusBadge>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No companies yet" />
      )}
    </div>
  );
}
