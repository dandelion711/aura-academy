import type { StudentPortalData } from "./portal-api";
import { performanceClasses } from "./performance.ts";

/** Scope overview cards without removing history from the student's other tabs. */
export function studentOverviewData(
  data: StudentPortalData,
  studentId: string,
  now = new Date(),
): StudentPortalData {
  const currentIds = new Set(
    performanceClasses(data, studentId, now)
      .filter((cohort) => cohort.status === "Current")
      .map((cohort) => cohort.id),
  );
  const classes = data.classes.filter(
    (cohort) =>
      cohort.status === "active" &&
      currentIds.has(cohort.id) &&
      (!data.courses ||
        data.courses.state.enrollments.some(
          (enrollment) =>
            enrollment.courseId === cohort.engineId && enrollment.studentId === studentId,
        )),
  );
  const classIds = new Set(classes.map((cohort) => cohort.id));
  const courseIds = new Set(classes.map((cohort) => cohort.engineId));
  const inActiveCohort = (record: { classId?: string | null }) =>
    Boolean(record.classId && classIds.has(record.classId));
  const billings = data.billings.filter(inActiveCohort);

  return {
    ...data,
    classes,
    lessons: data.lessons.filter(inActiveCohort),
    attendanceRecords: data.attendanceRecords.filter(inActiveCohort),
    homeworkRecords: data.homeworkRecords.filter(inActiveCohort),
    performanceRecords: data.performanceRecords.filter(inActiveCohort),
    announcements: data.announcements.filter(
      (announcement) => !announcement.classId || inActiveCohort(announcement),
    ),
    billings,
    billing: billings.length === 1 ? billings[0] : null,
    courses: data.courses
      ? {
          ...data.courses,
          balances: data.courses.balances.filter(
            (account) => account.studentId === studentId && courseIds.has(account.courseId),
          ),
        }
      : undefined,
  };
}
