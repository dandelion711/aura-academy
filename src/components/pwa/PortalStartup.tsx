import { useEffect, useState, type CSSProperties } from "react";
import { AuraLogo } from "@/components/AuraLogo";
import { WidgetUnlockMark } from "@/components/ui/widget-unlock-mark";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { STARTUP_FADE_MS, STARTUP_FINISH_MS } from "@/lib/startup-motion";

type PortalStartupProps = {
  label?: string;
  readyLabel?: string;
  ready?: boolean;
};

/** Keep one loader through authentication, then finish over the mounted dashboard. */
export function PortalStartup({
  label = "Opening your learning center…",
  readyLabel = "Your learning center is open",
  ready = false,
}: PortalStartupProps) {
  const [dismissed, setDismissed] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!ready) {
      setDismissed(false);
      return;
    }

    // Also release the overlay if animationend is suppressed or interrupted.
    const timeout = window.setTimeout(
      () => setDismissed(true),
      (reducedMotion ? STARTUP_FADE_MS : STARTUP_FINISH_MS) + 100,
    );
    return () => window.clearTimeout(timeout);
  }, [ready, reducedMotion]);

  if (ready && dismissed) return null;

  return (
    <div
      className="aura-startup aura-startup-overlay"
      data-state={ready ? "ready" : "loading"}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onAnimationEnd={(event) => {
        if (
          ready &&
          event.target === event.currentTarget &&
          event.animationName === "aura-startup-dismiss"
        ) {
          setDismissed(true);
        }
      }}
    >
      <div className="aura-startup-loading">
        <AuraLogo alt="Aura" className="aura-startup-logo" sizes="140px" />
        <div className="aura-startup-spinner">
          <span className="aura-startup-ripple" aria-hidden="true" />
          <span className="aura-startup-ripple aura-startup-ripple-echo" aria-hidden="true" />
          <div className="aura-startup-mascot">
            <WidgetUnlockMark />
          </div>
          <span className="aura-startup-sparks" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <span
                className="aura-startup-spark-orbit"
                key={index}
                style={{ "--spark-angle": `${index * 60 + 15}deg` } as CSSProperties}
              >
                <span className="aura-startup-spark" />
              </span>
            ))}
          </span>
          <span className="aura-startup-success" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" width="22" height="22">
              <path
                d="m6 12 4 4 8-8"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
        <div className="aura-startup-status">
          <p className="aura-startup-pending-label" aria-hidden={ready}>
            {label}
          </p>
          <p className="aura-startup-ready-label" aria-hidden={!ready}>
            {readyLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
