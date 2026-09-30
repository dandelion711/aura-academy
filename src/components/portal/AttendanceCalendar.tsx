import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AttendanceStatus } from "@/lib/portal-data";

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
  cancelled: "bg-slate-500 text-white",
  present: "bg-emerald-500 text-white",
  late: "bg-amber-400 text-white",
  absent: "bg-red-500 text-white",
  excused: "bg-sky-500 text-white",
  complete: "bg-emerald-500 text-white",
  incomplete: "bg-amber-400 text-white",
  neutral: "bg-slate-400 text-white",
  covered: "bg-emerald-500 text-white",
  partial: "bg-amber-400 text-white",
  uncovered: "bg-slate-400 text-white",
};

const statusDot: Record<CalendarAttendanceStatus, string> = {
  scheduled: "bg-sky-200",
  cancelled: "bg-slate-500",
  present: "bg-emerald-500",
  late: "bg-amber-400",
  absent: "bg-red-500",
  excused: "bg-sky-500",
  complete: "bg-emerald-500",
  incomplete: "bg-amber-400",
  neutral: "bg-slate-400",
  covered: "bg-emerald-500",
  partial: "bg-amber-400",
  uncovered: "bg-slate-400",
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
  const entriesByDate = useMemo(() => {
    const result = new Map<string, CalendarAttendanceEntry[]>();
    entries.forEach((entry) => {
      const key = entryKey(entry.date);
      result.set(key, [...(result.get(key) ?? []), entry]);
    });
    return result;
  }, [entries]);
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysSinceMonday = (firstOfMonth.getDay() + 6) % 7;
  const firstCell = new Date(month.getFullYear(), month.getMonth(), 1 - daysSinceMonday);
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstCell);
    day.setDate(firstCell.getDate() + index);
    return day;
  });
  const legend =
    mode === "student"
      ? ([
          "present",
          "late",
          "absent",
          "excused",
          "scheduled",
          "cancelled",
        ] as CalendarAttendanceStatus[])
      : mode === "billing"
        ? (["covered", "partial", "uncovered"] as CalendarAttendanceStatus[])
        : mode === "homework"
          ? (["complete", "incomplete", "neutral", "scheduled"] as CalendarAttendanceStatus[])
          : (["complete", "incomplete", "scheduled"] as CalendarAttendanceStatus[]);

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <button
          type="button"
          aria-label={tr("Previous month")}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/60 text-slate-500 transition hover:bg-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-serif text-xl text-slate-900">
          {month.toLocaleDateString(intlLocale, { month: "long", year: "numeric" })}
        </p>
        <button
          type="button"
          aria-label={tr("Next month")}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/60 text-slate-500 transition hover:bg-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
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
              className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-xs transition ${
                primary
                  ? `${statusTone[primary.status]} shadow-sm hover:-translate-y-0.5 ${selectedDate === key ? "ring-2 ring-[#173c5a] ring-offset-2" : ""}`
                  : inMonth
                    ? "text-slate-600"
                    : "text-slate-300"
              }`}
            >
              {day.getDate()}
              {dayEntries.length > 1 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-white bg-[#173c5a] px-0.5 text-[8px] text-white">
                  {dayEntries.length}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
        {legend.map((status) => (
          <span
            key={status}
            className="flex items-center gap-2 text-[11px] capitalize text-slate-500"
          >
            <span className={`h-2 w-2 rounded-full ${statusDot[status]}`} />
            {status === "incomplete"
              ? mode === "homework"
                ? tr("Exceptions")
                : tr("Needs marking")
              : status === "neutral"
                ? tr("No homework")
                : tr(status)}
          </span>
        ))}
      </div>
    </div>
  );
}
