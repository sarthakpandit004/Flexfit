import type { ReactNode } from "react";

type Tone = "error" | "success" | "warning";

export function Alert({
  tone,
  children,
}: {
  tone: Tone;
  children: ReactNode;
}) {
  return <div className={`alert alert-${tone}`}>{children}</div>;
}
