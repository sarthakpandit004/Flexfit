import type { ReactNode } from "react";

type Tone = "success" | "warning" | "danger" | "neutral" | "info";

const STATUS_TONE: Record<string, Tone> = {
  booked: "success",
  attended: "success",
  active: "success",
  paid: "success",
  waitlisted: "warning",
  pending: "warning",
  full: "warning",
  cancelled: "danger",
  inactive: "danger",
  failed: "danger",
  expired: "danger",
};

export function statusTone(status: string): Tone {
  return STATUS_TONE[status.toLowerCase()] ?? "neutral";
}

export function StatusBadge({
  children,
  tone,
  status,
}: {
  children?: ReactNode;
  tone?: Tone;
  status?: string;
}) {
  const resolved = tone ?? (status ? statusTone(status) : "neutral");
  return (
    <span className={`badge badge-${resolved}`}>{children ?? status}</span>
  );
}
