import { isInactiveCohort } from "../cohort-status.ts";
import { localTime } from "./time.ts";
import type { Command, State } from "./types.ts";

/** Membership comes from the authoritative course state, never browser claims. */
export function teacherCanManage(
  state: State,
  teacherId: string,
  courseId: string,
  _now = new Date().toISOString(),
) {
  const course = state.courses.find((c) => c.id === courseId);
  return !!course?.managerIds?.includes(teacherId);
}

/** Receipt access does not grant pricing or cohort management permissions. */
export function teacherCanRecordPayment(
  state: State,
  teacherId: string,
  courseId: string,
  now = new Date().toISOString(),
) {
  const course = state.courses.find((c) => c.id === courseId);
  if (!course || course.status === "archived") return false;
  const today = localTime(now, course.timezone).slice(0, 10);
  return (
    teacherCanManage(state, teacherId, courseId) ||
    (course.status === "finished" &&
      (state.plans.some((p) => p.courseId === courseId && p.teachers.includes(teacherId)) ||
        state.sessions.some((l) => l.courseId === courseId && l.teachers.includes(teacherId)))) ||
    (course.status !== "draft" &&
      (state.plans.some(
        (p) =>
          p.courseId === courseId &&
          p.teachers.includes(teacherId) &&
          !p.paused &&
          (!p.until || p.until > today),
      ) ||
        state.sessions.some(
          (l) =>
            l.courseId === courseId &&
            l.teachers.includes(teacherId) &&
            l.date >= today &&
            l.status !== "cancelled",
        )))
  );
}

export const teacherCommandTypes = [
  "course.create",
  "course.edit",
  "course.timezone",
  "course.status",
  "plan.set",
  "enrollment.set",
  "enrollment.end",
  "tuition.set",
  "rate.set",
  "receipt.record",
  "session.attendance",
  "session.cancel_replace",
  "session.cancel",
  "session.reschedule",
];

export function assertTeacherCommand(
  state: State,
  command: Command,
  teacherId: string,
  now: string,
  creating: ReadonlySet<string> = new Set(),
) {
  const d = command.data;
  const historicalSetup =
    creating.has(command.courseId ?? "") &&
    ["plan.set", "enrollment.set", "tuition.set", "rate.set"].includes(command.type) &&
    d.historical === true;
  const only = (...fields: string[]) =>
    Object.keys(d).every(
      (key) => fields.includes(key) || (key === "historical" && historicalSetup),
    );
  const deny = () => {
    throw new Error(
      "Active administrator access required for this action. Teachers can edit only cohorts they manage. Creating a cohort automatically assigns its teacher creator as a manager",
    );
  };
  if (command.type === "course.create") {
    if (
      !only(
        "id",
        "name",
        "languageCode",
        "start",
        "end",
        "endRule",
        "target",
        "timezone",
        "subjects",
        "dueDays",
        "payExcusedStudents",
        "learningFeatures",
      )
    )
      deny();
    return;
  }
  const course = state.courses.find((c) => c.id === command.courseId);
  const sessionAction = command.type.startsWith("session.");
  if (
    !course ||
    (!sessionAction &&
      !(
        command.type === "receipt.record" &&
        teacherCanRecordPayment(state, teacherId, course.id, now)
      ) &&
      !creating.has(course.id) &&
      !teacherCanManage(state, teacherId, course.id, now))
  )
    deny();
  switch (command.type) {
    case "course.edit":
      if (!only("name", "level", "color")) deny();
      return;
    case "course.timezone":
      if (
        isInactiveCohort(course!.status) ||
        !only("from", "timezone", "preserveInstant", "followNewTimezone")
      )
        deny();
      return;
    case "course.status":
      if (
        !only("status") ||
        d.status !== "active" ||
        course!.status !== "draft" ||
        (!creating.has(course!.id) && !teacherCanManage(state, teacherId, course!.id, now))
      )
        deny();
      return;
    case "plan.set": {
      if (
        isInactiveCohort(course!.status) ||
        !only(
          "series",
          "subjectId",
          "from",
          "until",
          "days",
          "time",
          "minutes",
          "every",
          "anchor",
          "timezone",
          "teachers",
          "resourceId",
        )
      )
        deny();
      const series = state.plans.filter((p) => p.series === d.series);
      const plans = series.filter((p) => !p.temporary).sort((a, b) => a.from.localeCompare(b.from));
      if (series.length && !plans.length) deny();
      const prior =
        plans.filter((p) => p.from <= d.from && (!p.until || d.from < p.until)).at(-1) ??
        plans.at(-1);
      if (
        prior
          ? prior.paused ||
            prior.courseId !== course!.id ||
            JSON.stringify(prior.teachers) !== JSON.stringify(d.teachers) ||
            (d.resourceId ?? null) !== prior.resourceId ||
            d.subjectId !== prior.subjectId
          : JSON.stringify(d.teachers) !== JSON.stringify([teacherId]) || !!d.resourceId
      )
        deny();
      return;
    }
    case "tuition.set":
      if (
        !creating.has(course!.id) ||
        !only(
          "from",
          "until",
          "amount",
          "currency",
          "basis",
          "units",
          "studentId",
          "discountedAmount",
        ) ||
        (d.studentId &&
          !state.enrollments.some((e) => e.courseId === course!.id && e.studentId === d.studentId))
      )
        deny();
      return;
    case "rate.set":
      if (
        !creating.has(course!.id) ||
        !only("teacherId", "from", "until", "amount", "currency", "basis") ||
        !state.plans.some((p) => p.courseId === course!.id && p.teachers.includes(d.teacherId))
      )
        deny();
      return;
    case "receipt.record":
      if (
        (!creating.has(course!.id) &&
          !teacherCanRecordPayment(state, teacherId, course!.id, now)) ||
        !only("studentId", "amount", "currency", "date", "reference", "payer", "status") ||
        d.status !== "settled" ||
        !d.reference?.trim() ||
        !state.enrollments.some((e) => e.courseId === course!.id && e.studentId === d.studentId)
      )
        deny();
      return;
    case "enrollment.set":
      // Adding a membership cannot rewrite another membership or its history.
      if (isInactiveCohort(course!.status) || !only("studentId", "from", "until")) deny();
      return;
    case "enrollment.end":
      if (isInactiveCohort(course!.status) || !only("id", "until")) deny();
      return;
    case "session.attendance":
    case "session.cancel_replace":
    case "session.cancel":
    case "session.reschedule": {
      const lesson = state.sessions.find(
        (l) => l.id === d.id && l.courseId === course!.id && l.teachers.includes(teacherId),
      );
      if (!lesson) deny();
      const historical = d.historical === undefined || d.historical === true;
      if (!historical) deny();
      if (command.type === "session.attendance") {
        if (
          !only("id", "studentId", "status", "charge", "historical") ||
          (d.charge !== undefined && d.charge !== (d.status !== "excused"))
        )
          deny();
      } else if (
        !only(
          "id",
          "historical",
          ...(command.type === "session.reschedule" ? ["date", "time"] : []),
        )
      )
        deny();
      return;
    }
    default:
      deny();
  }
}
