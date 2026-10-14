import type { ReactNode } from "react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { PortalErrorMessage } from "./PortalErrorMessage";

export type WidgetStatus = { ready: boolean; error?: string; onRetry?: () => void };

import { WidgetUnlockMark } from "@/components/ui/widget-unlock-mark";

/** Never mount incomplete data or delay interaction to finish a decorative animation. */
export function WidgetBoundary({
  ready,
  error,
  onRetry,
  label,
  children,
  className = "",
}: WidgetStatus & { label: string; children?: ReactNode; className?: string }) {
  const { tr } = usePortalI18n();
  return (
    <div
      className={`widget-boundary ${className}`}
      data-ready={ready}
      data-failed={Boolean(error && !ready)}
      aria-busy={!ready && !error}
    >
      {ready && <div className="widget-content">{children}</div>}
      <div className="widget-cover" aria-hidden={ready || undefined}>
        <p className="widget-cover-label">{tr(label)}</p>
        {error && !ready ? (
          <div className="widget-load-error">
            <div role="alert">
              <PortalErrorMessage
                error={error}
                fallback="Could not load this section. Try again."
              />
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 min-h-11 rounded-full border border-current/20 px-5 text-sm font-medium"
              >
                {tr("Try again")}
              </button>
            )}
          </div>
        ) : (
          <div className="widget-loading-status" role={ready ? undefined : "status"}>
            <WidgetUnlockMark complete={ready} />
            <span className="sr-only">{tr("Loading {section}…", { section: tr(label) })}</span>
          </div>
        )}
      </div>
    </div>
  );
}
