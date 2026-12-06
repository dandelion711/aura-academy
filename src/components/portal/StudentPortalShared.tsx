import { GlassContextMenu } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { formatDisplayDate } from "@/lib/date-time";
import type { MenuEntry } from "glisse";
import { ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";

export type TileContextMenuConfig = {
  label: string;
  items: MenuEntry[];
};

export function usePortalGlass(): boolean {
  const { user } = useAuth();
  const appearance = usePortalAppearance();
  return Boolean(user) && appearance === "glass";
}

export function useStudentGlass(): boolean {
  return usePortalGlass();
}

export function useCompactViewport(breakpoint = 1024): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [breakpoint]);
  return compact;
}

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
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-700">{eyebrow}</p>
      <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-slate-900 sm:text-4xl">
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
  contextMenu,
}: {
  status?: WidgetStatus;
  label?: string;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
  contextMenu?: TileContextMenuConfig;
}) {
  const glass = useStudentGlass();
  const classes = `portal-card rounded-[22px] p-5 text-left sm:p-6 ${onClick && (!status || status.ready) ? "portal-card-hover cursor-pointer" : ""} ${className}`;
  if (status) {
    const content = onClick ? (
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
    );
    return (
      <WidgetBoundary {...status} label={label} className={`portal-overview-widget ${classes}`}>
        <OverviewWidgetMaterial />
        {glass && contextMenu && contextMenu.items.length > 0 ? (
          <GlassContextMenu
            items={contextMenu.items}
            aria-label={contextMenu.label}
            className="portal-tile-context-area"
          >
            {content}
          </GlassContextMenu>
        ) : (
          content
        )}
      </WidgetBoundary>
    );
  }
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
