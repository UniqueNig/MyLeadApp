export function RouteLoading({ label }: { label: string }) {
  return (
    <main className="route-loading-state" role="status" aria-live="polite">
      <span className="route-loading-mark" aria-hidden="true">
        ✳
      </span>
      <p>{label}</p>
    </main>
  );
}
