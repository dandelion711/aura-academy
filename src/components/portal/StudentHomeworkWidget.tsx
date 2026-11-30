import { BookOpenCheck, ChevronRight, CircleAlert } from "lucide-react";
import { GlassContextMenu } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { studentHomeworkSummary } from "@/lib/student-overview";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { useStudentGlass, type TileContextMenuConfig } from "./StudentPortalShared";
import "./student-homework-widget.css";

export function StudentHomeworkWidget({
  records,
  status,
  onClick,
  contextMenu,
}: {
  records: HomeworkRecord[];
  status: WidgetStatus;
  onClick: () => void;
  contextMenu?: TileContextMenuConfig;
}) {
  const { tr, count, number } = usePortalI18n();
  const glass = useStudentGlass();
  const summary = studentHomeworkSummary(records);
  const attention = summary.tone !== "neutral";
  const launcher = (
    <button
      data-widget-open="homework"
      type="button"
      className="flex h-full w-full flex-col items-start text-left"
      onClick={onClick}
    >
      <span
        className={`portal-tile-icon ${summary.tone === "red" ? "bg-red-50 text-red-700" : summary.tone === "yellow" ? "bg-amber-50 text-amber-700" : "bg-violet-50 text-violet-700"}`}
      >
        {attention ? (
          <CircleAlert aria-hidden="true" className="h-5 w-5" />
        ) : (
          <BookOpenCheck aria-hidden="true" className="h-5 w-5" />
        )}
      </span>
      <p className="mt-7 text-sm font-semibold text-slate-800">{tr("Homework")}</p>
      <p className="mt-1 text-xs text-slate-500">{count("lessons", summary.total)}</p>
      <div className="mt-4 w-full space-y-2 text-xs font-medium">
        {summary.incomplete > 0 && (
          <p className="flex items-baseline justify-between gap-2 text-red-700">
            <span>{tr("Not completed")}</span>
            <span className="text-base font-semibold tabular-nums">
              {number(summary.incomplete)}
            </span>
          </p>
        )}
        {summary.poor > 0 && (
          <p className="flex items-baseline justify-between gap-2 text-amber-800">
            <span>{tr("Needs work")}</span>
            <span className="text-base font-semibold tabular-nums">{number(summary.poor)}</span>
          </p>
        )}
        {!attention && (
          <p className={summary.total ? "text-emerald-800" : "text-slate-500"}>
            {summary.total ? tr("All homework completed") : tr("No past lessons with homework yet")}
          </p>
        )}
      </div>
      <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
    </button>
  );
  return (
    <WidgetBoundary
      {...status}
      label="Homework"
      className={`portal-card portal-overview-widget portal-homework-widget rounded-[22px] p-5 text-left sm:p-6 ${status.ready ? `portal-card-hover cursor-pointer homework-${summary.tone}` : ""}`}
    >
      <OverviewWidgetMaterial />
      {glass && contextMenu && contextMenu.items.length > 0 ? (
        <GlassContextMenu
          items={contextMenu.items}
          aria-label={contextMenu.label}
          className="portal-tile-context-area"
        >
          {launcher}
        </GlassContextMenu>
      ) : (
        launcher
      )}
    </WidgetBoundary>
  );
}
