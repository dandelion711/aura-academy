import { enrolled, emptyState, type State } from "./domain.ts";

export function filterCourseState(state: State, id: string, role: string): State {
  if (role === "admin") return { ...state, drafts: state.drafts.filter((d) => d.actor === id) };
  const allowed = new Set(
    role === "student"
      ? state.enrollments.filter((e) => e.studentId === id).map((e) => e.courseId)
      : state.sessions.filter((l) => l.teachers.includes(id)).map((l) => l.courseId),
  );
  const courses = state.courses.filter((c) => allowed.has(c.id) && c.status !== "draft");
  const ids = new Set(courses.map((c) => c.id));
  return {
    ...emptyState(),
    revision: state.revision,
    courses,
    sessions: state.sessions
      .filter(
        (l) =>
          ids.has(l.courseId) &&
          (role === "teacher"
            ? l.teachers.includes(id)
            : enrolled(state, id, l.courseId, l.date) || Boolean(l.attendance?.[id])),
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
        : [],
    earnings:
      role === "teacher"
        ? state.earnings.filter((e) => e.teacherId === id && ids.has(e.courseId))
        : [],
  };
}
