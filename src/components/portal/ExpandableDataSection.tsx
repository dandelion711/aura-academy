import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { GlassButton } from "@/components/ui/portal-glass";
import { useRecordReveal } from "@/hooks/use-record-reveal";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { ChevronDown, Database, LoaderCircle, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStudentGlass } from "./StudentPortalShared";

export function ExpandableDataSection({
  title,
  description,
  total,
  initialCount = 5,
  pageSize = 5,
  emptyLabel = "No records yet",
  emptyContent,
  controls,
  renderContent,
  className = "",
  defaultOpen = false,
  icon: Icon = Database,
}: {
  title: string;
  description?: string;
  total: number;
  initialCount?: number;
  pageSize?: number;
  emptyLabel?: string;
  emptyContent?: ReactNode;
  controls?: ReactNode;
  renderContent: (visibleCount: number) => ReactNode;
  className?: string;
  defaultOpen?: boolean;
  icon?: LucideIcon;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(defaultOpen);
  const [visibleCount, setVisibleCount] = useState(initialCount);
  const shown = Math.min(visibleCount, total);
  const records = useRef<HTMLDivElement>(null);
  const reveal = useRecordReveal(records);

  useEffect(() => setVisibleCount(initialCount), [initialCount, total]);

  return (
    <Collapsible
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setVisibleCount(initialCount);
      }}
      className={`portal-card overflow-hidden rounded-[26px] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            onClick={(event) => {
              if (!open && event.detail > 0) reveal("all");
            }}
            className="group flex min-w-0 flex-1 items-center gap-4 text-left"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-800">{title}</span>
              {description && (
                <span className="mt-1 block text-xs text-slate-400">{description}</span>
              )}
            </span>
            {(!open || !controls) && (
              <>
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-slate-500">
                  {total}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                />
              </>
            )}
          </button>
        </CollapsibleTrigger>
        {open && controls && (
          <div className="flex max-w-full flex-wrap items-center gap-3">
            {controls}
            <CollapsibleTrigger asChild>
              <button
                type="button"
                aria-label={tr("Close")}
                className="inline-flex min-h-0 items-center gap-2 rounded-full px-1.5 py-1 text-slate-500 hover:text-slate-800"
              >
                <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-slate-500">
                  {total}
                </span>
                <ChevronDown className="h-4 w-4 rotate-180 text-slate-400 transition-transform motion-reduce:transition-none" />
              </button>
            </CollapsibleTrigger>
          </div>
        )}
      </div>
      <CollapsibleContent>
        {open && (
          <div ref={records} className="border-t border-slate-100 px-5 pb-5 sm:px-6 sm:pb-6">
            {total ? (
              <>
                <div className="pt-2">{renderContent(shown)}</div>
                {shown < total && (
                  <div className="border-t border-slate-100 pt-4 text-center">
                    {glass ? (
                      <GlassButton
                        type="button"
                        variant="glass"
                        size="md"
                        icon={<LoaderCircle className="h-4 w-4" aria-hidden="true" />}
                        onClick={(event) => {
                          if (event.detail > 0) reveal("appended");
                          setVisibleCount((count) => Math.min(count + pageSize, total));
                        }}
                        className="portal-show-more-button"
                      >
                        {tr("Show {count} more", { count: total - shown })}
                      </GlassButton>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={(event) => {
                          if (event.detail > 0) reveal("appended");
                          setVisibleCount((count) => Math.min(count + pageSize, total));
                        }}
                        className="rounded-full bg-white/70"
                      >
                        <LoaderCircle className="mr-2 h-4 w-4" />{" "}
                        {tr("Show {count} more", { count: total - shown })}
                      </Button>
                    )}
                  </div>
                )}
              </>
            ) : (
              (emptyContent ?? (
                <p className="py-8 text-center text-sm text-slate-400">{tr(emptyLabel)}</p>
              ))
            )}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PaginatedDataSection({
  title,
  description,
  total,
  initialCount = 5,
  pageSize = 5,
  emptyLabel = "No records yet",
  controls,
  renderContent,
  className = "",
  icon: Icon = Database,
}: {
  title: string;
  description?: string;
  total: number;
  initialCount?: number;
  pageSize?: number;
  emptyLabel?: string;
  controls?: ReactNode;
  renderContent: (visibleCount: number) => ReactNode;
  className?: string;
  icon?: LucideIcon;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [visibleCount, setVisibleCount] = useState(initialCount);
  const shown = Math.min(visibleCount, total);
  const records = useRef<HTMLDivElement>(null);
  const reveal = useRecordReveal(records);

  useEffect(() => setVisibleCount(initialCount), [initialCount, total]);

  return (
    <section className={`portal-card overflow-hidden rounded-[26px] ${className}`}>
      <div className="flex w-full items-center gap-4 p-5 sm:p-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800">{title}</span>
          {description && <span className="mt-1 block text-xs text-slate-400">{description}</span>}
        </span>
        <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-slate-500">
          {total}
        </span>
      </div>
      <div ref={records} className="border-t border-slate-100 px-5 pb-5 sm:px-6 sm:pb-6">
        {controls && <div className="pt-4">{controls}</div>}
        {total ? (
          <>
            <div className={controls ? "pt-4" : "pt-2"}>{renderContent(shown)}</div>
            {shown < total && (
              <div className="border-t border-slate-100 pt-4 text-center">
                {glass ? (
                  <GlassButton
                    type="button"
                    variant="glass"
                    size="md"
                    icon={<LoaderCircle className="h-4 w-4" aria-hidden="true" />}
                    onClick={(event) => {
                      if (event.detail > 0) reveal("appended");
                      setVisibleCount((count) => Math.min(count + pageSize, total));
                    }}
                    className="portal-show-more-button"
                  >
                    {tr("Show {count} more", { count: total - shown })}
                  </GlassButton>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={(event) => {
                      if (event.detail > 0) reveal("appended");
                      setVisibleCount((count) => Math.min(count + pageSize, total));
                    }}
                    className="rounded-full bg-white/70"
                  >
                    <LoaderCircle className="mr-2 h-4 w-4" />{" "}
                    {tr("Show {count} more", { count: total - shown })}
                  </Button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="py-8 text-center text-sm text-slate-400">{tr(emptyLabel)}</p>
        )}
      </div>
    </section>
  );
}
