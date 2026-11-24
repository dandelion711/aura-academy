import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { AuraLogo } from "@/components/AuraLogo";
import { WidgetUnlockMark } from "@/components/ui/widget-unlock-mark";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useLocale } from "@/i18n/LocaleProvider";
import { shellMessages } from "@/i18n/shell-messages";
import {
  STARTUP_FADE_MS,
  STARTUP_FINISH_MS,
  STARTUP_QUICK_EXIT_MS,
  STARTUP_REVEAL_THRESHOLD_MS,
} from "@/lib/startup-motion";

type PortalStartupProps = {
  label?: string;
  readyLabel?: string;
  ready?: boolean;
  initialLoad?: boolean;
};

// Matching path commands let CSS interpolate a circular hole in the backdrop.
function irisPath(width: number, height: number, x: number, y: number, radius: number) {
  return `path(evenodd, "M 0 0 H ${width} V ${height} H 0 Z
    M ${x + radius} ${y}
    A ${radius} ${radius} 0 1 0 ${x - radius} ${y}
    A ${radius} ${radius} 0 1 0 ${x + radius} ${y} Z")`.replace(/\s+/g, " ");
}

/** Keep one loader through authentication, then finish over the mounted dashboard. */
export function PortalStartup({
  label,
  readyLabel,
  ready = false,
  initialLoad = false,
}: PortalStartupProps) {
  const { locale } = useLocale();
  const welcomeLetters = Array.from(shellMessages["Welcome to"][locale]);
  const welcomeStaggerMs = 315 / Math.max(1, welcomeLetters.length - 1);
  const [dismissed, setDismissed] = useState(false);
  const [exitMode, setExitMode] = useState<"reveal" | "quick" | "fade" | null>(null);
  const reducedMotion = useReducedMotion();
  const overlayRef = useRef<HTMLDivElement>(null);
  const spinnerRef = useRef<HTMLDivElement>(null);
  const startedAtRef = useRef<number | null>(null);
  const wasReadyRef = useRef(false);
  const wasResetRef = useRef(false);
  const exitDurationMs =
    reducedMotion || exitMode === "fade"
      ? STARTUP_FADE_MS
      : exitMode === "quick"
        ? STARTUP_QUICK_EXIT_MS
        : STARTUP_FINISH_MS;

  useLayoutEffect(() => {
    if (!ready) {
      if (wasReadyRef.current) wasResetRef.current = true;
      if (startedAtRef.current === null || wasReadyRef.current) {
        startedAtRef.current = performance.now();
      }
      wasReadyRef.current = false;
      setDismissed(false);
      setExitMode((current) => (current === null ? current : null));
      return;
    }

    wasReadyRef.current = true;
    let nextMode = exitMode;
    if (!nextMode) {
      const firstPaint =
        initialLoad && !wasResetRef.current
          ? performance.getEntriesByName?.("first-paint")?.[0]?.startTime
          : undefined;
      const start = firstPaint ?? startedAtRef.current ?? performance.now();
      const elapsed = Math.max(0, performance.now() - start);
      nextMode = reducedMotion
        ? "fade"
        : elapsed < STARTUP_REVEAL_THRESHOLD_MS
          ? "quick"
          : "reveal";
      setExitMode(nextMode);
    }

    if (dismissed || reducedMotion || nextMode !== "reveal") return;
    const overlay = overlayRef.current;
    const spinner = spinnerRef.current;
    if (!overlay || !spinner) return;
    const copyLayers = overlay.querySelectorAll<HTMLElement>(
      ".aura-startup-welcome, .aura-startup-logo, .aura-startup-status",
    );

    const measure = () => {
      const bounds = overlay.getBoundingClientRect();
      const mascot = spinner.getBoundingClientRect();
      const x = mascot.left + mascot.width / 2 - bounds.left;
      const y = mascot.top + mascot.height / 2 - bounds.top;
      const radius = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y)) + 32;

      // Measure the actual icon, including logo/text height and mobile viewport changes.
      overlay.style.setProperty(
        "--startup-iris-closed",
        irisPath(bounds.width, bounds.height, x, y, 0.5),
      );
      overlay.style.setProperty(
        "--startup-iris-open",
        irisPath(bounds.width, bounds.height, x, y, radius),
      );
      overlay.style.setProperty("--startup-iris-x", `${x}px`);
      overlay.style.setProperty("--startup-iris-y", `${y}px`);
      overlay.style.setProperty("--startup-iris-size", `${radius * 2}px`);
      overlay.style.setProperty("--startup-iris-scale", `${0.5 / radius}`);

      // The copy shares the backdrop's opening, in each element's local coordinates.
      // Keep the mascot outside these masks so its takeoff can finish independently.
      for (const layer of copyLayers) {
        const copy = layer.getBoundingClientRect();
        const copyX = mascot.left + mascot.width / 2 - copy.left;
        const copyY = mascot.top + mascot.height / 2 - copy.top;
        layer.style.setProperty(
          "--startup-iris-closed",
          irisPath(copy.width, copy.height, copyX, copyY, 0.5),
        );
        layer.style.setProperty(
          "--startup-iris-open",
          irisPath(copy.width, copy.height, copyX, copyY, radius),
        );
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(overlay);
    if (spinner.parentElement) observer.observe(spinner.parentElement);
    return () => observer.disconnect();
  }, [ready, exitMode, dismissed, reducedMotion, initialLoad]);

  useEffect(() => {
    if (!ready || !exitMode || dismissed) return;

    // Also release the overlay if animationend is suppressed or interrupted.
    const timeout = window.setTimeout(() => setDismissed(true), exitDurationMs + 100);
    return () => window.clearTimeout(timeout);
  }, [ready, exitMode, dismissed, exitDurationMs]);

  if (ready && dismissed) return null;

  const settledReady = ready && exitMode !== null;

  return (
    <div
      ref={overlayRef}
      className="aura-startup aura-startup-overlay"
      data-state={settledReady ? "ready" : "loading"}
      data-exit={settledReady ? exitMode : undefined}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onAnimationEnd={(event) => {
        if (
          settledReady &&
          event.target === event.currentTarget &&
          (event.animationName === "aura-startup-dismiss" ||
            event.animationName === "aura-startup-quick-dismiss")
        ) {
          setDismissed(true);
        }
      }}
    >
      <div className="aura-startup-backdrop" aria-hidden="true" />
      <span className="aura-startup-iris-depth" aria-hidden="true" />
      <span className="aura-startup-iris-rim" aria-hidden="true" />
      <span className="aura-startup-iris-rim aura-startup-iris-echo" aria-hidden="true" />
      <div className="aura-startup-loading">
        <div className="aura-startup-welcome" lang={locale} aria-hidden="true">
          {welcomeLetters.map((letter, index) => (
            <span
              className="aura-startup-welcome-letter"
              key={`${locale}-${index}`}
              style={{ "--welcome-delay": `${index * welcomeStaggerMs}ms` } as CSSProperties}
            >
              <span className="aura-startup-welcome-fog">{letter}</span>
              <span className="aura-startup-welcome-ink">{letter}</span>
            </span>
          ))}
        </div>
        <AuraLogo alt="Aura" className="aura-startup-logo" sizes="140px" />
        <div ref={spinnerRef} className="aura-startup-spinner">
          <span className="aura-startup-shadow" aria-hidden="true" />
          <span className="aura-startup-ripple" aria-hidden="true" />
          <span className="aura-startup-ripple aura-startup-ripple-echo" aria-hidden="true" />
          <div className="aura-startup-leap">
            <div className="aura-startup-mascot">
              <WidgetUnlockMark />
            </div>
            <span className="aura-startup-vanish-flash" aria-hidden="true" />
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
          </div>
        </div>
        <div className="aura-startup-status">
          <p className="aura-startup-pending-label" aria-hidden={settledReady}>
            {label ?? shellMessages["Opening your learning center…"][locale]}
          </p>
          <p className="aura-startup-ready-label" aria-hidden={!settledReady}>
            {readyLabel ?? shellMessages["Your learning center is open"][locale]}
          </p>
        </div>
      </div>
    </div>
  );
}
