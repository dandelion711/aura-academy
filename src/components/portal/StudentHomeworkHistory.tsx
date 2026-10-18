import { useState } from "react";
import { ArrowLeft, BookOpenCheck } from "lucide-react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { StatusMixChart, type StatusMixItem } from "./StatusMixChart";
import { statusMeta, formatLessonDate } from "./homework-shared";
import { Panel } from "./HomeworkPanel";

export function StudentHomeworkHistory({
  records,
  summaryRecords,
}: {
  records: HomeworkRecord[];
  summaryRecords: HomeworkRecord[];
}) {
  const { tr, intlLocale } = usePortalI18n();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const visible = [...records].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  const now = Date.now();
  const mix: StatusMixItem[] = [
    { status: "completed", label: tr("Completed"), color: "#52a982", count: 0 },
    { status: "incomplete", label: tr("Not completed"), color: "#ef4444", count: 0 },
    { status: "poor", label: tr("Completed poorly"), color: "#f59e0b", count: 0 },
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
  return (
    <>
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          {tr("Learning habits")}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          {tr("Homework history")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          {tr("Nothing to upload or hunt for. This is your lesson-by-lesson completion record.")}
        </p>
      </div>
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Panel>
          <p className="mb-1 text-sm font-semibold">{tr("Homework calendar")}</p>
          <p className="mb-5 text-xs text-slate-400">
            {tr("Select a lesson day to review homework across every subject.")}
          </p>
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
          {selectedDate ? (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  aria-label={tr("Back to homework summary")}
                  title={tr("Back to homework summary")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div>
                  <p className="font-serif text-xl text-slate-900">
                    {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(intlLocale, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {selectedRecords.length} {tr("subject")}
                    {selectedRecords.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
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
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{tr("Homework mix")}</p>
              <p className="mt-1 text-xs text-slate-400">
                {tr("Homework states across past lessons with homework.")}
              </p>
              <StatusMixChart
                items={mix}
                totalLabel={tr("Lessons")}
                ariaLabel={tr("Homework mix: {value0}", {
                  value0: mix.map((item) => `${item.count} ${item.label}`).join(", "),
                })}
                emptyMessage={tr("No past lessons with homework yet")}
              />
            </>
          )}
        </Panel>
      </div>
      <ExpandableDataSection
        title={tr("Recent lessons")}
        description={tr("Homework completion history")}
        total={visible.length}
        initialCount={5}
        renderContent={(visibleCount) => (
          <div>
            {visible.slice(0, visibleCount).map((record) => {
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
