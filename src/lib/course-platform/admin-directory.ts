import { localTime, type Enrollment, type Period, type State } from "./domain.ts";

export function matchesSearch(query: string, values: unknown[]) {
  const normalize = (value: string) =>
    value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const haystack = normalize(values.filter((v) => v != null).join(" "));
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

export function periodStatus(period: Period, today: string) {
  if (period.from > today) return "Upcoming";
  if (period.until && period.until <= today) return "Ended";
  return "Active";
}

export function enrollmentStatus(enrollment: Enrollment, today: string) {
  const status = periodStatus(enrollment, today);
  if (status !== "Active") return status;
  return enrollment.pauses.some((pause) => periodStatus(pause, today) === "Active")
    ? "Paused"
    : "Active";
}

export function groupByCourse<T extends { courseId: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.courseId);
    if (group) group.push(row);
    else groups.set(row.courseId, [row]);
  }
  return groups;
}

/** Build the directory in linear passes; never scan all lessons for every cohort. */
export function cohortDirectory(state: State, now: string) {
  const enrollments = groupByCourse(state.enrollments);
  const plans = groupByCourse(state.plans);
  const sessions = groupByCourse(state.sessions);
  const days = new Map<string, string>();
  return state.courses.map((course) => {
    let today = days.get(course.timezone);
    if (!today) {
      today = localTime(now, course.timezone).slice(0, 10);
      days.set(course.timezone, today);
    }
    const roster = enrollments.get(course.id) ?? [];
    const timetable = plans.get(course.id) ?? [];
    const lessons = sessions.get(course.id) ?? [];
    const current = roster.filter((e) => ["Active", "Paused"].includes(enrollmentStatus(e, today)));
    const teachers = new Set(
      timetable.filter((p) => periodStatus(p, today) !== "Ended").flatMap((p) => p.teachers),
    );
    let nextLesson: string | null = null;
    let awaiting = 0;
    for (const lesson of lessons) {
      if (lesson.status !== "planned") continue;
      if (lesson.startsAt < now) awaiting++;
      else if (!nextLesson || lesson.startsAt < nextLesson) nextLesson = lesson.startsAt;
    }
    return {
      ...course,
      today,
      enrollments: roster,
      plans: timetable,
      sessions: lessons,
      studentCount: new Set(current.map((e) => e.studentId)).size,
      totalStudents: new Set(roster.map((e) => e.studentId)).size,
      teacherIds: [...teachers],
      nextLesson,
      awaiting,
    };
  });
}

export function pageWindow(total: number, requestedPage: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  return { page, pages, start: (page - 1) * pageSize, end: Math.min(total, page * pageSize) };
}
