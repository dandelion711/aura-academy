import { BookOpenCheck, ChevronRight, CircleAlert } from "lucide-react";
import { GlassContextMenu } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { studentHomeworkOverview } from "@/lib/student-overview";
import { AttentionStatusChips, MetricRing } from "./StudentOverviewVisuals";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { formatDate, useStudentGlass, type TileContextMenuConfig } from "./StudentPortalShared";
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
  const { tr, count, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const summary = studentHomeworkOverview(records);
  const attention = summary.tone !== "neutral";
  const ringAriaLabel =
    summary.rate !== null ? `${tr("Homework")} ${summary.rate}%` : tr("Homework");
  const launcher = (
    <button
      data-widget-open="homework"
      type="button"
      className="flex h-full w-full flex-col items-start text-left"
      onClick={onClick}
    >
      <div className="flex w-full items-center gap-2.5 pr-6">
        <span
          className={`portal-tile-icon ${summary.tone === "red" ? "bg-red-50 text-red-700" : summary.tone === "yellow" ? "bg-amber-50 text-amber-700" : "bg-violet-50 text-violet-700"}`}
        >
          {attention ? (
            <CircleAlert aria-hidden="true" className="h-5 w-5" />
          ) : (
            <BookOpenCheck aria-hidden="true" className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">{tr("Homework")}</p>
          {summary.total > 0 && (
            <p className="truncate text-xs text-slate-500">{count("lessons", summary.total)}</p>
          )}
        </div>
      </div>
      <div className="my-4 flex w-full justify-center">
        <MetricRing
          size={84}
          strokeWidth={8}
          segments={[
            { key: "completed", value: summary.completed, color: "#10b981" },
            { key: "poor", value: summary.poor, color: "#f59e0b" },
            { key: "incomplete", value: summary.incomplete, color: "#ef4444" },
          ]}
          percent={summary.rate}
          locale={intlLocale}
          ariaLabel={ringAriaLabel}
        />
      </div>
      <AttentionStatusChips
        className="mt-auto w-full"
        state={
          summary.total === 0
            ? "empty"
            : summary.incomplete === 0 && summary.poor === 0
              ? "healthy"
              : "attention"
        }
        emptyLabel={tr("No homework yet")}
        healthyLabel={tr("All completed")}
        items={summary.attentionItems.map((item) => {
          const dateLabel = formatDate(intlLocale, item.startsAt, {
            month: "short",
            day: "numeric",
          });
          const statusLabel = item.status === "incomplete" ? tr("Not completed") : tr("Needs work");
          return {
            id: item.lessonId,
            dateLabel,
            tone: item.status === "incomplete" ? "red" : "amber",
            icon: item.status,
            ariaLabel: `${statusLabel} · ${dateLabel}`,
          };
        })}
        overflowLabel={
          summary.attentionItems.length > 3
            ? tr("+{value0}", { value0: summary.attentionItems.length - 3 })
            : undefined
        }
      />
      <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
    </button>
  );
  const attentionGlow =
    status.ready && summary.tone !== "neutral"
      ? summary.tone === "red"
        ? "red"
        : "amber"
      : undefined;
  return (
    <WidgetBoundary
      {...status}
      label="Homework"
      attentionGlow={attentionGlow}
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
