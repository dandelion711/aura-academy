import { filterCourseState } from "./course-platform/access.ts";
import { integrateStudent } from "./course-platform/portal-adapter.ts";
import type { CoursePortalSnapshot } from "./course-platform/api";
import type { StudentPortalData } from "./portal-api";

/** Project the already authorized staff snapshot; never recalculate a partial wallet. */
export function studentViewData(
  data: StudentPortalData,
  snapshot: CoursePortalSnapshot,
  studentId: string,
): StudentPortalData {
  const state = filterCourseState(snapshot.state, studentId, "student");
  const courseIds = new Set(state.courses.map((course) => course.id));
  const classIds = new Set([...courseIds].map((id) => snapshot.identities[id]));
  const inClass = (record: { classId?: string | null }) =>
    Boolean(record.classId && classIds.has(record.classId));
  const projected = integrateStudent(
    data,
    {
      ...snapshot,
      state,
      balances: snapshot.balances.filter(
        (account) => account.studentId === studentId && courseIds.has(account.courseId),
      ),
      studentBilling: snapshot.studentBilling?.filter(
        (account) => account.studentId === studentId && courseIds.has(account.courseId),
      ),
      people: snapshot.people?.filter((person) => person.id === studentId),
    },
    studentId,
  );
  return {
    ...projected,
    homeworkRecords: projected.homeworkRecords.filter((record) => record.studentId === studentId),
    performanceRecords: projected.performanceRecords.filter(
      (record) => record.studentId === studentId && inClass(record),
    ),
    publishedReports: projected.publishedReports
      ?.filter((report) =>
        report.class_id
          ? classIds.has(report.class_id)
          : report.snapshot.subjects.some((subject) => classIds.has(subject.class_id)),
      )
      .map((report) => ({
        ...report,
        snapshot: {
          ...report.snapshot,
          subjects: report.snapshot.subjects.filter((subject) => classIds.has(subject.class_id)),
        },
      })),
    announcements: projected.announcements.filter((post) => !post.classId || inClass(post)),
    exams: projected.exams.filter(inClass),
    certificates: projected.certificates.filter(
      (certificate) => !certificate.classId || inClass(certificate),
    ),
  };
}
