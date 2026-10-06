export type ScheduleSettings = {
  starts_at: string;
  duration_minutes: number;
  timezone: string;
  teaching_assignment_id: string | null;
  day_of_week: number;
  repeat_weeks: number;
  paused: boolean;
};

export type ScheduleChange = ScheduleSettings & {
  kind: "create" | "change" | "exception";
  effective_from: string;
  effective_until: string | null;
  reason: string;
  historical: boolean;
  class_id?: string;
  class_subject_id?: string;
  lesson_id?: string;
  new_starts_at?: string;
};

export type ScheduleHistory = {
  id: string;
  revision: number;
  effective_from: string;
  effective_until: string | null;
  settings: ScheduleChange;
  reason: string;
  created_at: string;
};

export type ScheduleSeries = ScheduleSettings & {
  id: string;
  class_id: string;
  class_subject_id: string;
  effective_from: string;
  effective_until: string | null;
  schedule_changes: ScheduleHistory[];
};

export type ScheduleLesson = {
  id: string;
  subject_schedule_slot_id: string;
  occurrence_on: string | null;
  starts_at: string;
  duration_minutes: number;
  teaching_assignment_id: string | null;
  status: "scheduled" | "completed" | "cancelled";
  schedule_override: boolean;
};

export type SchedulePreview = {
  makeup?: import("./schedule-api").CancellationPreview;
  token: string;
  rows: {
    occurrence_on: string;
    lesson_id: string | null;
    starts_at: string | null;
    old_starts_at: string | null;
    old_duration_minutes: number | null;
    old_teaching_assignment_id: string | null;
    duration_minutes: number | null;
    teaching_assignment_id: string | null;
    action: "add" | "change" | "cancel" | "restore";
  }[];
  billing: {
    currency: string;
    student_charges: number;
    current_charges: number | null;
    allocated_payments: number;
  }[];
  conflicts: { lesson_id: string; starts_at: string; title: string }[];
  attendance_records: number;
  unassigned_lessons: number;
};

export function dateInZone(date = new Date(), timeZone = "Asia/Dubai") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addCalendarDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

type RecurringSlot = { dayOfWeek: number; startTime: string; timezone?: string };

/** Recurrence belongs to the course zone; only the resulting instant is displayed locally. */
export function recentSlotDates(slot: RecurringSlot, count: number, now = new Date()) {
  const dates: string[] = [];
  let day = dateInZone(now, slot.timezone ?? "Asia/Dubai");
  while (dates.length < count) {
    if (new Date(`${day}T12:00:00Z`).getUTCDay() === slot.dayOfWeek) dates.push(day);
    day = addCalendarDays(day, -1);
  }
  return dates;
}

export function slotInstant(slot: RecurringSlot, day: string) {
  return localToInstant(`${day}T${slot.startTime}`, slot.timezone ?? "Asia/Dubai");
}

export function nextSlotInstant(slot: RecurringSlot, now = new Date()) {
  const today = dateInZone(now, slot.timezone ?? "Asia/Dubai");
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const day = addCalendarDays(today, (slot.dayOfWeek - weekday + 7) % 7);
  const instant = slotInstant(slot, day);
  return Date.parse(instant) >= now.getTime()
    ? instant
    : slotInstant(slot, addCalendarDays(day, 7));
}

export function settingsOn(series: ScheduleSeries, day: string): ScheduleSettings {
  const applicable = series.schedule_changes
    .filter(
      (change) =>
        change.settings.kind !== "exception" &&
        change.effective_from <= day &&
        (!change.effective_until || day < change.effective_until),
    )
    .sort((a, b) => b.revision - a.revision)[0];
  return (
    applicable?.settings ?? {
      ...series,
      paused:
        day < series.effective_from ||
        Boolean(series.effective_until && day >= series.effective_until),
    }
  );
}

export function localDateTime(instant: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const get = (key: string) => parts.find((part) => part.type === key)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

// Resolve local wall time without relying on the administrator's browser zone.
// DST gaps and repeated times need an explicit unambiguous time from the user.
export function localToInstant(local: string, timeZone: string) {
  const wall = Date.parse(`${local}:00Z`);
  if (!Number.isFinite(wall)) throw new Error("Choose a valid lesson date and time");
  let candidate = wall;
  for (let i = 0; i < 4; i++) {
    const represented = Date.parse(
      `${localDateTime(new Date(candidate).toISOString(), timeZone)}:00Z`,
    );
    candidate += wall - represented;
  }
  if (localDateTime(new Date(candidate).toISOString(), timeZone) !== local) {
    throw new Error(
      "This local time does not exist because the clocks change. Choose another time.",
    );
  }
  for (const offset of [-120, -60, -30, 30, 60, 120]) {
    if (localDateTime(new Date(candidate + offset * 60_000).toISOString(), timeZone) === local) {
      throw new Error(
        "This local time occurs twice because the clocks change. Choose an unambiguous time.",
      );
    }
  }
  return new Date(candidate).toISOString();
}

export function scheduleTime(instant: string, timeZone = "Asia/Dubai", locale = "en-GB") {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(instant));
}
