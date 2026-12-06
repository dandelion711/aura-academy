import type { ReactNode } from "react";
import { useWidgetResize } from "@/hooks/use-widget-resize";
import { useWidgetReveal } from "@/hooks/use-widget-reveal";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { PortalErrorMessage } from "./PortalErrorMessage";
import { WidgetPreview } from "./WidgetPreview";

export type WidgetStatus = { ready: boolean; error?: string; onRetry?: () => void };

/** Never mount incomplete data or delay interaction to finish a decorative animation. */
export function WidgetBoundary({
  ready,
  error,
  onRetry,
  label,
  attentionGlow,
  children,
  className = "",
}: WidgetStatus & {
  label: string;
  attentionGlow?: "amber" | "red";
  children?: ReactNode;
  className?: string;
}) {
  const { tr } = usePortalI18n();
  const shell = useWidgetResize(ready);
  const showCover = useWidgetReveal(shell, ready);
  return (
    <div
      ref={shell}
      className={`widget-boundary ${className}`}
      data-motion-enter={className.split(/\s+/).includes("portal-card") ? "" : undefined}
      data-attention-glow={attentionGlow}
      data-ready={ready}
      data-failed={Boolean(error && !ready)}
      aria-busy={!ready && !error}
    >
      <div className="widget-content" hidden={!ready}>
        {ready ? children : null}
      </div>
      {showCover && (
        <div className="widget-cover" aria-hidden={ready || undefined}>
          {(!error || ready) && <WidgetPreview label={label} />}
          <div className="widget-cover-frost" aria-hidden="true" />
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
              <span className="widget-loading-ring" aria-hidden="true" />
              <span className="sr-only">{tr("Loading {section}…", { section: tr(label) })}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
