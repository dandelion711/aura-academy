import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import { calendarMonthDays } from "@/lib/date-time";
import type { AttendanceStatus } from "@/lib/portal-data";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useStudentGlass } from "./StudentPortalShared";

export type CalendarAttendanceStatus =
  | AttendanceStatus
  | "scheduled"
  | "cancelled"
  | "complete"
  | "incomplete"
  | "neutral"
  | "covered"
  | "partial"
  | "uncovered";

export type CalendarAttendanceEntry = {
  date: string;
  status: CalendarAttendanceStatus;
  label?: string;
};

const statusTone: Record<CalendarAttendanceStatus, string> = {
  scheduled: "border border-sky-200 bg-sky-50 text-sky-700",
  cancelled: "border border-slate-400/50 bg-slate-500 text-white",
  present: "border border-emerald-200/80 bg-emerald-100 text-emerald-900",
  late: "border border-amber-200/80 bg-amber-100 text-amber-900",
  absent: "border border-red-200/80 bg-red-100 text-red-900",
  excused: "border border-sky-200/80 bg-sky-100 text-sky-900",
  complete: "border border-emerald-200/80 bg-emerald-100 text-emerald-900",
  incomplete: "border border-amber-200/80 bg-amber-100 text-amber-900",
  neutral: "border border-slate-300/70 bg-slate-100 text-slate-700",
  covered: "border border-emerald-200/80 bg-emerald-100 text-emerald-900",
  partial: "border border-amber-200/80 bg-amber-100 text-amber-900",
  uncovered: "border border-slate-300/70 bg-slate-100 text-slate-700",
};

const statusMark: Record<CalendarAttendanceStatus, string> = {
  present: "✓",
  complete: "✓",
  covered: "✓",
  late: "!",
  incomplete: "!",
  partial: "!",
  absent: "×",
  cancelled: "×",
  excused: "–",
  neutral: "–",
  uncovered: "–",
  scheduled: "○",
};

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function entryKey(value: string) {
  return localDateKey(value);
}

function dateFromKey(value: string) {
  const [year, month, day] = entryKey(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const legendLabel: Record<CalendarAttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
  scheduled: "Scheduled",
  cancelled: "Cancelled",
  complete: "Complete",
  incomplete: "Needs marking",
  neutral: "No homework",
  covered: "Covered",
  partial: "Partial",
  uncovered: "Uncovered",
};

export function AttendanceCalendar({
  entries,
  mode = "student",
  onDateSelect,
  selectedDate,
}: {
  entries: CalendarAttendanceEntry[];
  mode?: "student" | "teacher" | "homework" | "billing";
  onDateSelect?: (date: string) => void;
  selectedDate?: string | null;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const now = new Date();
  const currentMonthKey = dateKey(now).slice(0, 7);
  const nextEntry = [...entries]
    .filter((entry) => Date.parse(entry.date) >= now.getTime())
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const initialMonth = entries.some((entry) => entryKey(entry.date).startsWith(currentMonthKey))
    ? now
    : nextEntry
      ? dateFromKey(nextEntry.date)
      : entries.length
        ? dateFromKey(entries[0].date)
        : now;
  const [month, setMonth] = useState(
    new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1),
  );
  useEffect(() => {
    if (!selectedDate) return;
    const target = dateFromKey(selectedDate);
    if (Number.isNaN(target.getTime())) return;
    setMonth((current) =>
      current.getFullYear() === target.getFullYear() && current.getMonth() === target.getMonth()
        ? current
        : new Date(target.getFullYear(), target.getMonth(), 1),
    );
  }, [selectedDate]);
  const entriesByDate = useMemo(() => {
    const result = new Map<string, CalendarAttendanceEntry[]>();
    for (const entry of entries) {
      const key = entryKey(entry.date);
      let list = result.get(key);
      if (!list) {
        list = [];
        result.set(key, list);
      }
      list.push(entry);
    }
    return result;
  }, [entries]);
  const days = calendarMonthDays(month);
  const legend =
    mode === "student"
      ? (["present", "late", "absent", "excused", "scheduled"] as CalendarAttendanceStatus[])
      : mode === "billing"
        ? (["covered", "partial", "uncovered"] as CalendarAttendanceStatus[])
        : mode === "homework"
          ? (["complete", "incomplete", "neutral", "scheduled"] as CalendarAttendanceStatus[])
          : (["complete", "incomplete", "scheduled"] as CalendarAttendanceStatus[]);
  const goPrevMonth = () => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  const goNextMonth = () => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));
  const goToday = () => {
    const today = new Date();
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    const todayKey = dateKey(today);
    if (entriesByDate.has(todayKey)) onDateSelect?.(todayKey);
  };

  return (
    <div className="portal-calendar">
      <div className="portal-calendar-header mb-5">
        <p className="min-w-0 font-serif text-xl text-slate-900">
          {month.toLocaleDateString(intlLocale, { month: "long", year: "numeric" })}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {glass ? (
            <>
              <GlassButton
                type="button"
                size="sm"
                icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
                aria-label={tr("Previous month")}
                onClick={goPrevMonth}
                className="aura-glass-icon aura-calendar-nav"
              />
              <GlassButton
                type="button"
                size="sm"
                className="aura-calendar-today"
                onClick={goToday}
              >
                {tr("Today")}
              </GlassButton>
              <GlassButton
                type="button"
                size="sm"
                icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
                aria-label={tr("Next month")}
                onClick={goNextMonth}
                className="aura-glass-icon aura-calendar-nav"
              />
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={tr("Previous month")}
                onClick={goPrevMonth}
                className="aura-plain-button aura-glass-icon aura-calendar-nav"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="aura-plain-button aura-calendar-today"
                onClick={goToday}
              >
                {tr("Today")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={tr("Next month")}
                onClick={goNextMonth}
                className="aura-plain-button aura-glass-icon aura-calendar-nav"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="-mx-2 grid grid-cols-7 gap-x-1 gap-y-2 text-center">
        {[tr("Mon"), tr("Tue"), tr("Wed"), tr("Thu"), tr("Fri"), tr("Sat"), tr("Sun")].map(
          (day) => (
            <span key={day} className="pb-2 text-[10px] font-semibold uppercase text-slate-400">
              {tr(day)}
            </span>
          ),
        )}
        {days.map((day) => {
          const key = dateKey(day);
          const dayEntries = entriesByDate.get(key) ?? [];
          const primary =
            dayEntries.find((entry) => entry.status === "uncovered") ??
            dayEntries.find((entry) => entry.status === "cancelled") ??
            dayEntries.find((entry) => ["partial", "incomplete"].includes(entry.status)) ??
            dayEntries[0];
          const inMonth = day.getMonth() === month.getMonth();
          return (
            <button
              type="button"
              key={key}
              disabled={!dayEntries.length}
              onClick={() => onDateSelect?.(key)}
              aria-label={`${day.toLocaleDateString(intlLocale, { day: "numeric", month: "long", year: "numeric" })}${dayEntries.length ? ` · ${dayEntries.map((entry) => entry.label ?? tr(entry.status)).join(" · ")}` : ""}`}
              title={dayEntries.map((entry) => entry.label ?? tr(entry.status)).join(" · ")}
              aria-pressed={dayEntries.length ? selectedDate === key : undefined}
              className="portal-calendar-day mx-auto flex h-11 w-full max-w-11 min-w-0 items-center justify-center rounded-xl text-xs"
            >
              <span
                className={`flex h-10 w-full max-w-10 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                  primary
                    ? `${statusTone[primary.status]} shadow-sm ${selectedDate === key ? "ring-2 ring-inset ring-[#173c5a]" : ""}`
                    : inMonth
                      ? "text-slate-600"
                      : "text-slate-300"
                }`}
              >
                <span className="leading-4">{day.getDate()}</span>
                <span aria-hidden="true" className="h-3 text-[11px] font-semibold leading-3">
                  {primary ? statusMark[primary.status] : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
        {legend.map((status) => (
          <span key={status} className="flex items-center gap-2 text-[11px] text-slate-500">
            <span
              aria-hidden="true"
              className={`flex h-4 w-4 items-center justify-center rounded text-[11px] font-semibold ${statusTone[status]}`}
            >
              {statusMark[status]}
            </span>
            {status === "incomplete"
              ? mode === "homework"
                ? tr("Needs work")
                : tr("Needs marking")
              : tr(legendLabel[status])}
          </span>
        ))}
      </div>
    </div>
  );
}
