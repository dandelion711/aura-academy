import { usePortalI18n } from "@/i18n/PortalI18n";
import { formatDisplayDate } from "@/lib/date-time";
import { addDays } from "@/lib/course-platform/domain";

/** Keep recurring lesson details together in every timetable view. */
export function TimetablePattern({
  days,
  time,
  minutes,
  every,
}: {
  days: number[];
  time: string;
  minutes: number;
  every: number;
}) {
  const { tr, intlLocale } = usePortalI18n();
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap gap-1.5">
        {[...days]
          .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
          .map((day) => (
            <span
              key={day}
              className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
            >
              {new Intl.DateTimeFormat(intlLocale, { weekday: "short", timeZone: "UTC" }).format(
                new Date(Date.UTC(2026, 0, 4 + day)),
              )}
            </span>
          ))}
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-base font-semibold tabular-nums text-slate-900">{time}</span>
        <span className="text-sm text-slate-600">
          · {minutes} {tr("min")}
        </span>
      </p>
      <p className="mt-1 text-xs text-slate-600">
        {every === 1 ? tr("Weekly") : tr("Every {value0} weeks", { value0: every })}
      </p>
    </div>
  );
}

export function TimetablePeriod({ from, until }: { from: string; until: string | null }) {
  const { tr, intlLocale } = usePortalI18n();
  const end = until ? addDays(until, -1) : null;
  return (
    <div className="text-sm leading-6 text-slate-700">
      <time dateTime={from}>{formatDisplayDate(from, intlLocale)}</time>
      <p className="text-slate-600">
        {end ? (
          <>
            {tr("To")} <time dateTime={end}>{formatDisplayDate(end, intlLocale)}</time>
          </>
        ) : (
          tr("Ongoing")
        )}
      </p>
    </div>
  );
}
