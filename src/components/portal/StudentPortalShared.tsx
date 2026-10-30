import { formatDisplayDate } from "@/lib/date-time";
import { ChevronRight } from "lucide-react";
import { type ReactNode } from "react";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
export function Header({
  eyebrow,
  title,
  body,
  actions,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  actions?: ReactNode;
}) {
  const heading = (
    <div data-motion-enter className="portal-page-heading mb-7">
      <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h1>
      {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
    </div>
  );
  return actions ? (
    <div className="student-page-heading">
      {heading}
      {actions}
    </div>
  ) : (
    heading
  );
}

export function Tile({
  className = "",
  onClick,
  children,
  status,
  label = "Overview",
}: {
  status?: WidgetStatus;
  label?: string;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const classes = `portal-card rounded-[22px] p-5 text-left sm:p-6 ${onClick && (!status || status.ready) ? "portal-card-hover cursor-pointer" : ""} ${className}`;
  if (status)
    return (
      <WidgetBoundary {...status} label={label} className={`portal-overview-widget ${classes}`}>
        <OverviewWidgetMaterial />
        {onClick ? (
          <button
            data-widget-open={label}
            type="button"
            className="block h-full w-full text-left"
            onClick={onClick}
          >
            {children}
            <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
          </button>
        ) : (
          children
        )}
      </WidgetBoundary>
    );
  return onClick ? (
    <button
      data-widget-open={label}
      data-motion-enter
      type="button"
      className={classes}
      onClick={onClick}
    >
      {children}
      <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
    </button>
  ) : (
    <div data-motion-enter className={classes}>
      {children}
    </div>
  );
}

export function formatDate(
  intlLocale: string,
  value: string,
  options?: Intl.DateTimeFormatOptions,
) {
  return formatDisplayDate(value, intlLocale, options);
}
