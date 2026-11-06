import type { State } from "./domain.ts";

/** Exclude unused slots from the active state; persistence moves them to private cold storage. */
export function deprecateFinishedCourseRecords(
  state: State,
  courseId: string,
  today: string,
  now: string,
  learningRecordIds: ReadonlySet<string> = new Set(),
  reason = "Cohort finished",
) {
  // Started, unconfirmed lessons need an outcome; future teaching is cancelled.
  if (
    state.sessions.some(
      (lesson) =>
        lesson.courseId === courseId &&
        lesson.status === "planned" &&
        Date.parse(lesson.startsAt) < Date.parse(now),
    )
  )
    throw new Error("Resolve lessons awaiting confirmation before marking this cohort as finished");
  for (const lesson of state.sessions) {
    if (lesson.courseId !== courseId || lesson.status !== "planned") continue;
    lesson.status = "cancelled";
    lesson.studentCharge = false;
    lesson.teacherPay = false;
    lesson.exception = true;
    lesson.cancelledWithoutReplacement = true;
    lesson.reason = reason;
  }
  const protectedIds = new Set(learningRecordIds);
  for (const obligation of state.obligations) {
    if (obligation.courseId !== courseId) continue;
    if (
      obligation.invoice ||
      obligation.override ||
      obligation.adjustment ||
      (state.closedThrough && obligation.date <= state.closedThrough)
    )
      for (const id of obligation.sessionIds) protectedIds.add(id);
  }
  for (const earning of state.earnings) {
    if (earning.courseId !== courseId) continue;
    const manual =
      earning.adjustment +
      (earning.attendanceDeduction ?? 0) +
      (earning.cancellationDeduction ?? 0);
    if (
      earning.committed ||
      earning.agreed ||
      earning.approved ||
      earning.paid ||
      earning.recovered ||
      manual
    )
      protectedIds.add(earning.sessionId);
  }
  const removed = new Set(
    state.sessions
      .filter(
        (lesson) =>
          lesson.courseId === courseId &&
          lesson.status !== "delivered" &&
          !Object.keys(lesson.attendance ?? {}).length &&
          lesson.actualMinutes === null &&
          !protectedIds.has(lesson.id),
      )
      .map((lesson) => lesson.id),
  );
  state.sessions = state.sessions.filter((lesson) => !removed.has(lesson.id));
  for (const lesson of state.sessions)
    lesson.predecessors = lesson.predecessors.filter((id) => !removed.has(id));
  state.earnings = state.earnings.filter((earning) => !removed.has(earning.sessionId));
  state.obligations = state.obligations.filter((obligation) => {
    if (obligation.courseId !== courseId) return true;
    const affected = obligation.sessionIds.some((id) => removed.has(id));
    obligation.sessionIds = obligation.sessionIds.filter((id) => !removed.has(id));
    if (obligation.basis === "month")
      return (
        obligation.committed ||
        obligation.date <= today ||
        !!obligation.invoice ||
        !!obligation.override ||
        !!obligation.adjustment
      );
    return !affected || obligation.sessionIds.length > 0;
  });
}
