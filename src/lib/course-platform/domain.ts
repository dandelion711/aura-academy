import { deprecateFinishedCourseRecords } from "./finished-deprecation.ts";
import { discountFromPrices } from "../billing.ts";
import { COHORT_STATUSES, isInactiveCohort, type CohortStatus } from "../cohort-status.ts";
import { isSupportedCurrency } from "./currencies.ts";
/** Shared by the authenticated server and its acceptance tests. Money is in minor units. */
import { validCourseLanguage } from "./languages.ts";
import { assertTeacherCommand } from "./teacher-access.ts";
import {
  learningFeatures,
  validLearningFeatures,
  type LearningFeatures,
} from "./learning-features.ts";
export type Money = { amount: number; currency: string };
export type Period = { from: string; until: string | null; followsCourseStart?: boolean };
export type Course = {
  /** Read-only currency hint for payment forms when tuition terms are hidden. */
  defaultCurrency?: string;
  learningFeatures?: LearningFeatures;
  createdBy?: string;
  /** Explicit admin-controlled management access, separate from teaching assignments. */
  managerIds?: string[];
  /** Optional for historical courses; new guided setups require an explicit choice. */
  languageCode?: string;
  level?: string;
  color?: string;
  id: string;
  name: string;
  start: string;
  end: string | null;
  timezone: string;
  status: CohortStatus;
  endRule: "date" | "sessions" | "minutes";
  target: number;
  subjects: { id: string; name: string }[];
  dueDays: number;
  payExcusedStudents?: boolean;
};
export type Plan = Period & {
  displayTimezone?: string;
  id: string;
  series: string;
  courseId: string;
  subjectId: string;
  days: number[];
  time: string;
  minutes: number;
  timezone: string;
  every: number;
  anchor: string;
  anchorFollowsCourseStart?: boolean;
  temporary: boolean;
  paused: boolean;
  teachers: string[];
  resourceId: string | null;
};
export type Session = {
  anchorDate?: string;
  id: string;
  courseId: string;
  subjectId: string;
  series: string | null;
  date: string;
  startsAt: string;
  timezone: string;
  minutes: number;
  actualMinutes: number | null;
  teachers: string[];
  resourceId: string | null;
  status: "planned" | "delivered" | "cancelled";
  exception: boolean;
  /** A permanent cancellation consumes its timetable slot without a successor. */
  cancelledWithoutReplacement?: boolean;
  predecessors: string[];
  studentCharge: boolean;
  teacherPay: boolean;
  attendancePayFactor?: number;
  reason: string;
  attendance?: Record<
    string,
    { status: "present" | "late" | "absent" | "excused"; charge: boolean }
  >;
  teacherMinutes?: Record<string, number>;
};
export type Enrollment = Period & {
  id: string;
  courseId: string;
  studentId: string;
  pauses: Period[];
};
export type Tuition = Period &
  Money & {
    id: string;
    courseId: string;
    studentId: string | null;
    subjectId: string | null;
    basis: "lesson" | "hour" | "course" | "package" | "month";
    units: number;
    /** Exact discounted price per purchase unit. Legacy discounts remain readable. */
    discountedAmount?: number;
    percentOff: number;
    fixedOff: number;
    retired?: boolean;
  };
export type Obligation = Money & {
  billingPeriod?: Period;
  id: string;
  courseId: string;
  studentId: string;
  sessionIds: string[];
  date: string;
  due: string;
  committed: boolean;
  termId: string;
  override: Money | null;
  active: boolean;
  invoice: string | null;
  adjustment: number;
  retired?: boolean;
  basis?: Tuition["basis"];
};
export type Leg = Money & { courseId: string; studentId: string };
export type FinancialEvent = {
  id: string;
  kind: "receipt" | "refund" | "reversal" | "chargeback" | "transfer" | "opening";
  date: string;
  amount: number;
  currency: string;
  payer: string;
  reference: string;
  source: string | null;
  status: "pending" | "settled" | "failed";
  legs: Leg[];
  reason: string;
};
export type Rate = Period &
  Money & {
    id: string;
    courseId: string;
    teacherId: string;
    basis: "hour" | "lesson" | "share";
    minimum: number;
    extra: number;
  };
export type Earning = Money & {
  id: string;
  courseId: string;
  sessionId: string;
  teacherId: string;
  committed: boolean;
  paid: number;
  adjustment: number;
  approved: boolean;
  agreed?: boolean;
  recovered?: number;
  attendanceDeduction?: number;
  cancellationDeduction?: number;
};
export type Resource = { id: string; name: string; capacity: number; bufferMinutes: number };
export type Command = {
  id: string;
  type: string;
  courseId?: string;
  reason: string;
  data: Record<string, any>;
};
export type State = {
  revision: number;
  courses: Course[];
  plans: Plan[];
  sessions: Session[];
  enrollments: Enrollment[];
  terms: Tuition[];
  obligations: Obligation[];
  events: FinancialEvent[];
  rates: Rate[];
  earnings: Earning[];
  resources: Resource[];
  closedThrough: string | null;
  audit: { id: string; actor: string; at: string; command: Command }[];
  drafts: { id: string; actor: string; revision: number; commands: Command[] }[];
  outbox: {
    id: string;
    courseId: string;
    revision: number;
    status: "pending" | "delivered" | "superseded";
    attempts: number;
    studentIds?: string[];
    teacherIds?: string[];
  }[];
};
export const emptyState = (): State => ({
  revision: 0,
  courses: [],
  plans: [],
  sessions: [],
  enrollments: [],
  terms: [],
  obligations: [],
  events: [],
  rates: [],
  earnings: [],
  resources: [],
  closedThrough: null,
  audit: [],
  drafts: [],
  outbox: [],
});
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function validDate(value: string) {
  const d = new Date(`${value}T12:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(d.getTime()) &&
    d.toISOString().slice(0, 10) === value
  );
}
export function addDays(day: string, count: number) {
  const d = new Date(`${day}T12:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
function distance(a: string, b: string) {
  return Math.round((Date.parse(`${a}T12:00Z`) - Date.parse(`${b}T12:00Z`)) / 86400000);
}
function inPeriod(day: string, period: Period) {
  return day >= period.from && (!period.until || day < period.until);
}
function overlaps(a: Period, b: Period) {
  return (!a.until || b.from < a.until) && (!b.until || a.from < b.until);
}
const formatters = new Map<string, Intl.DateTimeFormat>();
const instants = new Map<string, string>();
export function localTime(instant: string, zone: string) {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    if (formatters.size > 128) formatters.clear();
    formatters.set(zone, formatter);
  }
  const parts = formatter.formatToParts(new Date(instant));
  const p = (name: string) => parts.find((x) => x.type === name)?.value;
  return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}`;
}
export function instantFor(local: string, zone: string, offsetMinutes?: number) {
  requireValue(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) && validDate(local.slice(0, 10)),
    "Choose a valid local date and time",
  );
  const wall = Date.parse(`${local}:00Z`);
  requireValue(Number.isFinite(wall), "Choose a valid time");
  if (offsetMinutes !== undefined) {
    const result = new Date(wall - offsetMinutes * 60000).toISOString();
    requireValue(
      localTime(result, zone) === local,
      "The explicit UTC offset does not match this timezone and date",
    );
    return result;
  }
  const key = `${zone}/${local}`;
  const cached = instants.get(key);
  if (cached) return cached;
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const probe = wall + hours * 3600000;
    offsets.add(Date.parse(`${localTime(new Date(probe).toISOString(), zone)}:00Z`) - probe);
  }
  const matches = [...offsets]
    .map((offset) => new Date(wall - offset).toISOString())
    .filter((value) => localTime(value, zone) === local);
  requireValue(matches.length > 0, "This local time does not exist. Choose another time");
  requireValue(matches.length === 1, "This local time occurs twice. Choose an explicit UTC offset");
  if (instants.size > 20000) instants.clear();
  instants.set(key, matches[0]);
  return matches[0];
}

function convertPlanTimezone(source: Plan, timezone: string, keepWallTime = false) {
  const plan = { ...source, days: [...source.days], timezone };
  delete plan.displayTimezone;
  if (keepWallTime || source.timezone === timezone) return { source, plan, shift: 0 };
  // Resolve the first occurrence, so its actual date supplies the DST offset.
  let reference = source.from;
  for (let i = 0; i <= source.every * 7 + 7; i++, reference = addDays(reference, 1)) {
    const weekday = new Date(`${reference}T12:00Z`).getUTCDay();
    const week = Math.floor(
      distance(
        reference,
        addDays(source.anchor, -((new Date(`${source.anchor}T12:00Z`).getUTCDay() + 6) % 7)),
      ) / 7,
    );
    if (
      source.days.includes(weekday) &&
      ((week % source.every) + source.every) % source.every === 0
    )
      break;
  }
  const wall = localTime(instantFor(`${reference}T${source.time}`, source.timezone), timezone);
  const shift = distance(wall.slice(0, 10), reference);
  requireValue(
    source.every === 1 ||
      new Set(source.days.map((day) => Math.floor((((day + 6) % 7) + shift) / 7))).size === 1,
    "This timezone change moves weekdays into different repeat weeks. Split this timetable into separate weekday rules before changing the cohort timezone.",
  );
  plan.time = wall.slice(11);
  plan.days = source.days.map((day) => (((day + shift) % 7) + 7) % 7);
  plan.from = addDays(source.from, shift);
  plan.until = source.until ? addDays(source.until, shift) : null;
  const oldMonday = addDays(reference, -((new Date(`${reference}T12:00Z`).getUTCDay() + 6) % 7));
  const convertedDay = wall.slice(0, 10);
  const newMonday = addDays(
    convertedDay,
    -((new Date(`${convertedDay}T12:00Z`).getUTCDay() + 6) % 7),
  );
  plan.anchor = addDays(source.anchor, distance(newMonday, oldMonday));
  return { source, plan, shift };
}

/** A cohort owns the only timezone. Existing booked instants retain their identities. */
function retimeCohort(
  s: State,
  c: Course,
  timezone: string,
  now: string,
  change?: { from: string; preserveInstant: boolean; id: string },
) {
  const originals = s.plans.filter((p) => p.courseId === c.id);
  const converted = originals.flatMap((p) => {
    if (!change || (p.until && p.until <= change.from)) return [convertPlanTimezone(p, timezone)];
    const pieces =
      p.from < change.from
        ? [
            { ...p, until: change.from },
            { ...p, id: `${change.id}/${p.id}`, from: change.from },
          ]
        : [{ ...p, id: `${change.id}/${p.id}` }];
    return pieces.map((part) =>
      convertPlanTimezone(part, timezone, !change.preserveInstant && part.from >= change.from),
    );
  });
  s.plans = [
    ...s.plans.filter((p) => p.courseId !== c.id),
    ...converted.map((entry) => entry.plan),
  ];
  for (const lesson of s.sessions.filter((l) => l.courseId === c.id)) {
    const originalDay = lesson.anchorDate ?? lesson.date;
    const entry = converted
      .filter((x) => x.source.series === lesson.series && inPeriod(originalDay, x.source))
      .sort((a, b) => Number(b.source.temporary) - Number(a.source.temporary))[0];
    const futureWallChange = Boolean(
      change && !change.preserveInstant && lesson.date >= change.from && lesson.startsAt > now,
    );
    if (futureWallChange && lesson.exception) {
      const wall = localTime(lesson.startsAt, lesson.timezone);
      lesson.startsAt = instantFor(wall, timezone);
    }
    lesson.timezone = timezone;
    lesson.date = localTime(lesson.startsAt, timezone).slice(0, 10);
    if (entry) {
      lesson.anchorDate = addDays(originalDay, entry.shift);
      // Different DST calendars cannot preserve every booked instant with one
      // weekly clock rule. Keep those occurrences explicitly in the cohort zone.
      if (
        !futureWallChange &&
        (lesson.date !== lesson.anchorDate ||
          localTime(lesson.startsAt, timezone).slice(11) !== entry.plan.time ||
          lesson.date < c.start ||
          (c.end !== null && lesson.date > c.end))
      ) {
        lesson.exception = true;
      }
    }
  }
  c.timezone = timezone;
}

export function normalizeCohortTimezones(s: State, now: string) {
  for (const c of s.courses) {
    if (
      s.plans.some(
        (p) =>
          p.courseId === c.id && (p.timezone !== c.timezone || p.displayTimezone !== undefined),
      ) ||
      s.sessions.some((l) => l.courseId === c.id && l.timezone !== c.timezone)
    ) {
      retimeCohort(s, c, c.timezone, now);
    }
  }
  return s;
}
function money(m: Money) {
  requireValue(
    Number.isSafeInteger(m.amount) && m.amount >= 0 && m.amount <= 100000000000,
    "Enter a nonnegative amount in minor currency units",
  );
  requireValue(isSupportedCurrency(m.currency), "Choose a supported currency");
}
function period(p: Period) {
  requireValue(
    validDate(p.from) && (!p.until || (validDate(p.until) && p.until > p.from)),
    "Ending date must follow the beginning date",
  );
}
function byId<T extends { id: string }>(rows: T[], id: string): T {
  const row = rows.find((x) => x.id === id);
  requireValue(row, "The selected record no longer exists");
  return row;
}
function course(s: State, id: string) {
  return byId(s.courses, id);
}
export function enrolled(s: State, student: string, courseId: string, day: string) {
  return s.enrollments.some(
    (e) =>
      e.courseId === courseId &&
      e.studentId === student &&
      inPeriod(day, e) &&
      !e.pauses.some((p) => inPeriod(day, p)),
  );
}
function unique<T extends { id: string }>(rows: T[], row: T) {
  requireValue(!rows.some((x) => x.id === row.id), "This record already exists");
  rows.push(row);
}
function replacePeriod<T extends Period & { id: string; retired?: boolean }>(
  rows: T[],
  incoming: T,
  matches: (row: T) => boolean,
  retain = false,
) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const old = rows[i];
    if (old.retired || !matches(old) || !overlaps(old, incoming)) continue;
    rows.splice(i, 1);
    if (old.from < incoming.from) rows.push({ ...old, until: incoming.from });
    else if (retain) rows.push({ ...old, retired: true } as T);
    if (incoming.until && (!old.until || old.until > incoming.until))
      rows.push({
        ...old,
        id: `${old.id}/after/${incoming.until}`,
        from: incoming.until,
        followsCourseStart: false,
      } as T);
  }
  rows.push(incoming);
}

/** Extend or trim opening rules with the cohort boundary; keep later dated revisions. */
function alignCourseBeginning(s: State, c: Course, start: string) {
  const previous = c.start;
  const align = (row: Period) => {
    // Remember inheritance even if the new beginning skips a completed rule period.
    row.followsCourseStart ??= row.from === previous;
    if (row.followsCourseStart && (!row.until || row.until > start)) row.from = start;
  };
  for (const rows of [s.plans, s.enrollments, s.terms, s.rates]) {
    for (const row of rows.filter((r) => r.courseId === c.id)) {
      if ("retired" in row && row.retired) continue;
      if ("temporary" in row && row.temporary) row.followsCourseStart ??= false;
      align(row);
    }
  }
  for (const p of s.plans.filter((p) => p.courseId === c.id)) {
    p.anchorFollowsCourseStart ??= p.anchor === previous;
    if (p.anchorFollowsCourseStart && (!p.until || p.until > start)) p.anchor = start;
  }
  for (const e of s.enrollments.filter((e) => e.courseId === c.id && e.from === start)) {
    for (const p of e.pauses) align(p);
  }
}

/** Union participation across source cohorts, retaining pauses as the complement. */
function mergedEnrollment(
  rows: Enrollment[],
  from: string,
): Pick<Enrollment, "from" | "until" | "pauses"> {
  const source = rows.filter((e) => !e.until || e.until > from);
  requireValue(source.length > 0, "This student has no remaining participation");
  const start = source.map((e) => (e.from > from ? e.from : from)).sort()[0];
  const until = source.some((e) => !e.until)
    ? null
    : source
        .map((e) => e.until!)
        .sort()
        .at(-1)!;
  const windows: Period[] = [];
  for (const e of source) {
    let parts: Period[] = [{ from: e.from > from ? e.from : from, until: e.until }];
    for (const pause of e.pauses)
      parts = parts.flatMap((p) =>
        !overlaps(p, pause)
          ? [p]
          : [
              ...(p.from < pause.from ? [{ from: p.from, until: pause.from }] : []),
              ...(pause.until && (!p.until || pause.until < p.until)
                ? [{ from: pause.until, until: p.until }]
                : []),
            ],
      );
    windows.push(...parts);
  }
  windows.sort((a, b) => a.from.localeCompare(b.from));
  const merged: Period[] = [];
  for (const p of windows) {
    const last = merged.at(-1);
    if (last && (!last.until || last.until >= p.from)) {
      last.until = !last.until || !p.until ? null : last.until > p.until ? last.until : p.until;
    } else merged.push({ ...p });
  }
  const pauses: Period[] = [];
  let cursor: string | null = start;
  for (const p of merged) {
    if (cursor && cursor < p.from) pauses.push({ from: cursor, until: p.from });
    cursor = p.until;
  }
  if (cursor && (!until || cursor < until)) pauses.push({ from: cursor, until });
  return { from: start, until, pauses };
}

function resolveTerm(
  s: State,
  session: Pick<Session, "courseId" | "subjectId" | "date">,
  student: string,
) {
  const terms = s.terms.filter(
    (t) =>
      !t.retired &&
      t.courseId === session.courseId &&
      inPeriod(session.date, t) &&
      (!t.studentId || t.studentId === student) &&
      (!t.subjectId || t.subjectId === session.subjectId),
  );
  terms.sort(
    (a, b) =>
      (b.studentId ? 2 : 0) +
      (b.subjectId ? 1 : 0) -
      ((a.studentId ? 2 : 0) + (a.subjectId ? 1 : 0)),
  );
  return terms[0];
}
export function tuitionUnitPrice(t: Tuition) {
  return (
    t.discountedAmount ??
    Math.max(0, Math.round((t.amount * (10000 - t.percentOff)) / 10000) - t.fixedOff)
  );
}

export function cohortTuition(
  s: State,
  courseId: string,
  from: string,
  subjectId: string | null = null,
) {
  return s.terms
    .filter(
      (t) =>
        !t.retired &&
        t.courseId === courseId &&
        !t.studentId &&
        inPeriod(from, t) &&
        (!t.subjectId || t.subjectId === subjectId),
    )
    .sort((a, b) => Number(!!b.subjectId) - Number(!!a.subjectId))[0];
}

export function tuitionDiscount(s: State, t: Tuition) {
  const full = t.studentId ? cohortTuition(s, t.courseId, t.from, t.subjectId) : t;
  return discountFromPrices(full?.amount ?? t.amount, tuitionUnitPrice(t));
}

export function cohortPaymentCurrency(s: State, courseId: string, today: string): string {
  const course = s.courses.find((c) => c.id === courseId);
  const effective = course && course.start > today ? course.start : today;
  const current = cohortTuition(s, courseId, effective);
  // Closed cohorts retain their last default currency for late payments.
  const latest =
    current ??
    s.terms
      .filter(
        (t) =>
          !t.retired &&
          t.courseId === courseId &&
          !t.studentId &&
          !t.subjectId &&
          t.from <= effective,
      )
      .sort((a, b) => b.from.localeCompare(a.from))[0];
  return latest?.currency ?? course?.defaultCurrency ?? "AED";
}

function tuitionAmount(t: Tuition, minutes: number) {
  if (t.discountedAmount !== undefined)
    return t.basis === "hour"
      ? Math.round((t.discountedAmount * minutes) / 60)
      : t.discountedAmount;
  const base = t.basis === "hour" ? Math.round((t.amount * minutes) / 60) : t.amount;
  return Math.max(0, Math.round((base * (10000 - t.percentOff)) / 10000) - t.fixedOff);
}

/** Calendar generation evaluates every rule on the actual civil date, never the old weekday. */
export function regenerate(s: State, now: string, historicalCourses = new Set<string>()) {
  for (const c of s.courses.filter((c) => !isInactiveCohort(c.status))) {
    const historical = historicalCourses.has(c.id);
    const today = localTime(now, c.timezone).slice(0, 10);
    const until =
      c.end ?? addDays(today > c.start ? today : c.start, c.endRule === "date" ? 180 : 1095);
    requireValue(
      distance(until, c.start) <= 7300,
      "A timetable may span at most 20 years; split a longer course into terms",
    );
    const plans = s.plans.filter((p) => p.courseId === c.id);
    const desired: Session[] = [];
    let deliveredUnits =
      c.endRule === "date"
        ? 0
        : s.sessions
            .filter((l) => l.courseId === c.id && l.exception && l.status !== "cancelled")
            .reduce(
              (n, l) => n + (c.endRule === "minutes" ? (l.actualMinutes ?? l.minutes) : 1),
              0,
            );
    requireValue(
      c.endRule === "date" || deliveredUnits <= c.target,
      "The target is below delivery already completed or explicitly scheduled; resolve those lessons first",
    );
    for (let day = c.start; day <= until; day = addDays(day, 1)) {
      const dow = new Date(`${day}T12:00Z`).getUTCDay();
      for (const series of [...new Set(plans.map((p) => p.series))]) {
        const active = plans
          .filter((p) => p.series === series && inPeriod(day, p))
          .sort((a, b) => Number(b.temporary) - Number(a.temporary));
        const p = active[0];
        if (!p || p.paused || !p.days.includes(dow)) continue;
        const week = Math.floor(
          distance(
            day,
            addDays(p.anchor, -((new Date(`${p.anchor}T12:00Z`).getUTCDay() + 6) % 7)),
          ) / 7,
        );
        if (((week % p.every) + p.every) % p.every !== 0) continue;
        if (c.endRule !== "date" && deliveredUnits >= c.target) continue;
        const exceptional = s.sessions.find(
          (l) =>
            l.exception &&
            (l.id === `${series}/${day}` ||
              (l.series === series && (l.anchorDate ?? l.date) === day)),
        );
        if (exceptional) continue;
        const exact = s.sessions.find(
          (l) => l.series === series && (l.anchorDate ?? l.date) === day && !l.exception,
        );
        const id = exact?.id ?? `${series}/${day}`;
        const minutes =
          c.endRule === "minutes" ? Math.min(p.minutes, c.target - deliveredUnits) : p.minutes;
        requireValue(
          minutes >= 15,
          "The remaining teaching-hours target is shorter than 15 minutes; adjust the target or final lesson",
        );
        desired.push({
          id,
          courseId: c.id,
          subjectId: p.subjectId,
          series,
          anchorDate: day,
          date: day,
          startsAt: instantFor(`${day}T${p.time}`, c.timezone),
          timezone: c.timezone,
          minutes,
          actualMinutes: null,
          teachers: [...p.teachers],
          resourceId: p.resourceId,
          status: "planned",
          exception: false,
          predecessors: [],
          studentCharge: true,
          teacherPay: true,
          reason: "",
        });
        deliveredUnits +=
          c.endRule === "minutes"
            ? exact?.status === "delivered"
              ? (exact.actualMinutes ?? exact.minutes)
              : minutes
            : 1;
      }
    }
    // Match changed physical dates within their teaching week, retaining the actual
    // lesson ID and purchase links. The old date is never used to select a version.
    const used = new Set(
      desired.filter((d) => s.sessions.some((l) => l.id === d.id)).map((d) => d.id),
    );
    const weekOf = (date: string) =>
      addDays(date, -((new Date(`${date}T12:00Z`).getUTCDay() + 6) % 7));
    for (const wanted of desired.filter((d) => !s.sessions.some((l) => l.id === d.id))) {
      const old = s.sessions.find(
        (l) =>
          l.series === wanted.series &&
          !l.exception &&
          !used.has(l.id) &&
          l.status !== "delivered" &&
          (historical || l.startsAt > now) &&
          weekOf(l.date) === weekOf(wanted.date),
      );
      if (old) {
        wanted.id = old.id;
        used.add(old.id);
      }
    }
    for (const old of s.sessions.filter((l) => l.courseId === c.id && l.series && !l.exception)) {
      const wanted = desired.find((l) => l.id === old.id);
      if (old.status === "delivered" || (!historical && old.startsAt <= now)) continue;
      if (!wanted) {
        old.status = "cancelled";
        old.reason = "Excluded by the current teaching plan";
      } else {
        Object.assign(old, wanted);
      }
    }
    for (const wanted of desired)
      if (!s.sessions.some((l) => l.id === wanted.id) && (historical || wanted.startsAt > now))
        s.sessions.push(wanted);
    if (c.endRule !== "date" && c.status === "active")
      requireValue(
        deliveredUnits >= c.target,
        "The teaching target cannot be met within the available timetable. Extend its rules or dates",
      );
  }
}

export type AccountSummary = {
  courseId: string;
  studentId: string;
  currency: string;
  received: number;
  allocated: number;
  credit: number;
  accountFunds: number;
  sharedCredit?: number;
  sharedAccountFunds?: number;
  outstanding: number;
  dueNow: number;
  paidThrough: string | null;
  nextUnpaid: string | null;
  status: "current" | "overdue" | "not_set";
  coverage: { id: string; amount: number; paid: number; remaining: number }[];
};
export function balances(s: State, now: string): AccountSummary[] {
  const keys = new Set<string>();
  const key = (x: Leg | Obligation) =>
    `${x.courseId}|${x.studentId}|${x.currency.trim().toUpperCase()}`;
  const sessionsById = new Map(s.sessions.map((session) => [session.id, session]));
  const obligationsById = new Map(s.obligations.map((obligation) => [obligation.id, obligation]));
  const obligationGroups = new Map<string, Obligation[]>(),
    totals = new Map<string, number>();
  for (const o of s.obligations) {
    const k = key(o);
    keys.add(k);
    if (o.active) {
      const rows = obligationGroups.get(k) ?? [];
      rows.push(o);
      obligationGroups.set(k, rows);
    }
  }
  for (const e of s.events)
    for (const leg of e.legs) {
      const k = key(leg);
      keys.add(k);
      if (e.status === "settled") totals.set(k, (totals.get(k) ?? 0) + leg.amount);
    }
  // Receipts keep their cohort provenance; coverage consumes one wallet per student/currency.
  const walletKey = (x: { studentId: string; currency: string }) =>
    `${x.studentId}|${x.currency.trim().toUpperCase()}`;
  const walletTotals = new Map<string, number>();
  for (const event of s.events)
    if (event.status === "settled")
      for (const leg of event.legs)
        walletTotals.set(walletKey(leg), (walletTotals.get(walletKey(leg)) ?? 0) + leg.amount);
  const pools = new Map<string, { available: number; debt: number; owner: string }>();
  for (const k of [...keys].sort()) {
    const [courseId, studentId, currency] = k.split("|");
    const wallet = walletKey({ courseId, studentId, currency } as Leg);
    if (!pools.has(wallet)) {
      const received = walletTotals.get(wallet) ?? 0;
      pools.set(wallet, {
        available: Math.max(0, received),
        debt: Math.max(0, -received),
        owner: k,
      });
    } else {
      const pool = pools.get(wallet)!;
      if ((totals.get(k) ?? 0) > (totals.get(pool.owner) ?? 0)) pool.owner = k;
    }
  }
  const allocationDates = new Map(
    s.obligations.map((o) => [
      o.id,
      o.sessionIds
        .map((id) => sessionsById.get(id))
        .filter(
          (session) =>
            session?.studentCharge &&
            (session.status !== "cancelled" || session.exception) &&
            session.attendance?.[o.studentId]?.charge !== false,
        )
        .map((session) => session!.startsAt)
        .filter(Boolean)
        .sort()[0] ?? instantFor(`${o.date}T12:00`, course(s, o.courseId).timezone),
    ]),
  );
  const byAllocationDate = (a: Obligation, b: Obligation) =>
    allocationDates.get(a.id)!.localeCompare(allocationDates.get(b.id)!) ||
    a.id.localeCompare(b.id);
  const paidById = new Map<string, number>();
  for (const obligation of s.obligations.filter((o) => o.active).sort(byAllocationDate)) {
    const pool = pools.get(walletKey(obligation))!;
    const paid = Math.min(pool.available, Math.max(0, obligation.amount + obligation.adjustment));
    paidById.set(obligation.id, paid);
    pool.available -= paid;
  }
  const accounts: AccountSummary[] = [...keys].sort().map((k) => {
    const [courseId, studentId, currency] = k.split("|");
    const received = totals.get(k) ?? 0;
    const pool = pools.get(walletKey({ courseId, studentId, currency } as Leg))!;
    // Attribute residual credit/debt to one row for totals; shared fields are the wallet view.
    const available = pool.owner === k ? pool.available : 0;
    let outstanding = pool.owner === k ? pool.debt : 0,
      dueNow = outstanding,
      paidThrough: string | null = null,
      coverageInterrupted = false,
      nextUnpaid: string | null = null;
    const today = localTime(now, course(s, courseId).timezone).slice(0, 10);
    const coverage = (obligationGroups.get(k) ?? []).sort(byAllocationDate).map((o) => {
      const amount = Math.max(0, o.amount + o.adjustment),
        paid = paidById.get(o.id) ?? 0;
      const remaining = amount - paid;
      outstanding += remaining;
      if (remaining && o.due <= today) dueNow += remaining;
      if (remaining && !nextUnpaid) nextUnpaid = o.date;
      if (remaining) coverageInterrupted = true;
      else if (!coverageInterrupted) {
        const lessonDates = o.sessionIds
          .map((id) => sessionsById.get(id))
          .filter(
            (session) =>
              session?.studentCharge &&
              (session.status !== "cancelled" || session.exception) &&
              session.attendance?.[studentId]?.charge !== false,
          )
          .map((session) => session!.date);
        paidThrough = o.billingPeriod?.until
          ? addDays(o.billingPeriod.until, -1)
          : (lessonDates.sort().at(-1) ?? o.date);
      }
      return { id: o.id, amount, paid, remaining };
    });
    const accountFunds = coverage.reduce((sum, item) => {
      const obligation = obligationsById.get(item.id);
      if (!obligation || item.paid <= 0) return sum;
      const chargeable = obligation.sessionIds
        .map((id) => sessionsById.get(id))
        .filter(
          (session): session is Session =>
            Boolean(session) &&
            session!.attendance?.[studentId]?.charge !== false &&
            (session!.status !== "cancelled" || (session!.exception && session!.studentCharge)),
        );
      if (!chargeable.length) {
        const serviceStillOpen = obligation.billingPeriod?.until
          ? today < obligation.billingPeriod.until
          : obligation.date > today;
        return sum + (serviceStillOpen ? item.paid : 0);
      }
      const undelivered = chargeable.filter((session) => session.status === "planned").length;
      return sum + Math.round((item.paid * undelivered) / chargeable.length);
    }, available);
    return {
      courseId,
      studentId,
      currency,
      received,
      allocated: coverage.reduce((sum, item) => sum + item.paid, 0),
      credit: available,
      accountFunds,
      outstanding,
      dueNow,
      paidThrough,
      nextUnpaid,
      status: dueNow > 0 ? "overdue" : "current",
      coverage,
    };
  });
  const funds = new Map<string, number>();
  for (const account of accounts) {
    const wallet = walletKey(account);
    funds.set(wallet, (funds.get(wallet) ?? 0) + account.accountFunds);
  }
  return accounts.map((account) => ({
    ...account,
    sharedCredit: pools.get(walletKey(account))!.available,
    sharedAccountFunds: funds.get(walletKey(account)) ?? 0,
  }));
}

/** Monthly subscriptions cover calendar participation, independently of physical meetings.
 * A partial participating month has one full fee; proration is an explicit adjustment.
 */
function reconcileMonthlySubscriptions(s: State, now: string) {
  const monthly = s.obligations.filter((o) => o.basis === "month" && !o.retired);
  const existing = new Map(
    monthly.map((o) => [
      `${o.studentId}/${o.courseId}/${o.billingPeriod?.from ?? o.date.slice(0, 7) + "-01"}`,
      o,
    ]),
  );
  const seen = new Set<string>();
  for (const c of s.courses.filter(
    (c) =>
      c.status === "active" &&
      s.terms.some((t) => t.courseId === c.id && t.basis === "month" && !t.retired),
  )) {
    const today = localTime(now, c.timezone).slice(0, 10);
    const horizon = c.end ?? addDays(today, 180);
    const learners = [
      ...new Set(s.enrollments.filter((e) => e.courseId === c.id).map((e) => e.studentId)),
    ];
    // Past periods are retained below; introducing new historical subscription debt
    // requires an explicit opening balance, rather than implicit forecast backfill.
    let month = (c.start > today ? c.start : today).slice(0, 7) + "-01";
    for (; month <= horizon; ) {
      const next = new Date(month + "T12:00:00Z");
      next.setUTCMonth(next.getUTCMonth() + 1);
      const until = next.toISOString().slice(0, 10);
      for (const student of learners) {
        let first: string | undefined;
        let term: Tuition | undefined;
        for (
          let day = month > c.start ? month : c.start;
          day < until && day <= horizon;
          day = addDays(day, 1)
        ) {
          if (!enrolled(s, student, c.id, day)) continue;
          const candidate = resolveTerm(s, { courseId: c.id, date: day, subjectId: "" }, student);
          if (candidate?.basis === "month") {
            first = day;
            term = candidate;
            break;
          }
        }
        if (!first || !term) continue;
        const key = `${student}/${c.id}/${month}`;
        let obligation = existing.get(key);
        if (!obligation) {
          const base = `${student}/${c.id}/month/${month}`;
          const id = s.obligations.some((o) => o.id === base) ? `${base}/${term.id}` : base;
          obligation = {
            id,
            courseId: c.id,
            studentId: student,
            sessionIds: [],
            date: first,
            due: addDays(first, -c.dueDays),
            amount: tuitionAmount(term, 0),
            currency: term.currency,
            committed: false,
            termId: term.id,
            override: null,
            active: true,
            invoice: null,
            adjustment: 0,
            basis: "month",
            billingPeriod: { from: month, until },
          };
          s.obligations.push(obligation);
          existing.set(key, obligation);
        }
        obligation.billingPeriod = { from: month, until };
        obligation.active = true;
        obligation.sessionIds = s.sessions
          .filter(
            (l) =>
              l.courseId === c.id &&
              l.date >= month &&
              l.date < until &&
              enrolled(s, student, c.id, l.date),
          )
          .map((l) => l.id);
        if (!obligation.committed) {
          Object.assign(
            obligation,
            obligation.override ?? { amount: tuitionAmount(term, 0), currency: term.currency },
          );
          obligation.termId = term.id;
          obligation.date = first;
        }
        if (!obligation.invoice) obligation.due = addDays(obligation.date, -c.dueDays);
        if (obligation.date <= today) obligation.committed = true;
        seen.add(obligation.id);
      }
      month = until;
    }
  }
  for (const o of monthly) {
    const c = course(s, o.courseId),
      today = localTime(now, c.timezone).slice(0, 10);
    if (o.active && o.date <= today) o.committed = true;
    if (c.status === "archived" || (o.billingPeriod?.until && o.billingPeriod.until <= today))
      continue;
    // Finishing ends forecasts, while preserving current and agreed subscription charges.
    if (c.status === "finished") {
      if (!o.committed && o.date > today) o.active = false;
      continue;
    }
    if (!seen.has(o.id)) o.active = false;
  }
}

function reconcile(s: State, now: string) {
  reconcileMonthlySubscriptions(s, now);
  const obligationById = new Map(s.obligations.map((o) => [o.id, o]));
  const sessionById = new Map(s.sessions.map((l) => [l.id, l]));
  const represented = new Set(
    s.obligations
      .filter((o) => !o.retired)
      .flatMap((o) => o.sessionIds.map((id) => `${o.studentId}|${id}`)),
  );
  for (const l of s.sessions.filter(
    (l) => l.status !== "cancelled" && course(s, l.courseId).status !== "draft",
  )) {
    for (const student of new Set(
      s.enrollments.filter((e) => e.courseId === l.courseId).map((e) => e.studentId),
    )) {
      if (!enrolled(s, student, l.courseId, l.date) || represented.has(`${student}|${l.id}`))
        continue;
      const t = resolveTerm(s, l, student);
      const linked = l.predecessors.length
        ? s.obligations.find(
            (o) =>
              o.studentId === student &&
              !o.retired &&
              l.predecessors.some((id) => o.sessionIds.includes(id)),
          )
        : undefined;
      if (linked) {
        linked.sessionIds.push(l.id);
        represented.add(`${student}|${l.id}`);
        continue;
      }
      if (!t || t.basis === "month") continue;
      let grouping = l.id;
      if (t.basis === "course") grouping = t.id;
      if (t.basis === "package") {
        const eligible = s.sessions
          .filter(
            (x) =>
              x.courseId === l.courseId &&
              x.status !== "cancelled" &&
              enrolled(s, student, x.courseId, x.date) &&
              resolveTerm(s, x, student)?.id === t.id,
          )
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        grouping = `${t.id}/package/${Math.floor(eligible.findIndex((x) => x.id === l.id) / t.units)}`;
      }
      const id = `${student}/${grouping}${obligationById.get(`${student}/${grouping}`)?.retired ? `/${t.id}` : ""}`;
      const existing = obligationById.get(id);
      if (existing) existing.sessionIds.push(l.id);
      else
        s.obligations.push({
          id,
          courseId: l.courseId,
          studentId: student,
          sessionIds: [l.id],
          date: l.date,
          due: addDays(l.date, -course(s, l.courseId).dueDays),
          amount: tuitionAmount(t, l.minutes),
          currency: t.currency,
          committed: l.status === "delivered",
          termId: t.id,
          override: null,
          active: true,
          invoice: null,
          adjustment: 0,
          basis: t.basis,
        });
      if (!existing) obligationById.set(id, s.obligations.at(-1)!);
      represented.add(`${student}|${l.id}`);
    }
  }
  for (const o of s.obligations) {
    if (o.retired) {
      o.active = false;
      continue;
    }
    if (o.basis === "month") continue;
    const lessons = o.sessionIds.map((id) => sessionById.get(id)).filter((l): l is Session => !!l);
    const eligible = lessons.filter(
      (l) =>
        l.studentCharge &&
        l.attendance?.[o.studentId]?.charge !== false &&
        (l.status !== "cancelled" || l.exception) &&
        enrolled(s, o.studentId, l.courseId, l.date),
    );
    o.active =
      eligible.length > 0 ||
      (o.committed &&
        lessons.some(
          (l) =>
            l.status === "delivered" &&
            l.studentCharge &&
            l.attendance?.[o.studentId]?.charge !== false,
        ));
    if (!o.committed && eligible.length) {
      const l = eligible.sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0],
        t = resolveTerm(s, l, o.studentId);
      if (t) {
        const originalBasis = o.basis ?? s.terms.find((x) => x.id === o.termId)?.basis;
        requireValue(
          !originalBasis || originalBasis === t.basis,
          "Changing the purchase model requires ending the old agreement and explicitly mapping existing obligations",
        );
        Object.assign(
          o,
          o.override ?? {
            amount: tuitionAmount(
              t,
              l.predecessors.length
                ? lessons.filter((x) => !x.predecessors.length).reduce((n, x) => n + x.minutes, 0)
                : l.minutes,
            ),
            currency: t.currency,
          },
        );
        o.termId = t.id;
      } else if (!o.override) o.active = false;
      o.date = l.date;
      o.due = addDays(l.date, -course(s, o.courseId).dueDays);
    }
    if (eligible.length) {
      o.date = eligible.map((l) => l.date).sort()[0];
      if (!o.invoice) o.due = addDays(o.date, -course(s, o.courseId).dueDays);
    }
    if (
      lessons.some(
        (l) => l.status === "delivered" || (l.status !== "cancelled" && l.startsAt <= now),
      )
    )
      o.committed = true;
  }
  const funded = new Set(
    balances(s, now).flatMap((a) => a.coverage.filter((x) => x.paid > 0).map((x) => x.id)),
  );
  for (const o of s.obligations) if (funded.has(o.id)) o.committed = true;
  for (const l of s.sessions)
    for (const teacher of l.teachers) {
      const rate = s.rates.filter(
        (r) => r.courseId === l.courseId && r.teacherId === teacher && inPeriod(l.date, r),
      )[0];
      if (!rate) continue;
      const id = `${l.id}/${teacher}`,
        old = s.earnings.find((e) => e.id === id);
      if (old?.committed || old?.agreed) {
        if (l.status === "delivered") old.committed = true;
        continue;
      }
      const amount =
        !l.teacherPay || (l.status === "cancelled" && !l.exception)
          ? 0
          : Math.max(
              rate.minimum,
              rate.basis === "hour"
                ? Math.round(
                    (rate.amount * (l.teacherMinutes?.[teacher] ?? l.actualMinutes ?? l.minutes)) /
                      60,
                  )
                : rate.basis === "lesson"
                  ? rate.amount
                  : Math.round(
                      (s.obligations
                        .filter(
                          (o) =>
                            o.sessionIds.includes(l.id) &&
                            (o.active ||
                              (l.attendancePayFactor !== undefined &&
                                !o.retired &&
                                l.studentCharge &&
                                enrolled(s, o.studentId, l.courseId, l.date) &&
                                l.attendance?.[o.studentId]?.status === "excused")) &&
                            o.currency === rate.currency,
                        )
                        .reduce((a, o) => {
                          const deliveries = s.sessions.filter(
                            (x) => o.sessionIds.includes(x.id) && x.status !== "cancelled",
                          );
                          const minutes = deliveries.reduce((n, x) => n + x.minutes, 0);
                          if (rate.amount === 10000 && minutes) {
                            // Allocate rounding remainders across lessons so a full
                            // tuition share pays every minor unit of each purchase.
                            deliveries.sort(
                              (a, b) =>
                                a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id),
                            );
                            const index = deliveries.findIndex((x) => x.id === l.id);
                            if (index < 0) return a;
                            const before = deliveries
                              .slice(0, index)
                              .reduce((n, x) => n + x.minutes, 0);
                            const total = o.amount + o.adjustment;
                            return (
                              a +
                              Math.round((total * (before + l.minutes)) / minutes) -
                              Math.round((total * before) / minutes)
                            );
                          }
                          return (
                            a + (minutes ? ((o.amount + o.adjustment) * l.minutes) / minutes : 0)
                          );
                        }, 0) *
                        rate.amount) /
                        10000,
                    ),
            ) + rate.extra;
      const entry: Earning = {
        id,
        courseId: l.courseId,
        sessionId: l.id,
        teacherId: teacher,
        amount,
        currency: rate.currency,
        committed: l.status === "delivered",
        approved: false,
        paid: 0,
        adjustment: 0,
        attendanceDeduction: 0,
      };
      if (old) Object.assign(old, entry);
      else s.earnings.push(entry);
    }
  // Keep recorded payouts and manual adjustments intact when attendance is corrected.
  // The separate deduction makes repeated reconciliation idempotent and reversible.
  for (const e of s.earnings) {
    const lesson = byId(s.sessions, e.sessionId);
    const factor = lesson.attendancePayFactor ?? 1;
    const manualAdjustment =
      e.adjustment + (e.attendanceDeduction ?? 0) + (e.cancellationDeduction ?? 0);
    const deduction = Math.round(Math.max(0, e.amount + manualAdjustment) * (1 - factor));
    const cancellation = lesson.teacherPay
      ? 0
      : Math.max(0, e.amount + manualAdjustment - deduction);
    e.adjustment = manualAdjustment - deduction - cancellation;
    e.attendanceDeduction = deduction;
    e.cancellationDeduction = cancellation;
  }
  for (const e of s.earnings)
    if (!e.committed && !e.agreed && !byId(s.sessions, e.sessionId).teachers.includes(e.teacherId))
      e.amount = 0;
}

export function unpricedCourses(s: State, studentId?: string): string[] {
  const missing = new Set<string>();
  for (const l of s.sessions.filter(
    (l) => l.status !== "cancelled" && course(s, l.courseId).status === "active",
  ))
    for (const student of new Set(
      s.enrollments
        .filter((e) => e.courseId === l.courseId && (!studentId || e.studentId === studentId))
        .map((e) => e.studentId),
    ))
      if (
        enrolled(s, student, l.courseId, l.date) &&
        !resolveTerm(s, l, student) &&
        !s.obligations.some(
          (o) =>
            o.studentId === student && o.sessionIds.includes(l.id) && (o.committed || o.override),
        )
      )
        missing.add(l.courseId);
  return [...missing];
}

export function issues(s: State, _now: string) {
  const result: string[] = [];
  const sessions = s.sessions
    .filter((l) => l.status !== "cancelled" && course(s, l.courseId).status === "active")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (let i = 0; i < sessions.length; i++) {
    const a = sessions[i],
      owner = course(s, a.courseId),
      resource = s.resources.find((r) => r.id === a.resourceId);
    const label = `${owner.name} · ${owner.subjects.find((x) => x.id === a.subjectId)?.name ?? "Lesson"} · ${localTime(a.startsAt, a.timezone).replace("T", " ")}`;
    if (a.date < owner.start || (owner.end && a.date > owner.end))
      result.push(
        `${label}: exception is outside regular course dates; keep as a makeup, move, or cancel explicitly`,
      );
    if (!a.teachers.length) result.push(`${label}: lesson has no teacher`);
    for (const teacher of a.teachers)
      if (
        !s.rates.some(
          (r) => r.courseId === a.courseId && r.teacherId === teacher && inPeriod(a.date, r),
        )
      )
        result.push(`${label}: teacher rate is not set`);
    const students = new Set(
      s.enrollments
        .filter((e) => enrolled(s, e.studentId, a.courseId, a.date) && e.courseId === a.courseId)
        .map((e) => e.studentId),
    );
    if (resource && students.size > resource.capacity)
      result.push(`${label}: ${resource.name} capacity is exceeded`);
    for (const student of students)
      if (!resolveTerm(s, a, student)) result.push(`${label}: student tuition is not set`);
    for (let j = i + 1; j < sessions.length; j++) {
      const b = sessions[j];
      if (
        Date.parse(b.startsAt) >=
        Date.parse(a.startsAt) + (a.minutes + (resource?.bufferMinutes ?? 0)) * 60000
      )
        break;
      if (
        a.courseId === b.courseId ||
        a.teachers.some((t) => b.teachers.includes(t)) ||
        (a.resourceId && a.resourceId === b.resourceId)
      )
        result.push(`${label}: overlapping cohort, teacher, or room lessons`);
    }
  }
  for (const e of s.earnings.filter((e) => e.paid > (e.recovered ?? 0))) {
    const l = s.sessions.find((l) => l.id === e.sessionId);
    if (l && (l.status === "cancelled" || !l.teacherPay) && e.amount + e.adjustment > 0)
      result.push(
        `${course(s, e.courseId).name} · ${l.date}: paid teacher compensation needs an explicit keep-payment or recovery adjustment`,
      );
  }
  return [...new Set(result)];
}

export function findReplacement(s: State, lesson: Session, now: string) {
  const owner = course(s, lesson.courseId);
  const last = s.sessions
    .filter(
      (l) =>
        l.courseId === owner.id && l.subjectId === lesson.subjectId && l.status !== "cancelled",
    )
    .reduce(
      (day, l) => (l.date > day ? l.date : day),
      owner.end ?? localTime(now, owner.timezone).slice(0, 10),
    );
  const plans = s.plans.filter((p) => p.courseId === owner.id && p.subjectId === lesson.subjectId);
  const learners = [
    ...new Set(
      s.enrollments
        .filter((e) => e.courseId === owner.id && enrolled(s, e.studentId, owner.id, lesson.date))
        .map((e) => e.studentId),
    ),
  ];
  let best: {
    series: string;
    anchorDate: string;
    startsAt: string;
    offset: number;
    date: string;
    time: string;
    timezone: string;
    minutes: number;
    teachers: string[];
    subjectId: string;
    resourceId: string | null;
  } | null = null;
  // Compare actual instants when several cohort rules offer a replacement.
  for (let offset = -1; offset <= 1095 && (!best || offset <= best.offset + 2); offset++) {
    const day = addDays(last, offset);
    for (const series of new Set(plans.map((p) => p.series))) {
      const plan = plans
        .filter((p) => p.series === series && inPeriod(day, p))
        .sort((a, b) => Number(b.temporary) - Number(a.temporary))[0];
      if (
        !plan ||
        plan.paused ||
        !plan.teachers.length ||
        !plan.days.includes(new Date(`${day}T12:00Z`).getUTCDay())
      )
        continue;
      const week = Math.floor(
        distance(
          day,
          addDays(plan.anchor, -((new Date(`${plan.anchor}T12:00Z`).getUTCDay() + 6) % 7)),
        ) / 7,
      );
      if (((week % plan.every) + plan.every) % plan.every !== 0) continue;
      let startsAt: string;
      try {
        startsAt = instantFor(`${day}T${plan.time}`, owner.timezone);
      } catch {
        continue;
      }
      const timezone = owner.timezone;
      const wall = localTime(startsAt, timezone),
        date = wall.slice(0, 10);
      if (date <= last || startsAt <= now || (best && startsAt >= best.startsAt)) continue;
      // A teacher cancellation cannot silently drop learners or change payroll policy.
      if (learners.some((id) => !enrolled(s, id, owner.id, date))) continue;
      if (
        plan.teachers.some(
          (id) =>
            s.rates.some(
              (r) => r.courseId === owner.id && r.teacherId === id && inPeriod(lesson.date, r),
            ) &&
            !s.rates.some(
              (r) => r.courseId === owner.id && r.teacherId === id && inPeriod(date, r),
            ),
        )
      )
        continue;
      const start = Date.parse(startsAt),
        end = start + lesson.minutes * 60000;
      const room = s.resources.find((r) => r.id === plan.resourceId);
      if (
        room &&
        new Set(
          s.enrollments
            .filter((e) => e.courseId === owner.id && enrolled(s, e.studentId, owner.id, date))
            .map((e) => e.studentId),
        ).size > room.capacity
      )
        continue;
      if (
        s.sessions.some(
          (l) =>
            l.status !== "cancelled" &&
            l.id !== lesson.id &&
            (l.courseId === owner.id ||
              l.teachers.some((t) => plan.teachers.includes(t)) ||
              (plan.resourceId && l.resourceId === plan.resourceId)) &&
            start <
              Date.parse(l.startsAt) +
                (l.minutes + (s.resources.find((r) => r.id === l.resourceId)?.bufferMinutes ?? 0)) *
                  60000 &&
            end + (room?.bufferMinutes ?? 0) * 60000 > Date.parse(l.startsAt),
        )
      )
        continue;
      best = {
        series: plan.series,
        anchorDate: day,
        startsAt,
        offset,
        date,
        time: wall.slice(11),
        timezone,
        minutes: lesson.minutes,
        teachers: plan.teachers,
        subjectId: plan.subjectId,
        resourceId: plan.resourceId,
      };
    }
  }
  requireValue(
    best,
    "No replacement is available within three years. Ask an administrator to update the schedule.",
  );
  const { startsAt, offset, ...replacement } = best;
  return replacement;
}

function applyOne(
  s: State,
  cmd: Command,
  now: string,
  actor: string,
  defer = false,
  learningRecordIds: ReadonlySet<string> = new Set(),
) {
  const d = cmd.data,
    c = cmd.courseId ? course(s, cmd.courseId) : null;
  requireValue(
    cmd.id && cmd.reason.trim() && cmd.reason.length <= 1000,
    "Enter a reason for the change",
  );
  const historical = d.historical === true;
  const checkPast = (day: string) => {
    requireValue(
      !s.closedThrough || day > s.closedThrough,
      "This period is closed. Post a current adjustment instead",
    );
    requireValue(
      day >= localTime(now, c?.timezone ?? "Asia/Dubai").slice(0, 10) || historical,
      "Review this as a historical correction",
    );
  };
  if (cmd.type.startsWith("session.") && cmd.type !== "session.add" && d.id) {
    const l = byId(s.sessions, d.id);
    checkPast(l.date);
    requireValue(
      l.startsAt > now || historical,
      "This lesson has started. Review this as a historical correction",
    );
  }
  if (cmd.type === "plan.set") {
    const p = s.plans.find((p) => p.series === d.series);
    requireValue(!p || p.courseId === c?.id, "This series belongs to another cohort");
  }
  if (c && ["plan.set", "session.add", "session.edit"].includes(cmd.type))
    requireValue(
      d.timezone === undefined || d.timezone === c.timezone,
      "Timetables and lessons must use the cohort timezone. Refresh the editor.",
    );
  if (
    c?.status === "finished" &&
    /^(plan\.|enrollment\.set$|session\.(add|replace|split|merge)$)/.test(cmd.type)
  )
    requireValue(false, "Reopen this finished cohort before adding students or scheduling lessons");
  switch (cmd.type) {
    case "course.create": {
      requireValue(
        d.learningFeatures === undefined || validLearningFeatures(d.learningFeatures),
        "Choose valid cohort scoring options",
      );
      const entry: Course = {
        createdBy: actor,
        managerIds: [],
        id: d.id ?? cmd.id,
        name: d.name,
        learningFeatures: learningFeatures(d.learningFeatures),
        ...(d.languageCode !== undefined ? { languageCode: d.languageCode } : {}),
        start: d.start,
        end: d.end || null,
        timezone: d.timezone ?? "Asia/Dubai",
        status: "draft",
        endRule: d.endRule ?? "date",
        target: d.target ?? 0,
        subjects: d.subjects ?? [],
        dueDays: d.dueDays ?? 0,
        payExcusedStudents: d.payExcusedStudents ?? false,
      };
      unique(s.courses, entry);
      break;
    }
    case "course.managers":
      requireValue(c, "Choose a cohort");
      requireValue(
        Array.isArray(d.teacherIds) &&
          d.teacherIds.every((id: unknown) => typeof id === "string" && id.length > 0) &&
          new Set(d.teacherIds).size === d.teacherIds.length,
        "Choose distinct teacher accounts to manage this cohort",
      );
      c.managerIds = [...d.teacherIds];
      break;
    case "course.edit":
      requireValue(c, "Choose a cohort");
      if (d.start && d.start !== c.start) {
        requireValue(validDate(d.start), "Choose a valid beginning date");
        checkPast(d.start < c.start ? d.start : c.start);
        alignCourseBeginning(s, c, d.start);
      }
      Object.assign(
        c,
        Object.fromEntries(
          Object.entries(d).filter(([k]) =>
            [
              "name",
              "level",
              "languageCode",
              "color",
              "start",
              "end",
              "endRule",
              "target",
              "dueDays",
              "payExcusedStudents",
              "subjects",
            ].includes(k),
          ),
        ),
      );
      break;
    case "course.timezone": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      new Intl.DateTimeFormat("en", { timeZone: d.timezone });
      retimeCohort(s, c, d.timezone, now, {
        from: d.from,
        preserveInstant: d.preserveInstant === true,
        id: cmd.id,
      });
      break;
    }
    case "course.status":
      requireValue(c && COHORT_STATUSES.includes(d.status), "Choose a valid cohort status");
      requireValue(
        d.status !== "draft" || c.status === "draft",
        "Save a draft revision instead of unpublishing an active cohort",
      );
      requireValue(
        d.status !== "finished" || c.status !== "draft",
        "Publish this draft before marking it as finished",
      );
      c.status = d.status;
      if (d.status === "finished")
        deprecateFinishedCourseRecords(
          s,
          c.id,
          localTime(now, c.timezone).slice(0, 10),
          now,
          learningRecordIds,
          cmd.reason,
        );
      break;
    case "course.clone": {
      requireValue(c, "Choose a cohort");
      const id = d.id ?? cmd.id,
        delta = distance(d.start, c.start);
      unique(s.courses, {
        ...structuredClone(c),
        createdBy: actor,
        managerIds: [],
        id,
        name: d.name,
        start: d.start,
        end: c.end ? addDays(c.end, delta) : null,
        status: "draft",
      });
      for (const p of s.plans.filter((p) => p.courseId === c.id))
        s.plans.push({
          ...structuredClone(p),
          id: `${id}/${p.id}`,
          series: `${id}/${p.series}`,
          courseId: id,
          from: addDays(p.from, delta),
          until: p.until ? addDays(p.until, delta) : null,
          anchor: addDays(p.anchor, delta),
        });
      for (const t of s.terms.filter((t) => t.courseId === c.id && !t.studentId))
        s.terms.push({
          ...t,
          id: `${id}/${t.id}`,
          courseId: id,
          from: addDays(t.from, delta),
          until: t.until ? addDays(t.until, delta) : null,
        });
      break;
    }
    case "course.reorganize":
    case "course.merge": {
      requireValue(c, "Choose a source cohort");
      checkPast(d.from);
      const sources =
        cmd.type === "course.merge" ? (d.sourceIds as string[]).map((id) => course(s, id)) : [c];
      requireValue(
        sources.length > 0 && new Set(sources.map((x) => x.id)).size === sources.length,
        "Choose distinct source cohorts",
      );
      const learners = [
        ...new Set(
          s.enrollments
            .filter(
              (e) => sources.some((x) => x.id === e.courseId) && (!e.until || e.until > d.from),
            )
            .map((e) => e.studentId),
        ),
      ];
      const targets =
        cmd.type === "course.merge" ? [{ id: d.id, name: d.name, students: learners }] : d.targets;
      requireValue(
        Array.isArray(targets) &&
          targets.length > 0 &&
          targets.every((t) => t.id && t.name && Array.isArray(t.students)),
        "Define destination cohorts and students",
      );
      const mapped = targets.flatMap((t) => t.students);
      requireValue(
        new Set(mapped).size === mapped.length &&
          mapped.length === learners.length &&
          learners.every((id) => mapped.includes(id)),
        "Map every participating student to exactly one destination cohort",
      );
      requireValue(
        !s.sessions.some(
          (l) =>
            sources.some((x) => x.id === l.courseId) &&
            l.date >= d.from &&
            (l.exception || l.status === "delivered") &&
            l.status !== "cancelled",
        ),
        "Resolve future exceptional or delivered lessons before reorganizing cohorts",
      );
      for (const target of targets) {
        applyOne(
          s,
          {
            ...cmd,
            type: "course.clone",
            data: { id: target.id, name: target.name, start: c.start },
          },
          now,
          actor,
        );
        const next = course(s, target.id);
        next.start = d.from;
        next.status = c.status;
        if (c.endRule !== "date")
          next.target = s.sessions
            .filter((l) => l.courseId === c.id && l.date >= d.from && l.status !== "cancelled")
            .reduce((n, l) => n + (c.endRule === "minutes" ? l.minutes : 1), 0);
        for (const studentId of target.students)
          s.enrollments.push({
            id: `${cmd.id}/${target.id}/${studentId}`,
            courseId: target.id,
            studentId,
            ...mergedEnrollment(
              s.enrollments.filter(
                (e) => e.studentId === studentId && sources.some((x) => x.id === e.courseId),
              ),
              d.from,
            ),
          });
      }
      for (const source of sources) {
        requireValue(
          d.from > source.start,
          "The reorganization must follow the source beginning date",
        );
        source.end = addDays(d.from, -1);
        source.endRule = "date";
        for (const e of s.enrollments.filter(
          (e) => e.courseId === source.id && (!e.until || e.until > d.from),
        )) {
          if (e.from >= d.from) e.pauses = [{ from: e.from, until: e.until }];
          else e.until = d.from;
        }
      }
      break;
    }
    case "plan.set": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      const p: Plan = {
        id: cmd.id,
        series: d.series ?? cmd.id,
        courseId: c.id,
        subjectId: d.subjectId,
        from: d.from,
        until: d.until || null,
        days: d.days,
        time: d.time,
        minutes: d.minutes,
        timezone: c.timezone,
        every: d.every ?? 1,
        anchor: d.anchor ?? d.from,
        temporary: d.temporary ?? false,
        paused: d.paused ?? false,
        teachers: d.teachers ?? [],
        resourceId: d.resourceId ?? null,
      };
      period(p);
      requireValue(!p.temporary || p.until, "Temporary changes need an ending date");
      if (p.temporary)
        requireValue(
          !s.plans.some((x) => x.series === p.series && x.temporary && overlaps(x, p)),
          "This temporary plan overlaps another temporary change. Edit or remove that change first",
        );
      replacePeriod(s.plans, p, (x) => x.series === p.series && x.temporary === p.temporary);
      break;
    }
    case "plan.remove": {
      const p = byId(s.plans, d.id);
      requireValue(p.courseId === c?.id, "Choose a plan in this cohort");
      checkPast(p.from);
      s.plans = s.plans.filter((x) => x.id !== p.id);
      break;
    }
    case "enrollment.set": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      const e: Enrollment = {
        id: d.id ?? cmd.id,
        courseId: c.id,
        studentId: d.studentId,
        from: d.from,
        until: d.until || null,
        pauses: d.pauses ?? [],
      };
      period(e);
      e.pauses.forEach(period);
      requireValue(
        !s.enrollments.some(
          (x) =>
            x.id !== e.id &&
            x.courseId === e.courseId &&
            x.studentId === e.studentId &&
            overlaps(x, e),
        ),
        "This student already has an overlapping enrollment",
      );
      s.enrollments = s.enrollments.filter((x) => x.id !== e.id);
      s.enrollments.push(e);
      break;
    }
    case "enrollment.end": {
      const e = byId(s.enrollments, d.id);
      requireValue(e.courseId === c?.id, "Choose an enrollment in this cohort");
      checkPast(d.until);
      requireValue(
        validDate(d.until) && d.until > e.from && (!e.until || d.until <= e.until),
        "Choose a leaving date after the joining date and within the enrollment",
      );
      e.until = d.until;
      e.pauses = e.pauses
        .filter((p) => p.from < d.until)
        .map((p) => ({ ...p, until: !p.until || p.until > d.until ? d.until : p.until }));
      break;
    }
    case "enrollment.pause": {
      const e = byId(s.enrollments, d.id);
      requireValue(e.courseId === c?.id, "Choose an enrollment in this cohort");
      checkPast(d.from);
      const p = { from: d.from, until: d.until || null };
      period(p);
      requireValue(
        p.from >= e.from && (!e.until || (p.until && p.until <= e.until)),
        "The pause must fit inside enrollment",
      );
      requireValue(!e.pauses.some((x) => overlaps(x, p)), "This pause overlaps an existing pause");
      e.pauses.push(p);
      break;
    }
    case "enrollment.resume": {
      const e = byId(s.enrollments, d.id);
      requireValue(e.courseId === c?.id, "Choose an enrollment in this cohort");
      checkPast(d.from);
      const p = e.pauses.find((p) => inPeriod(d.from, p));
      requireValue(p, "There is no pause on this date");
      if (p.from === d.from) e.pauses = e.pauses.filter((x) => x !== p);
      else p.until = d.from;
      break;
    }
    case "session.attendance": {
      const l = byId(s.sessions, d.id);
      requireValue(
        l.courseId === c?.id && enrolled(s, d.studentId, l.courseId, l.date),
        "Choose a participating student",
      );
      requireValue(
        ["present", "late", "absent", "excused"].includes(d.status),
        "Choose a valid attendance outcome",
      );
      requireValue(
        l.status !== "cancelled",
        "Restore the cancelled lesson before recording attendance",
      );
      l.attendance = {
        ...l.attendance,
        [d.studentId]: { status: d.status, charge: d.charge ?? d.status !== "excused" },
      };
      const students = [
        ...new Set(
          s.enrollments
            .filter(
              (e) => e.courseId === l.courseId && enrolled(s, e.studentId, l.courseId, l.date),
            )
            .map((e) => e.studentId),
        ),
      ];
      const excused = students.filter((id) => l.attendance?.[id]?.status === "excused").length;
      l.attendancePayFactor = c?.payExcusedStudents
        ? 1
        : (students.length - excused) / students.length;
      if (
        l.status === "planned" &&
        students.length > 0 &&
        students.every((id) => l.attendance?.[id])
      )
        l.status = "delivered";
      break;
    }
    case "course.subject": {
      requireValue(c, "Choose a cohort");
      if (d.remove) {
        checkPast(d.from);
        for (const p of s.plans.filter(
          (x) => x.courseId === c.id && x.subjectId === d.id && (!x.until || x.until > d.from),
        )) {
          if (p.from >= d.from) s.plans = s.plans.filter((x) => x !== p);
          else p.until = d.from;
        }
      } else {
        requireValue(d.name?.trim(), "Enter a subject name");
        const subject = c.subjects.find((x) => x.id === d.id);
        if (subject) subject.name = d.name;
        else c.subjects.push({ id: d.id ?? cmd.id, name: d.name });
      }
      break;
    }
    case "balance.opening": {
      requireValue(c && d.provenance?.trim(), "Describe the source of the opening balance");
      money({ amount: d.amount, currency: d.currency });
      requireValue(
        s.enrollments.some((e) => e.courseId === c.id && e.studentId === d.studentId),
        "Choose a student account",
      );
      unique(s.events, {
        id: cmd.id,
        kind: "opening",
        date: now.slice(0, 10),
        amount: d.amount,
        currency: d.currency,
        payer: "",
        reference: d.provenance,
        source: null,
        status: "settled",
        legs: [
          {
            courseId: c.id,
            studentId: d.studentId,
            amount: d.debt ? -d.amount : d.amount,
            currency: d.currency,
          },
        ],
        reason: cmd.reason,
      });
      break;
    }
    case "tuition.convert": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      requireValue(
        !s.obligations.some(
          (o) =>
            o.courseId === c.id &&
            o.active &&
            o.basis === "month" &&
            (!d.studentId || o.studentId === d.studentId) &&
            o.billingPeriod &&
            o.billingPeriod.from < d.from &&
            (!o.billingPeriod.until || d.from < o.billingPeriod.until),
        ),
        "Convert monthly agreements at a calendar-month boundary; use an explicit adjustment for the current month",
      );
      const affected = s.obligations.filter(
        (o) =>
          o.courseId === c.id &&
          o.active &&
          o.date >= d.from &&
          (!d.studentId || o.studentId === d.studentId),
      );
      requireValue(
        Array.isArray(d.ids) &&
          affected.length === d.ids.length &&
          affected.every((o) => d.ids.includes(o.id)),
        "Select every affected obligation explicitly before converting the purchase model",
      );
      requireValue(
        affected.every((o) => !o.committed) || d.releaseCommitments === true,
        "Committed purchases need an explicit credit adjustment before converting their agreement",
      );
      if (d.releaseCommitments)
        for (const o of affected.filter((o) => o.committed)) o.adjustment = -o.amount;
      for (const o of affected) {
        o.retired = true;
        o.active = false;
      }
      s.terms = s.terms.map((t) =>
        t.courseId === c.id &&
        t.studentId === (d.studentId || null) &&
        (!t.until || t.until > d.from)
          ? t.from < d.from
            ? { ...t, until: d.from }
            : { ...t, retired: true }
          : t,
      );
      applyOne(s, { ...cmd, type: "tuition.set" }, now, actor);
      break;
    }
    case "tuition.set": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      requireValue(
        d.percentOff === undefined && d.fixedOff === undefined && d.discountPercent === undefined,
        "Enter a discounted student price instead of a discount percentage or reduction",
      );
      const full = d.studentId ? cohortTuition(s, c.id, d.from, d.subjectId || null) : undefined;
      if (d.discountedAmount !== undefined) {
        if (d.studentId)
          requireValue(full, "Set a full cohort price before setting a discounted student price");
        money({ amount: d.discountedAmount, currency: d.currency });
        if (d.studentId)
          requireValue(
            d.currency === full!.currency &&
              (d.basis ?? "lesson") === full!.basis &&
              (d.units ?? 1) === full!.units,
            "Student prices must use the cohort currency and purchase model",
          );
        requireValue(
          d.discountedAmount <= (full?.amount ?? d.amount),
          "The discounted price cannot exceed the full cohort price",
        );
      }
      const t: Tuition = {
        id: cmd.id,
        courseId: c.id,
        studentId: d.studentId || null,
        subjectId: d.subjectId || null,
        from: d.from,
        until: d.until || null,
        amount: full && d.discountedAmount !== undefined ? full.amount : d.amount,
        ...(d.discountedAmount !== undefined ? { discountedAmount: d.discountedAmount } : {}),
        currency: d.currency,
        basis: d.basis ?? "lesson",
        units: d.units ?? 1,
        percentOff: 0,
        fixedOff: 0,
      };
      money(t);
      period(t);
      requireValue(
        t.basis !== "month" || !t.subjectId,
        "Monthly subscriptions cover the whole cohort; use a separate cohort for a separate subscription",
      );
      requireValue(
        !s.terms.some(
          (x) =>
            !x.retired &&
            x.courseId === t.courseId &&
            overlaps(x, t) &&
            ((t.basis === "month" && x.subjectId) || (x.basis === "month" && t.subjectId)),
        ),
        "Monthly subscriptions cannot overlap subject-specific pricing; end or convert that pricing first",
      );
      requireValue(
        !s.obligations.some(
          (o) =>
            o.courseId === t.courseId &&
            o.active &&
            (o.basis === "month"
              ? !o.billingPeriod?.until || o.billingPeriod.until > t.from
              : o.date >= t.from) &&
            (!t.studentId || o.studentId === t.studentId) &&
            o.basis !== t.basis &&
            (o.basis === "month" || t.basis === "month"),
        ),
        "Changing the purchase model requires an explicit conversion of existing obligations",
      );
      requireValue(
        !s.terms.some(
          (x) =>
            !x.retired &&
            x.courseId === t.courseId &&
            x.studentId === t.studentId &&
            x.subjectId === t.subjectId &&
            overlaps(x, t) &&
            x.basis !== t.basis,
        ) || !s.obligations.some((o) => o.courseId === t.courseId && o.active),
        "Changing the purchase model requires an explicit conversion of existing obligations",
      );
      replacePeriod(
        s.terms,
        t,
        (x) =>
          x.courseId === t.courseId && x.studentId === t.studentId && x.subjectId === t.subjectId,
        true,
      );
      if (!t.studentId && t.discountedAmount !== undefined) {
        // A cohort-wide discount explicitly replaces personal and subject prices in
        // this window. Keep their earlier/later versions.
        const scopes = new Map<string, Pick<Tuition, "studentId" | "subjectId">>();
        for (const old of s.terms) {
          if (
            old.retired ||
            old.courseId !== t.courseId ||
            !overlaps(old, t) ||
            (!old.studentId && !old.subjectId) ||
            (t.subjectId && old.subjectId && old.subjectId !== t.subjectId)
          )
            continue;
          requireValue(
            old.basis === t.basis ||
              !s.obligations.some((o) => o.courseId === t.courseId && o.active),
            "Changing the purchase model requires an explicit conversion of existing obligations",
          );
          const scope = { studentId: old.studentId, subjectId: t.subjectId ?? old.subjectId };
          if (!scope.studentId && scope.subjectId === t.subjectId) continue;
          scopes.set(JSON.stringify(scope), scope);
        }
        for (const scope of scopes.values()) {
          replacePeriod(
            s.terms,
            {
              ...t,
              ...scope,
              id: `${t.id}/student/${scope.studentId ?? "all"}/subject/${scope.subjectId ?? "all"}`,
            },
            (old) =>
              old.courseId === t.courseId &&
              old.studentId === scope.studentId &&
              old.subjectId === scope.subjectId,
            true,
          );
        }
      }
      // A dated tuition edit is an explicit price correction, including purchases
      // already funded or delivered. Ordinary reconciliation still protects their
      // snapshots from unrelated schedule, receipt, and enrollment changes.
      const sessions = new Map(s.sessions.map((l) => [l.id, l]));
      for (const o of s.obligations) {
        if (
          !o.active ||
          o.retired ||
          !o.committed ||
          o.courseId !== t.courseId ||
          (t.studentId && o.studentId !== t.studentId)
        )
          continue;
        const lessons = o.sessionIds.map((id) => sessions.get(id)).filter((l): l is Session => !!l);
        const first = lessons
          .filter(
            (l) =>
              l.studentCharge &&
              l.attendance?.[o.studentId]?.charge !== false &&
              (l.status !== "cancelled" || l.exception) &&
              enrolled(s, o.studentId, l.courseId, l.date),
          )
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
        // Packages, course fees, and subscriptions retain their purchase boundary.
        const date = o.basis === "month" ? o.date : first?.date;
        if (!date || !inPeriod(date, t) || (t.subjectId && first?.subjectId !== t.subjectId))
          continue;
        const resolved = resolveTerm(
          s,
          { courseId: o.courseId, date, subjectId: first?.subjectId ?? "" },
          o.studentId,
        );
        // Currency conversion remains a separate operation for committed money.
        if (!resolved || resolved.currency !== o.currency) continue;
        requireValue(
          (o.basis ?? s.terms.find((x) => x.id === o.termId)?.basis) === resolved.basis,
          "Changing the purchase model requires ending the old agreement and explicitly mapping existing obligations",
        );
        o.amount = tuitionAmount(
          resolved,
          first?.predecessors.length
            ? lessons.filter((l) => !l.predecessors.length).reduce((n, l) => n + l.minutes, 0)
            : (first?.minutes ?? 0),
        );
        o.termId = resolved.id;
        o.override = null;
      }
      break;
    }
    case "tuition.remove": {
      const t = byId(s.terms, d.id);
      requireValue(t.courseId === c?.id, "Choose tuition in this cohort");
      t.retired = true;
      break;
    }
    case "tuition.scope": {
      money({ amount: d.amount, currency: d.currency });
      requireValue(Number.isInteger(d.count) && d.count > 0, "Choose a positive number of lessons");
      const selected = s.obligations
        .filter(
          (o) =>
            o.courseId === c?.id &&
            o.studentId === d.studentId &&
            !o.committed &&
            o.active &&
            o.date >= d.from,
        )
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        .slice(0, d.count);
      requireValue(
        selected.length === d.count,
        "There are fewer eligible uncommitted obligations than requested",
      );
      for (const o of selected) {
        o.override = { amount: d.amount, currency: d.currency };
        Object.assign(o, o.override);
      }
      break;
    }
    case "session.add": {
      requireValue(c, "Choose a cohort");
      checkPast(d.date);
      unique(s.sessions, {
        id: d.id ?? cmd.id,
        courseId: c.id,
        subjectId: d.subjectId,
        series: null,
        date: d.date,
        startsAt: instantFor(`${d.date}T${d.time}`, c.timezone, d.offsetMinutes),
        timezone: c.timezone,
        minutes: d.minutes,
        actualMinutes: null,
        teachers: d.teachers ?? [],
        resourceId: d.resourceId ?? null,
        status: "planned",
        exception: true,
        predecessors: d.predecessors ?? [],
        studentCharge: true,
        teacherPay: true,
        reason: cmd.reason,
      });
      break;
    }
    case "session.reschedule":
    case "session.edit": {
      const l = byId(s.sessions, d.id);
      requireValue(l.courseId === c?.id, "Choose a lesson in this cohort");
      if (cmd.type === "session.reschedule") {
        requireValue(
          c?.status === "active" && l.status !== "cancelled",
          "Choose an assigned lesson that has not been cancelled",
        );
        requireValue(
          validDate(d.date) && /^\d{2}:\d{2}$/.test(d.time ?? ""),
          "Choose a new lesson date and time",
        );
        requireValue(
          instantFor(`${d.date}T${d.time}`, c.timezone) > now,
          "Choose a future lesson date and time",
        );
        requireValue(
          instantFor(`${d.date}T${d.time}`, c.timezone) !== l.startsAt,
          "Choose a different lesson date or time",
        );
        requireValue(
          d.date >= c.start && (!c.end || d.date <= c.end),
          "Choose a lesson date within the cohort dates",
        );
        const start = Date.parse(instantFor(`${d.date}T${d.time}`, c.timezone));
        const buffer =
          s.resources.find((resource) => resource.id === l.resourceId)?.bufferMinutes ?? 0;
        requireValue(
          !s.sessions.some(
            (other) =>
              other.id !== l.id &&
              other.status !== "cancelled" &&
              (other.courseId === l.courseId ||
                other.teachers.some((teacher) => l.teachers.includes(teacher)) ||
                (l.resourceId && other.resourceId === l.resourceId)) &&
              start <
                Date.parse(other.startsAt) +
                  (other.minutes +
                    (s.resources.find((resource) => resource.id === other.resourceId)
                      ?.bufferMinutes ?? 0)) *
                    60000 &&
              start + (l.minutes + buffer) * 60000 > Date.parse(other.startsAt),
          ),
          "This time overlaps another lesson for the cohort, teacher, or room",
        );
      }
      checkPast(l.date);
      if (d.date) {
        checkPast(d.date);
        l.date = d.date;
      }
      if (d.preserveInstant && d.timezone) {
        l.timezone = d.timezone;
        l.date = localTime(l.startsAt, d.timezone).slice(0, 10);
      } else if (d.date || d.time || d.timezone) {
        l.timezone = d.timezone ?? l.timezone;
        l.startsAt = instantFor(
          `${l.date}T${d.time ?? localTime(l.startsAt, l.timezone).slice(11)}`,
          l.timezone,
          d.offsetMinutes,
        );
      }
      for (const k of [
        "minutes",
        "subjectId",
        "teachers",
        "resourceId",
        "actualMinutes",
        "teacherMinutes",
      ] as const)
        if (d[k] !== undefined) Object.assign(l, { [k]: d[k] });
      requireValue(
        c?.status !== "finished" || l.status === "cancelled" || l.startsAt <= now,
        "Reopen this finished cohort before adding students or scheduling lessons",
      );
      l.exception = true;
      l.reason = cmd.reason;
      break;
    }
    case "session.outcome": {
      const l = byId(s.sessions, d.id);
      requireValue(l.courseId === c?.id, "Choose a lesson in this cohort");
      checkPast(l.date);
      requireValue(
        ["planned", "delivered", "cancelled"].includes(d.status),
        "Choose a lesson outcome",
      );
      const descendants = new Set([l.id]);
      let previous = 0;
      while (previous !== descendants.size) {
        previous = descendants.size;
        for (const x of s.sessions)
          if (x.predecessors.some((id) => descendants.has(id))) descendants.add(x.id);
      }
      if (d.status === "planned")
        requireValue(
          !s.sessions.some(
            (x) => x.id !== l.id && descendants.has(x.id) && x.status === "delivered",
          ),
          "A replacement has already been delivered. Correct that delivery before restoring this lesson",
        );
      Object.assign(l, {
        status: d.status,
        cancelledWithoutReplacement: false,
        studentCharge: d.studentCharge ?? d.status !== "cancelled",
        teacherPay: d.teacherPay ?? d.status !== "cancelled",
        exception: true,
        reason: cmd.reason,
      });
      if (d.actualMinutes !== undefined) l.actualMinutes = d.actualMinutes;
      if (d.status === "planned")
        for (const x of s.sessions.filter(
          (x) => x.id !== l.id && descendants.has(x.id) && x.status !== "delivered",
        )) {
          x.status = "cancelled";
          x.studentCharge = false;
          x.teacherPay = false;
        }
      break;
    }
    case "session.cancel":
    case "session.cancel_replace":
    case "session.replace": {
      const l = byId(s.sessions, d.id);
      const automatic = cmd.type !== "session.replace";
      if (automatic)
        requireValue(
          c?.status === "active" && l.courseId === c.id && l.status !== "cancelled",
          "Choose an assigned lesson that has not been cancelled",
        );
      else
        requireValue(
          l.status !== "delivered" && l.courseId === c?.id,
          "Choose an undelivered lesson in this cohort",
        );
      requireValue(
        !s.sessions.some((x) => x.predecessors.includes(l.id) && x.status !== "cancelled"),
        "This lesson already has an active replacement",
      );
      const replacement = automatic ? findReplacement(s, l, now) : d;
      l.status = "cancelled";
      l.studentCharge = false;
      l.teacherPay = automatic ? false : (d.payOriginalTeacher ?? false);
      l.reason = cmd.reason;
      l.exception = true;
      applyOne(
        s,
        {
          ...cmd,
          id: `${cmd.id}/replacement`,
          type: "session.add",
          data: {
            ...l,
            ...replacement,
            id: `${cmd.id}/replacement`,
            predecessors: [l.id],
            minutes: automatic ? l.minutes : (replacement.minutes ?? l.minutes),
            teachers: replacement.teachers ?? l.teachers,
          },
        },
        now,
        actor,
        automatic && !c?.end,
      );
      if (automatic && !c?.end) {
        // Reserve the recurring occurrence when the rolling timetable reaches it.
        const added = byId(s.sessions, `${cmd.id}/replacement`);
        added.series = replacement.series;
        added.anchorDate = replacement.anchorDate;
      }
      break;
    }
    case "session.split": {
      const l = byId(s.sessions, d.id);
      requireValue(
        l.courseId === c?.id && l.status !== "delivered",
        "Only an undelivered lesson can be split",
      );
      requireValue(
        Array.isArray(d.parts) &&
          d.parts.length >= 2 &&
          d.parts.reduce((n: number, x: Pick<Session, "minutes">) => n + x.minutes, 0) ===
            l.minutes,
        "Split delivery must preserve the purchased duration",
      );
      l.status = "cancelled";
      l.studentCharge = false;
      l.teacherPay = false;
      l.exception = true;
      d.parts.forEach((part: Partial<Session>, index: number) =>
        applyOne(
          s,
          {
            ...cmd,
            type: "session.add",
            id: `${cmd.id}/${index}`,
            data: { ...l, ...part, id: `${cmd.id}/${index}`, predecessors: [l.id] },
          },
          now,
          actor,
        ),
      );
      break;
    }
    case "session.merge": {
      requireValue(
        Array.isArray(d.ids) && new Set(d.ids).size >= 2,
        "Choose at least two different lessons",
      );
      const lessons = d.ids.map((id: string) => byId(s.sessions, id));
      requireValue(
        lessons.every((l: Session) => l.courseId === c?.id && l.status !== "delivered"),
        "Only undelivered lessons in this cohort can merge",
      );
      for (const l of lessons) {
        l.status = "cancelled";
        l.studentCharge = false;
        l.teacherPay = false;
        l.exception = true;
      }
      applyOne(
        s,
        {
          ...cmd,
          type: "session.add",
          data: {
            ...lessons[0],
            ...d,
            id: cmd.id,
            minutes: lessons.reduce((n: number, l: Session) => n + l.minutes, 0),
            predecessors: d.ids,
          },
        },
        now,
        actor,
      );
      for (const o of s.obligations.filter((o) => o.sessionIds.some((id) => d.ids.includes(id))))
        o.sessionIds.push(cmd.id);
      break;
    }
    case "obligation.adjust": {
      const o = byId(s.obligations, d.id);
      requireValue(
        o.courseId === c?.id &&
          Number.isSafeInteger(d.amount) &&
          o.amount + o.adjustment + d.amount >= 0,
        "Adjustment cannot reduce the charge below zero",
      );
      o.adjustment += d.amount;
      break;
    }
    case "obligation.invoice":
      for (const id of d.ids) {
        const o = byId(s.obligations, id);
        requireValue(o.courseId === c?.id, "Choose charges in this cohort");
        o.committed = true;
        o.invoice = d.reference || cmd.id;
      }
      break;
    case "receipt.record": {
      money({ amount: d.amount, currency: d.currency });
      const today = localTime(now, c?.timezone ?? "Asia/Dubai").slice(0, 10);
      requireValue(
        d.amount > 0 && validDate(d.date) && d.date <= today,
        "Enter a positive receipt dated today or earlier",
      );
      requireValue(
        ["pending", "settled", "failed"].includes(d.status ?? "settled"),
        "Choose a payment status",
      );
      const legs: Leg[] = d.legs ?? [
        { courseId: c?.id, studentId: d.studentId, amount: d.amount, currency: d.currency },
      ];
      requireValue(
        legs.length &&
          legs.every((x) => x.currency === d.currency && x.amount > 0) &&
          legs.reduce((a, x) => a + x.amount, 0) === d.amount,
        "Receipt allocations must equal the receipt amount in its currency",
      );
      for (const leg of legs) {
        money(leg);
        course(s, leg.courseId);
        requireValue(
          s.enrollments.some((e) => e.courseId === leg.courseId && e.studentId === leg.studentId),
          "Allocate payments to an enrolled student account",
        );
      }
      unique(s.events, {
        id: d.id ?? cmd.id,
        kind: "receipt",
        date: d.date,
        amount: d.amount,
        currency: d.currency,
        payer: d.payer || d.studentId || "",
        reference: d.reference || cmd.id,
        source: null,
        status: d.status ?? "settled",
        legs,
        reason: cmd.reason,
      });
      break;
    }
    case "receipt.status": {
      const e = byId(s.events, d.id);
      requireValue(
        e.kind === "receipt" && e.status !== "settled" && ["settled", "failed"].includes(d.status),
        "Only a pending or failed receipt can be settled or failed",
      );
      e.status = d.status;
      break;
    }
    case "receipt.reverse":
    case "receipt.refund":
    case "receipt.chargeback": {
      const source = byId(s.events, d.id);
      requireValue(
        source.kind === "receipt" && source.status === "settled",
        "Choose a settled original receipt",
      );
      const used = -s.events
        .filter((e) => e.source === source.id && e.status === "settled")
        .reduce((n, e) => n + e.legs.reduce((a, l) => a + l.amount, 0), 0);
      const amount = d.amount ?? source.amount;
      requireValue(
        Number.isSafeInteger(amount) && amount > 0 && amount + used <= source.amount,
        "The refund or reversal exceeds the remaining original receipt",
      );
      requireValue(
        source.legs.length === 1 || d.legs,
        "Choose which student/cohort allocations to reverse",
      );
      const legs: Leg[] = d.legs ?? [{ ...source.legs[0], amount }];
      requireValue(
        legs.reduce((n, x) => n + x.amount, 0) === amount,
        "Correction allocations must equal the corrected amount",
      );
      for (const l of legs) {
        money(l);
        const original = source.legs
          .filter(
            (x) =>
              x.studentId === l.studentId && x.courseId === l.courseId && x.currency === l.currency,
          )
          .reduce((n, x) => n + x.amount, 0);
        const corrected = -s.events
          .filter((e) => e.source === source.id && e.status === "settled")
          .flatMap((e) => e.legs)
          .filter(
            (x) =>
              x.studentId === l.studentId && x.courseId === l.courseId && x.currency === l.currency,
          )
          .reduce((n, x) => n + x.amount, 0);
        const requested = legs
          .filter(
            (x) =>
              x.studentId === l.studentId && x.courseId === l.courseId && x.currency === l.currency,
          )
          .reduce((n, x) => n + x.amount, 0);
        requireValue(
          requested + corrected <= original,
          "Correction exceeds the remaining original allocation",
        );
      }
      if (cmd.type === "receipt.refund") {
        const accounts = balances(s, now);
        const requested = new Map<string, number>();
        for (const leg of legs) {
          const key = `${leg.studentId}|${leg.currency.trim().toUpperCase()}`;
          requested.set(key, (requested.get(key) ?? 0) + leg.amount);
        }
        for (const [key, amount] of requested) {
          const [studentId, currency] = key.split("|");
          requireValue(
            (accounts.find((a) => a.studentId === studentId && a.currency === currency)
              ?.sharedCredit ?? 0) >= amount,
            "Release the affected charge or choose an adjustment before refunding allocated money",
          );
        }
      }
      s.events.push({
        ...structuredClone(source),
        id: cmd.id,
        kind:
          cmd.type === "receipt.refund"
            ? "refund"
            : cmd.type === "receipt.chargeback"
              ? "chargeback"
              : "reversal",
        amount,
        source: source.id,
        date: now.slice(0, 10),
        legs: legs.map((l) => ({ ...l, amount: -l.amount })),
        reason: cmd.reason,
      });
      break;
    }
    case "credit.transfer": {
      requireValue(c && d.toCourseId !== c.id, "Choose a different destination cohort");
      money({ amount: d.amount, currency: d.currency });
      course(s, d.toCourseId);
      requireValue(
        s.enrollments.some((e) => e.courseId === d.toCourseId && e.studentId === d.studentId),
        "Enroll the student in the destination first",
      );
      requireValue(
        (balances(s, now).find(
          (a) => a.courseId === c.id && a.studentId === d.studentId && a.currency === d.currency,
        )?.sharedCredit ?? 0) >= d.amount,
        "Transfer exceeds available source credit",
      );
      s.events.push({
        id: cmd.id,
        kind: "transfer",
        date: now.slice(0, 10),
        amount: d.amount,
        currency: d.currency,
        payer: d.studentId,
        reference: cmd.id,
        source: null,
        status: "settled",
        legs: [
          { courseId: c.id, studentId: d.studentId, amount: -d.amount, currency: d.currency },
          {
            courseId: d.toCourseId,
            studentId: d.studentId,
            amount: d.amount,
            currency: d.currency,
          },
        ],
        reason: cmd.reason,
      });
      break;
    }
    case "enrollment.transfer": {
      requireValue(c, "Choose a cohort");
      checkPast(d.from);
      for (const e of s.enrollments.filter(
        (e) => e.courseId === c.id && e.studentId === d.studentId && inPeriod(d.from, e),
      ))
        e.until = d.from;
      applyOne(
        s,
        {
          ...cmd,
          id: `${cmd.id}/enroll`,
          type: "enrollment.set",
          courseId: d.toCourseId,
          data: { studentId: d.studentId, from: d.from, until: d.until ?? null },
        },
        now,
        actor,
      );
      reconcile(s, now);
      if (d.amount > 0)
        applyOne(s, { ...cmd, id: `${cmd.id}/credit`, type: "credit.transfer" }, now, actor);
      break;
    }
    case "rate.set": {
      requireValue(c, "Choose a cohort");
      const r: Rate = {
        id: cmd.id,
        courseId: c.id,
        teacherId: d.teacherId,
        from: d.from,
        until: d.until || null,
        amount: d.amount,
        currency: d.currency,
        basis: d.basis ?? "hour",
        minimum: d.minimum ?? 0,
        extra: d.extra ?? 0,
      };
      money(r);
      period(r);
      checkPast(r.from);
      replacePeriod(s.rates, r, (x) => x.courseId === r.courseId && x.teacherId === r.teacherId);
      break;
    }
    case "earning.approve":
    case "earning.pay":
    case "earning.adjust":
    case "earning.advance":
    case "earning.recover": {
      const e = byId(s.earnings, d.id);
      requireValue(e.courseId === c?.id, "Choose earnings in this cohort");
      if (cmd.type === "earning.advance") {
        requireValue(
          !e.committed &&
            Number.isSafeInteger(d.amount) &&
            d.amount > 0 &&
            e.paid + d.amount <= e.amount + e.adjustment,
          "Advance exceeds the agreed future earning",
        );
        e.agreed = true;
        e.approved = true;
        e.paid += d.amount;
      } else if (cmd.type === "earning.recover") {
        requireValue(
          Number.isSafeInteger(d.amount) &&
            d.amount > 0 &&
            d.amount <= e.paid - (e.recovered ?? 0) - e.amount - e.adjustment,
          "Recovery exceeds the overpayment",
        );
        e.recovered = (e.recovered ?? 0) + d.amount;
      } else if (cmd.type === "earning.adjust") {
        requireValue(
          Number.isSafeInteger(d.amount) && e.amount + e.adjustment + d.amount >= 0,
          "Invalid earning adjustment",
        );
        e.adjustment += d.amount;
      } else if (cmd.type === "earning.approve") {
        requireValue(e.committed, "Confirm lesson delivery first");
        e.approved = true;
      } else {
        requireValue(
          e.approved &&
            Number.isSafeInteger(d.amount) &&
            d.amount > 0 &&
            e.paid - (e.recovered ?? 0) + d.amount <= e.amount + e.adjustment,
          "Payout exceeds approved outstanding earnings",
        );
        e.paid += d.amount;
      }
      break;
    }
    case "resource.set": {
      const r: Resource = {
        id: d.id ?? cmd.id,
        name: d.name,
        capacity: d.capacity,
        bufferMinutes: d.bufferMinutes ?? 0,
      };
      s.resources = s.resources.filter((x) => x.id !== r.id);
      s.resources.push(r);
      break;
    }
    case "period.close":
      requireValue(
        validDate(d.date) && (!s.closedThrough || d.date >= s.closedThrough),
        "Choose a later closing date",
      );
      s.closedThrough = d.date;
      break;
    case "renew":
      break;
    default:
      throw new Error("Unknown course operation");
  }
  if (
    s.closedThrough &&
    ![
      "obligation.adjust",
      "earning.adjust",
      "receipt.record",
      "receipt.refund",
      "receipt.reverse",
      "receipt.chargeback",
      "period.close",
    ].includes(cmd.type)
  )
    requireValue(
      !d.from || d.from > s.closedThrough,
      "This period is closed. Post a current adjustment instead",
    );
  if (!defer) {
    validate(s);
    regenerate(s, now, new Set(historical && c ? [c.id] : []));
    reconcile(s, now);
  }
}

function validate(s: State) {
  for (const c of s.courses) {
    requireValue(COHORT_STATUSES.includes(c.status), "Choose a valid cohort status");
    requireValue(
      c.learningFeatures === undefined || validLearningFeatures(c.learningFeatures),
      "Choose valid cohort scoring options",
    );
    requireValue(
      c.languageCode === undefined || validCourseLanguage(c.languageCode),
      "Choose a course language from the language list",
    );
    requireValue(
      new Set(c.subjects.map((x) => x.id)).size === c.subjects.length &&
        new Set(c.subjects.map((x) => x.name.trim().toLowerCase())).size === c.subjects.length &&
        c.subjects.every((x) => x.name.trim()),
      "Subject names and identities must be distinct",
    );
    requireValue(
      c.name?.trim() && validDate(c.start) && (!c.end || (validDate(c.end) && c.end >= c.start)),
      "Enter a cohort name and valid dates",
    );
    requireValue(
      ["date", "sessions", "minutes"].includes(c.endRule) &&
        (c.endRule === "date" || (Number.isInteger(c.target) && c.target > 0)),
      "Enter a positive teaching target",
    );
    requireValue(
      c.payExcusedStudents === undefined || typeof c.payExcusedStudents === "boolean",
      "Choose a valid excused attendance pay policy",
    );
    new Intl.DateTimeFormat("en", { timeZone: c.timezone });
    requireValue(
      Number.isInteger(c.dueDays) && c.dueDays >= 0 && c.dueDays <= 365,
      "Payment lead time must be 0–365 days",
    );
  }
  for (const p of s.plans) {
    requireValue(
      p.timezone === course(s, p.courseId).timezone && p.displayTimezone === undefined,
      "Timetables must use the cohort timezone",
    );
    period(p);
    requireValue(
      Number.isInteger(p.minutes) &&
        p.minutes >= 15 &&
        p.minutes <= 1440 &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time),
      "Choose a valid lesson time and duration",
    );
    requireValue(
      p.days.length > 0 &&
        new Set(p.days).size === p.days.length &&
        p.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      "Choose distinct weekdays",
    );
    requireValue(
      Number.isInteger(p.every) && p.every >= 1 && p.every <= 52 && validDate(p.anchor),
      "Choose a valid recurrence interval and anchor",
    );
  }
  for (const l of s.sessions) {
    requireValue(
      l.timezone === course(s, l.courseId).timezone,
      "Lessons must use the cohort timezone",
    );
    requireValue(
      !l.resourceId || s.resources.some((r) => r.id === l.resourceId),
      "Choose an existing room or online resource",
    );
    requireValue(
      Number.isInteger(l.minutes) && l.minutes >= 15 && l.minutes <= 1440,
      "Lesson duration must be 15–1440 minutes",
    );
    requireValue(
      new Set(l.teachers).size === l.teachers.length,
      "A teacher cannot be assigned twice to a lesson",
    );
    requireValue(
      course(s, l.courseId).subjects.some((x) => x.id === l.subjectId),
      "Choose a subject belonging to this cohort",
    );
    if (l.teacherMinutes)
      for (const [id, minutes] of Object.entries(l.teacherMinutes))
        requireValue(
          l.teachers.includes(id) &&
            Number.isInteger(minutes) &&
            minutes >= 0 &&
            minutes <= l.minutes,
          "Teacher participation must fit the lesson",
        );
    if (l.actualMinutes !== null)
      requireValue(
        Number.isInteger(l.actualMinutes) && l.actualMinutes >= 0 && l.actualMinutes <= l.minutes,
        "Actual delivery must fit the booked duration",
      );
  }
  for (const t of s.terms) {
    money(t);
    period(t);
    if (t.discountedAmount !== undefined) {
      money({ amount: t.discountedAmount, currency: t.currency });
      requireValue(
        t.discountedAmount <= t.amount && t.percentOff === 0 && t.fixedOff === 0,
        "Choose a valid discounted student price",
      );
    }
    requireValue(
      ["lesson", "hour", "course", "package", "month"].includes(t.basis) &&
        Number.isInteger(t.units) &&
        t.units > 0 &&
        Number.isInteger(t.percentOff) &&
        t.percentOff >= 0 &&
        t.percentOff <= 10000 &&
        Number.isSafeInteger(t.fixedOff) &&
        t.fixedOff >= 0,
      "Choose valid tuition, package quantity, and discount values",
    );
  }
  for (const r of s.rates) {
    money(r);
    requireValue(
      ["hour", "lesson", "share"].includes(r.basis) &&
        (r.basis !== "share" || r.amount <= 10000) &&
        Number.isSafeInteger(r.minimum) &&
        r.minimum >= 0 &&
        Number.isSafeInteger(r.extra) &&
        r.extra >= 0,
      "Choose a valid teacher compensation rule",
    );
  }
  for (const r of s.resources)
    requireValue(
      r.name?.trim() &&
        Number.isInteger(r.capacity) &&
        r.capacity > 0 &&
        Number.isInteger(r.bufferMinutes) &&
        r.bufferMinutes >= 0 &&
        r.bufferMinutes <= 1440,
      "Enter resource name, capacity, and buffer time",
    );
  requireValue(
    s.sessions.length <= 20000 && s.obligations.length <= 100000,
    "This workspace exceeds the supported preview size; archive and export earlier terms before adding more",
  );
  for (const rows of [s.courses, s.sessions, s.obligations, s.events, s.earnings])
    requireValue(new Set(rows.map((x) => x.id)).size === rows.length, "Duplicate record identity");
}

export function execute(
  state: State,
  commands: Command[],
  actor: { id: string; role: string; active: boolean },
  now: string,
  expectedRevision: number,
  learningRecordIds: ReadonlySet<string> = new Set(),
): State {
  requireValue(
    actor.active && ["admin", "teacher"].includes(actor.role),
    "Active administrator or teacher access required",
  );
  requireValue(
    Array.isArray(commands) && commands.length > 0 && commands.length <= 250,
    "Submit 1–250 operations",
  );
  const existing = commands.map((c) => state.audit.find((a) => a.id === c.id));
  if (existing.every(Boolean)) {
    requireValue(
      actor.role === "admin" || existing.every((a) => a!.actor === actor.id),
      "This request belongs to another account",
    );
    requireValue(
      existing.every((a, i) => canonical(a!.command) === canonical(commands[i])),
      "Request ID was already used for a different change",
    );
    return structuredClone(state);
  }
  requireValue(
    existing.every((a) => !a),
    "A batch cannot mix previously applied and new requests",
  );
  requireValue(
    state.revision === expectedRevision,
    "The cohort or financial data changed. Refresh the preview; your draft is retained",
  );
  const s = structuredClone(state);
  normalizeCohortTimezones(s, now);
  reconcile(s, now); // Delivery/funding commitments are evaluated at save time.
  requireValue(
    new Set(commands.map((c) => c.id)).size === commands.length,
    "Duplicate command request identity",
  );
  const historicalCourses = new Set<string>();
  const finishingCourses = new Set(
    commands
      .filter((cmd) => cmd.type === "course.status" && cmd.data.status === "finished")
      .map((cmd) => cmd.courseId),
  );
  const creating = new Set<string>();
  const refresh = () => {
    validate(s);
    for (const c of s.courses.filter((c) => c.status === "finished"))
      requireValue(
        !s.sessions.some(
          (l) =>
            l.courseId === c.id &&
            l.status === "planned" &&
            (finishingCourses.has(c.id) || Date.parse(l.startsAt) >= Date.parse(now)),
        ),
        "Reopen this finished cohort before adding students or scheduling lessons",
      );
    regenerate(s, now, historicalCourses);
    reconcile(s, now);
  };
  for (const command of commands) {
    if (actor.role === "teacher") assertTeacherCommand(s, command, actor.id, now, creating);
    if (command.data.historical && command.courseId) historicalCourses.add(command.courseId);
    // Read-dependent financial operations see preceding edits. Plain bulk dated
    // configuration changes share a single generation and account refresh.
    if (
      /^(receipt\.|obligation\.|earning\.|credit\.|tuition\.(scope|convert)$|session\.(split|merge|replace)$|enrollment\.transfer$)/.test(
        command.type,
      )
    )
      refresh();
    applyOne(s, command, now, actor.id, true, learningRecordIds);
    if (command.type === "course.create") {
      const courseId = command.data.id ?? command.id;
      creating.add(courseId);
      if (actor.role === "teacher") byId(s.courses, courseId).managerIds = [actor.id];
    }
    if (/^(receipt\.|obligation\.invoice$|session\.outcome$)/.test(command.type)) reconcile(s, now);
    s.audit.push({ id: command.id, actor: actor.id, at: now, command: structuredClone(command) });
  }
  refresh();
  if (state.closedThrough) {
    const next = new Map(s.obligations.map((o) => [o.id, o]));
    for (const old of state.obligations.filter((o) => o.date <= state.closedThrough!)) {
      const current = next.get(old.id);
      requireValue(
        current &&
          current.amount === old.amount &&
          current.currency === old.currency &&
          current.active === old.active &&
          current.date === old.date,
        "This financial period is closed. Post a current adjustment instead",
      );
    }
  }
  s.revision++;
  // Course changes no longer notify. Retain old outbox history for compatibility,
  // while retiring pending notices from states loaded before this change.
  for (const entry of s.outbox) {
    if (entry.status === "pending") entry.status = "superseded";
  }
  return s;
}

export function preview(
  state: State,
  commands: Command[],
  actor: { id: string; role: string; active: boolean },
  now: string,
  learningRecordIds: ReadonlySet<string> = new Set(),
) {
  const next = execute(state, commands, actor, now, state.revision, learningRecordIds);
  const before = new Map(state.sessions.map((l) => [l.id, l]));
  const previousIssues = new Set(issues(state, now));
  const changed = next.sessions.filter(
    (l) => JSON.stringify(before.get(l.id)) !== JSON.stringify(l),
  );
  const retainedIds = new Set(next.sessions.map((lesson) => lesson.id));
  const deprecatedLessons = state.sessions.filter((lesson) => !retainedIds.has(lesson.id));
  return {
    ...(deprecatedLessons.length ? { deprecatedLessons } : {}),
    revision: state.revision,
    at: now,
    next,
    lessons: changed.map((l) => ({ id: l.id, before: before.get(l.id) ?? null, after: l })),
    before: balances(state, now),
    after: balances(next, now),
    issues: issues(next, now).filter((issue) => !previousIssues.has(issue)),
    teacherBefore: state.earnings,
    teacherAfter: next.earnings,
  };
}
