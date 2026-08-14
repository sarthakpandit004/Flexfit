export function EmptyState({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="panel px-5 py-10 text-center">
      <p className="font-medium">{title}</p>
      {hint ? <p className="muted mt-1 text-sm">{hint}</p> : null}
    </div>
  );
}
