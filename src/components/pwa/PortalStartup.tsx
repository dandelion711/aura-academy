import auraLogo from "@/assets/aura-university-logo.png";
import { WidgetUnlockMark } from "@/components/ui/widget-unlock-mark";

/** Keep the opening/authentication stage full-screen until the portal itself is ready. */
export function PortalStartup({ label = "Opening your learning center…" }: { label?: string }) {
  return (
    <div className="aura-startup aura-startup-overlay" role="status" aria-live="polite">
      <div className="aura-startup-loading">
        <img src={auraLogo} alt="Aura" className="aura-startup-logo" width="140" />
        <div className="aura-startup-spinner">
          <WidgetUnlockMark />
        </div>
        <p>{label}</p>
      </div>
    </div>
  );
}
