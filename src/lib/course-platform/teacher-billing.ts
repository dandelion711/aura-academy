import { balances, type State } from "./domain.ts";
import { teacherCanManage, teacherCanRecordPayment } from "./teacher-access.ts";

/** A teacher may read totals, without receiving tuition agreements or ledger records. */
export type TeacherStudentBilling = {
  courseId: string;
  studentId: string;
  currency: string;
  dueNow: number;
  currentBalance: number;
  outstanding: number;
  paidThrough: string | null;
};

export function visibleTeacherStudentBilling(
  state: State,
  teacherId: string,
  role: string,
  now: string,
): TeacherStudentBilling[] {
  if (role !== "teacher") return [];
  const courses = new Set(
    state.courses
      .filter(
        (course) =>
          teacherCanManage(state, teacherId, course.id, now) ||
          teacherCanRecordPayment(state, teacherId, course.id, now),
      )
      .map((course) => course.id),
  );
  const students = new Set(
    state.enrollments
      .filter((enrollment) => courses.has(enrollment.courseId))
      .map((enrollment) => JSON.stringify([enrollment.courseId, enrollment.studentId])),
  );
  if (!students.size) return [];
  // Allocate the complete shared wallet first: filtering out other cohorts changes coverage.
  return balances(state, now)
    .filter((account) => students.has(JSON.stringify([account.courseId, account.studentId])))
    .map((account) => ({
      courseId: account.courseId,
      studentId: account.studentId,
      currency: account.currency,
      dueNow: account.dueNow,
      currentBalance: account.sharedAccountFunds ?? account.accountFunds,
      outstanding: account.outstanding,
      paidThrough: account.paidThrough,
    }));
}
