import { balances, type Command, type preview } from "./domain.ts";
import { teacherCanManage } from "./teacher-access.ts";

/** Initial financial setup is visible only for cohorts created by this reviewed batch. */
export function teacherReview(
  result: ReturnType<typeof preview>,
  commands: Command[],
  teacherId: string,
) {
  const setup = new Set(
    commands.filter((c) => c.type === "course.create").map((c) => c.data.id ?? c.id),
  );
  const visible = new Set(
    result.next.courses
      .filter((c) => setup.has(c.id) || teacherCanManage(result.next, teacherId, c.id))
      .map((c) => c.id),
  );
  const issues = result.issues.filter((issue) =>
    result.next.courses.some(
      (c) =>
        visible.has(c.id) &&
        issue.startsWith(`${c.name} ·`) &&
        (setup.has(c.id) ||
          !/: (?:teacher rate is not set|student tuition is not set|paid teacher compensation needs)/i.test(
            issue,
          )),
    ),
  );
  return {
    revision: result.revision,
    at: result.at,
    lessons: result.lessons
      .filter((x) => x.after.teachers.includes(teacherId) || x.before?.teachers.includes(teacherId))
      .map((x) => ({
        ...x,
        before: x.before ? { ...x.before, attendance: undefined, reason: "" } : null,
        after: { ...x.after, attendance: undefined, reason: "" },
      })),
    before: [],
    after: balances(
      {
        ...result.next,
        courses: result.next.courses.filter((c) => setup.has(c.id)),
        obligations: result.next.obligations.filter((o) => setup.has(o.courseId)),
        events: result.next.events
          .map((e) => ({ ...e, legs: e.legs.filter((l) => setup.has(l.courseId)) }))
          .filter((e) => e.legs.length),
      },
      result.at,
    ).filter((a) => setup.has(a.courseId)),
    teacherBefore: result.teacherBefore.filter(
      (e) => setup.has(e.courseId) && e.teacherId === teacherId,
    ),
    teacherAfter: result.teacherAfter.filter(
      (e) => setup.has(e.courseId) && e.teacherId === teacherId,
    ),
    issues,
  };
}
