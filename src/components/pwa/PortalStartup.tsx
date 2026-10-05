/** The server can render this before authentication or dashboard code is ready. */
export function PortalStartup({ label = "Opening your learning center…" }: { label?: string }) {
  return (
    <div className="aura-startup" role="status" aria-live="polite">
      <div className="aura-startup-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}
