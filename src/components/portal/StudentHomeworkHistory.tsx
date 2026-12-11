import { GlassButton, GlassSegmentedControl, GlassSheet } from "@/components/ui/portal-glass";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { ArrowLeft, BookOpenCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { formatLessonDate, statusMeta } from "./homework-shared";
import { Panel } from "./HomeworkPanel";
import { StatusMixChart, type StatusMixItem } from "./StatusMixChart";
import { Header, useCompactViewport, useStudentGlass } from "./StudentPortalShared";

type HomeworkFilter = "all" | "attention" | "completed";

export function StudentHomeworkHistory({
  records,
  summaryRecords,
}: {
  records: HomeworkRecord[];
  summaryRecords: HomeworkRecord[];
}) {
  const { tr, intlLocale, count } = usePortalI18n();
  const { location } = usePortalLocation();
  const glass = useStudentGlass();
  const compact = useCompactViewport();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [filter, setFilter] = useState<HomeworkFilter>("all");
  const appliedLessonRef = useRef<string | null>(null);
  const targetLesson = location.lesson;
  const matchedLessonDate = useMemo(() => {
    if (!targetLesson) return null;
    const match = records.find((record) => record.lessonId === targetLesson);
    if (match) return localDateKey(match.startsAt);
    if (location.lesson_starts_at && Number.isFinite(Date.parse(location.lesson_starts_at)))
      return localDateKey(location.lesson_starts_at);
    return null;
  }, [targetLesson, location.lesson_starts_at, records]);

  useEffect(() => {
    if (!targetLesson) {
      appliedLessonRef.current = null;
      return;
    }
    if (!matchedLessonDate || appliedLessonRef.current === targetLesson) return;
    appliedLessonRef.current = targetLesson;
    setSelectedDate(matchedLessonDate);
  }, [targetLesson, matchedLessonDate]);
  const visible = [...records].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  const now = Date.now();
  const mix: StatusMixItem[] = [
    { status: "completed", label: tr("Completed"), color: "#52a982", count: 0 },
    { status: "incomplete", label: tr("Not completed"), color: "#ef4444", count: 0 },
    { status: "poor", label: tr("Needs work"), color: "#f59e0b", count: 0 },
  ];
  for (const record of summaryRecords) {
    if (Date.parse(record.startsAt) > now || record.status === "not_assigned") continue;
    const item = mix.find((item) => item.status === record.status);
    if (item) item.count += 1;
  }
  const selectedRecords = selectedDate
    ? visible
        .filter((record) => localDateKey(record.startsAt) === selectedDate)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    : [];
  const selectedDateTitle = selectedDate
    ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString(intlLocale, {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : "";
  const useMobileSheet = glass && compact;
  const filteredVisible =
    !glass || filter === "all"
      ? visible
      : visible.filter((record) => {
          if (Date.parse(record.startsAt) > now) return false;
          if (filter === "attention") {
            return record.status === "incomplete" || record.status === "poor";
          }
          return record.status === "completed";
        });
  const emptyLabel =
    glass && visible.length > 0
      ? filter === "attention"
        ? "No homework needs attention"
        : filter === "completed"
          ? "No completed homework yet"
          : "No records yet"
      : "No records yet";

  const renderSelectedDayList = () => (
    <div className="mt-5 divide-y divide-slate-100">
      {selectedRecords.map((record) => {
        const meta =
          Date.parse(record.startsAt) > Date.now()
            ? {
                label: tr("Scheduled"),
                icon: BookOpenCheck,
                style: "bg-sky-50 text-sky-700",
              }
            : statusMeta[record.status];
        return (
          <div
            key={record.id}
            className="flex items-start justify-between gap-4 py-4 first:pt-1 last:pb-0"
          >
            <div>
              <p className="text-sm font-semibold text-slate-800">{record.subjectName}</p>
              <p className="mt-1 text-xs text-slate-400">
                {new Date(record.startsAt).toLocaleTimeString(intlLocale, {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                <span aria-hidden="true"> · </span>
                {record.className}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold ${meta.style}`}
            >
              {tr(meta.label)}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <Header
        eyebrow={tr("Learning habits")}
        title={tr("Homework history")}
        body={tr("Your homework status for each lesson — nothing to upload here.")}
      />
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Panel>
          <p className="mb-5 text-sm font-semibold">{tr("Homework calendar")}</p>
          <AttendanceCalendar
            mode="homework"
            selectedDate={selectedDate}
            onDateSelect={setSelectedDate}
            entries={visible.map((record) => ({
              date: record.startsAt,
              status:
                Date.parse(record.startsAt) > Date.now()
                  ? "scheduled"
                  : record.status === "not_assigned"
                    ? "neutral"
                    : record.status === "incomplete" || record.status === "poor"
                      ? "incomplete"
                      : "complete",
              label: `${record.subjectName} · ${
                Date.parse(record.startsAt) > Date.now()
                  ? tr("Scheduled")
                  : tr(statusMeta[record.status].label)
              }`,
            }))}
          />
        </Panel>
        <Panel>
          {selectedDate && !useMobileSheet ? (
            <>
              <div className="flex items-center gap-3">
                {glass ? (
                  <GlassButton
                    type="button"
                    size="sm"
                    icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setSelectedDate(null)}
                    aria-label={tr("Back to homework summary")}
                    title={tr("Back to homework summary")}
                    className="aura-glass-icon portal-day-back"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    aria-label={tr("Back to homework summary")}
                    title={tr("Back to homework summary")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <div>
                  <p className="font-serif text-xl text-slate-900">{selectedDateTitle}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {count("subjects", selectedRecords.length)}
                  </p>
                </div>
              </div>
              {renderSelectedDayList()}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{tr("Homework breakdown")}</p>
              <StatusMixChart
                items={mix}
                totalLabel={tr("Lessons")}
                ariaLabel={tr("Homework breakdown: {value0}", {
                  value0: mix.map((item) => `${item.count} ${item.label}`).join(", "),
                })}
                emptyMessage={tr("No past lessons with homework yet")}
              />
            </>
          )}
        </Panel>
      </div>
      {useMobileSheet && (
        <GlassSheet
          open={Boolean(selectedDate)}
          onOpenChange={(open) => {
            if (!open) setSelectedDate(null);
          }}
          handle
          closeButton
          dismissible
          title={selectedDateTitle}
          className="portal-day-sheet"
        >
          <p className="text-xs text-slate-500">{count("subjects", selectedRecords.length)}</p>
          {renderSelectedDayList()}
        </GlassSheet>
      )}
      <ExpandableDataSection
        title={tr("Recent lessons")}
        icon={BookOpenCheck}
        defaultOpen
        total={filteredVisible.length}
        initialCount={5}
        emptyLabel={emptyLabel}
        controls={
          glass && visible.length > 0 ? (
            <div className="portal-filter-bar">
              <GlassSegmentedControl
                size="sm"
                aria-label={tr("Filter homework")}
                value={filter}
                onValueChange={(value) => setFilter(value as HomeworkFilter)}
                items={[
                  { value: "all", label: tr("All") },
                  { value: "attention", label: tr("Needs attention") },
                  { value: "completed", label: tr("Completed") },
                ]}
                className="portal-segmented-filter"
              />
            </div>
          ) : undefined
        }
        renderContent={(visibleCount) => (
          <div>
            {filteredVisible.slice(0, visibleCount).map((record) => {
              const meta =
                Date.parse(record.startsAt) > Date.now()
                  ? { label: tr("Scheduled"), icon: BookOpenCheck, style: "bg-sky-50 text-sky-700" }
                  : statusMeta[record.status];
              const Icon = meta.icon;
              return (
                <div
                  data-record-reveal
                  key={record.id}
                  className="flex items-center gap-4 border-b border-slate-100 py-4 last:border-0"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.style}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{record.className}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {tr(formatLessonDate(intlLocale, record.startsAt))}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-semibold ${meta.style}`}
                  >
                    {tr(meta.label)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      />
    </>
  );
}
