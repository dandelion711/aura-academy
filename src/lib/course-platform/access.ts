import {
  enrolled,
  emptyState,
  balances,
  cohortPaymentCurrency,
  localTime,
  type State,
} from "./domain.ts";
import { teacherCanManage } from "./teacher-access.ts";

export function filterCourseState(state: State, id: string, role: string): State {
  if (role === "admin") return { ...state, drafts: state.drafts.filter((d) => d.actor === id) };
  const allowed = new Set(
    role === "student"
      ? state.enrollments.filter((e) => e.studentId === id).map((e) => e.courseId)
      : role === "teacher"
        ? [
            ...state.courses.filter((c) => teacherCanManage(state, id, c.id)).map((c) => c.id),
            ...state.courses.filter((c) => c.createdBy === id).map((c) => c.id),
            ...state.plans
              .filter(
                (p) =>
                  p.teachers.includes(id) &&
                  state.courses.find((c) => c.id === p.courseId)?.status !== "draft",
              )
              .map((p) => p.courseId),
            ...state.sessions
              .filter(
                (l) =>
                  l.teachers.includes(id) &&
                  state.courses.find((c) => c.id === l.courseId)?.status !== "draft",
              )
              .map((l) => l.courseId),
          ]
        : [],
  );
  if (role === "student") {
    for (const obligation of state.obligations)
      if (obligation.studentId === id) allowed.add(obligation.courseId);
    for (const event of state.events)
      for (const leg of event.legs) if (leg.studentId === id) allowed.add(leg.courseId);
  }
  const financialSessions = new Set(
    state.obligations
      .filter((o) => role === "student" && o.studentId === id)
      .flatMap((o) => o.sessionIds ?? []),
  );
  const courses = state.courses.filter(
    (c) => allowed.has(c.id) && (role === "teacher" || c.status !== "draft"),
  );
  const ids = new Set(courses.map((c) => c.id));
  return {
    ...emptyState(),
    revision: state.revision,
    courses:
      role === "teacher"
        ? courses.map((course) => ({
            ...course,
            defaultCurrency: cohortPaymentCurrency(
              state,
              course.id,
              localTime(new Date().toISOString(), course.timezone ?? "UTC").slice(0, 10),
            ),
          }))
        : courses,
    plans:
      role === "teacher"
        ? state.plans.filter(
            (p) =>
              ids.has(p.courseId) &&
              (p.teachers.includes(id) || teacherCanManage(state, id, p.courseId)),
          )
        : [],
    sessions: state.sessions
      .filter(
        (l) =>
          ids.has(l.courseId) &&
          (role === "teacher"
            ? l.teachers.includes(id)
            : enrolled(state, id, l.courseId, l.date) ||
              Boolean(l.attendance?.[id]) ||
              financialSessions.has(l.id)),
      )
      .map((l) => ({
        ...l,
        reason: "",
        attendance:
          role === "student"
            ? l.attendance?.[id]
              ? { [id]: l.attendance[id] }
              : {}
            : l.attendance,
      })),
    enrollments: state.enrollments.filter(
      (e) => ids.has(e.courseId) && (role === "teacher" || e.studentId === id),
    ),
    // Students need the standard and their own agreed prices to understand discounts.
    // Never expose another student's agreement or tuition to teachers.
    terms:
      role === "student"
        ? state.terms.filter((t) => ids.has(t.courseId) && (!t.studentId || t.studentId === id))
        : [],
    obligations:
      role === "student"
        ? state.obligations.filter((o) => o.studentId === id && ids.has(o.courseId))
        : [],
    events:
      role === "student"
        ? state.events
            .filter((e) => e.legs.some((l) => l.studentId === id && ids.has(l.courseId)))
            .map((e) => ({
              ...e,
              payer: "",
              reference: "",
              reason: "",
              legs: e.legs.filter((l) => l.studentId === id && ids.has(l.courseId)),
              amount: e.legs
                .filter((l) => l.studentId === id && ids.has(l.courseId))
                .reduce((n, l) => n + Math.abs(l.amount), 0),
            }))
        : role === "teacher"
          ? state.events.filter(
              (e) =>
                e.kind === "receipt" &&
                state.audit.some(
                  (a) => a.id === e.id && a.actor === id && a.command.type === "receipt.record",
                ) &&
                e.legs.every((l) => ids.has(l.courseId)),
            )
          : [],
    earnings:
      role === "teacher"
        ? state.earnings.filter((e) => e.teacherId === id && ids.has(e.courseId))
        : [],
  };
}

/** Compute the wallet before hiding inaccessible courses, so hidden history cannot alter funding. */
export function visibleCourseBalances(state: State, id: string, role: string, now: string) {
  if (role === "teacher") return [];
  const safe = filterCourseState(state, id, role);
  const visible = new Set(safe.courses.map((course) => course.id));
  const walletState =
    role === "admin"
      ? state
      : {
          ...state,
          obligations: state.obligations.filter((o) => o.studentId === id),
          events: state.events
            .map((event) => ({
              ...event,
              legs: event.legs.filter((leg) => leg.studentId === id),
            }))
            .filter((event) => event.legs.length > 0),
        };
  return balances(walletState, now).filter(
    (account) => visible.has(account.courseId) && (role === "admin" || account.studentId === id),
  );
}
