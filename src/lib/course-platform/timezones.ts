import { convertPlanTimezone } from "./time.ts";
import { instantFor, localTime } from "./domain.ts";

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
export function formatLessonStart(startsAt: string, locale: string, timeZone?: string) {
  return new Date(startsAt).toLocaleString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });
}

export function timezoneChoices(...included: string[]) {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  const supported = intl.supportedValuesOf?.("timeZone") ?? [
    "Asia/Dubai",
    "Europe/London",
    "Europe/Berlin",
    "America/New_York",
    "Asia/Kolkata",
    "Asia/Tokyo",
    "Australia/Sydney",
  ];
  return [...new Set(["UTC", ...included.filter(Boolean), ...supported])].sort();
}
export function lessonInputs(startsAt: string, zone: string) {
  const local = localTime(startsAt, zone);
  return { date: local.slice(0, 10), time: local.slice(11) };
}
export function convertLessonInput(
  date: string,
  time: string,
  inputZone: string,
  calendarZone: string,
  offsetMinutes?: number,
) {
  const startsAt = instantFor(`${date}T${time}`, inputZone, offsetMinutes);
  return { ...lessonInputs(startsAt, calendarZone), startsAt };
}

export function convertPlanSchedule(
  plan: {
    days: number[];
    time: string;
    from: string;
    until?: string | null;
    anchor?: string;
    every?: number;
    timezone: string;
  },
  targetTimezone: string,
) {
  const converted = convertPlanTimezone(
    {
      id: "preview",
      series: "preview",
      courseId: "preview",
      subjectId: "preview",
      from: plan.from,
      until: plan.until ?? null,
      days: plan.days,
      time: plan.time,
      minutes: 60,
      timezone: plan.timezone,
      every: plan.every ?? 1,
      anchor: plan.anchor ?? plan.from,
      temporary: false,
      paused: false,
      teachers: [],
      resourceId: null,
    },
    targetTimezone,
  );
  return {
    days: converted.plan.days,
    time: converted.plan.time,
    from: converted.plan.from,
    until: converted.plan.until,
    anchor: converted.plan.anchor,
    timezone: converted.plan.timezone,
  };
}
export const timedActions = new Set([
  "session.add",
  "session.edit",
  "session.replace",
  "session.split",
  "session.merge",
]);
