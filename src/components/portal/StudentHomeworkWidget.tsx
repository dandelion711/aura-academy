import { BookOpenCheck, ChevronRight, CircleAlert } from "lucide-react";
import { LoadingShine } from "@/components/ui/loading-shine";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { studentHomeworkSummary } from "@/lib/student-overview";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import "./student-homework-widget.css";

export function StudentHomeworkWidget({
  records,
  status,
  onClick,
}: {
  records: HomeworkRecord[];
  status: WidgetStatus;
  onClick: () => void;
}) {
  const { tr, count, number } = usePortalI18n();
  const summary = studentHomeworkSummary(records);
  const attention = summary.tone !== "neutral";
  return (
    <WidgetBoundary
      {...status}
      label="Homework"
      className={`portal-card portal-overview-widget portal-homework-widget rounded-[22px] p-5 text-left sm:p-6 ${status.ready ? `portal-card-hover cursor-pointer homework-${summary.tone}` : ""}`}
    >
      <OverviewWidgetMaterial />
      <button
        data-widget-open="homework"
        type="button"
        className="flex h-full w-full flex-col items-start text-left"
        onClick={onClick}
      >
        {attention && (
          <span className="portal-homework-glow" aria-hidden="true">
            <LoadingShine />
          </span>
        )}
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
        <p className="mt-1 text-xs text-slate-500">{count("records", summary.total)}</p>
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
            <p className="flex items-baseline justify-between gap-2 text-amber-700">
              <span>{tr("Below expectations")}</span>
              <span className="text-base font-semibold tabular-nums">{number(summary.poor)}</span>
            </p>
          )}
          {!attention && (
            <p className={summary.total ? "text-emerald-700" : "text-slate-500"}>
              {summary.total
                ? tr("All homework completed")
                : tr("No past lessons with homework yet")}
            </p>
          )}
        </div>
        <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
      </button>
    </WidgetBoundary>
  );
}
