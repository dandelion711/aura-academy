import { requireValue, type Course, type Period, type Plan, type State } from "./types.ts";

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

export function distance(a: string, b: string) {
  return Math.round((Date.parse(`${a}T12:00Z`) - Date.parse(`${b}T12:00Z`)) / 86400000);
}

export function inPeriod(day: string, period: Period) {
  return day >= period.from && (!period.until || day < period.until);
}

export function overlaps(a: Period, b: Period) {
  return (!a.until || b.from < a.until) && (!b.until || a.from < b.until);
}

export function period(p: Period) {
  requireValue(
    validDate(p.from) && (!p.until || (validDate(p.until) && p.until > p.from)),
    "Ending date must follow the beginning date",
  );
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

export function replacePeriod<T extends Period & { id: string; retired?: boolean }>(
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

const formatters = new Map<string, Intl.DateTimeFormat>();
const instants = new Map<string, string>();
const recurringInstants = new Map<string, string>();

function offsetAt(ms: number, zone: string) {
  return Date.parse(`${localTime(new Date(ms).toISOString(), zone)}:00Z`) - ms;
}

function localMatches(local: string, zone: string) {
  requireValue(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) && validDate(local.slice(0, 10)),
    "Choose a valid local date and time",
  );
  const wall = Date.parse(`${local}:00Z`);
  requireValue(Number.isFinite(wall), "Choose a valid time");
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const probe = wall + hours * 3600000;
    offsets.add(offsetAt(probe, zone));
  }
  const matches = [...offsets]
    .map((offset) => new Date(wall - offset).toISOString())
    .filter((value) => localTime(value, zone) === local)
    .sort();
  return { wall, offsets, matches };
}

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
  const { matches } = localMatches(local, zone);
  requireValue(matches.length > 0, "This local time does not exist. Choose another time");
  requireValue(matches.length === 1, "This local time occurs twice. Choose an explicit UTC offset");
  if (instants.size > 20000) instants.clear();
  instants.set(key, matches[0]);
  return matches[0];
}

/** Resolve recurring local times across DST transitions without failing generation. */
export function instantForRecurring(local: string, zone: string) {
  const key = `${zone}/${local}`;
  const cached = recurringInstants.get(key);
  if (cached) return cached;
  const { wall, offsets, matches } = localMatches(local, zone);
  let resolved: string;
  if (matches.length >= 1) {
    // On fall-back repeats, deterministically pick the first (pre-transition) occurrence.
    resolved = matches[0];
  } else {
    // On spring-forward gaps, shift forward by the gap duration using the pre-transition offset.
    const before = wall - Math.max(...offsets) - 6 * 3600000;
    resolved = new Date(wall - offsetAt(before, zone)).toISOString();
  }
  if (recurringInstants.size > 20000) recurringInstants.clear();
  recurringInstants.set(key, resolved);
  return resolved;
}

export function convertPlanTimezone(source: Plan, timezone: string, keepWallTime = false) {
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
  const wall = localTime(
    instantForRecurring(`${reference}T${source.time}`, source.timezone),
    timezone,
  );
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
export function retimeCohort(
  s: State,
  c: Course,
  timezone: string,
  now: string,
  change?: { from: string; preserveInstant: boolean; followNewTimezone?: boolean; id: string },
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
    const futureFollowNewZone = Boolean(
      change &&
      change.preserveInstant &&
      change.followNewTimezone &&
      !lesson.exception &&
      lesson.status !== "delivered" &&
      originalDay >= change.from &&
      lesson.startsAt > now,
    );
    if (futureWallChange && lesson.exception) {
      const wall = localTime(lesson.startsAt, lesson.timezone);
      lesson.startsAt = instantForRecurring(wall, timezone);
    }
    lesson.timezone = timezone;
    lesson.date = localTime(lesson.startsAt, timezone).slice(0, 10);
    if (entry) {
      lesson.anchorDate = addDays(originalDay, entry.shift);
      const outOfBounds = lesson.date < c.start || (c.end !== null && lesson.date > c.end);
      // Different DST calendars cannot preserve every booked instant with one
      // weekly clock rule. Freeze differing occurrences unless re-anchoring
      // future regular lessons to follow the new timezone's DST schedule.
      if (
        !futureWallChange &&
        (outOfBounds ||
          (!futureFollowNewZone &&
            (lesson.date !== lesson.anchorDate ||
              localTime(lesson.startsAt, timezone).slice(11) !== entry.plan.time)))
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
