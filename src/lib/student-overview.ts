import type { StudentPortalData } from "./portal-api";
import type { HomeworkRecord } from "./portal-workflows";
import { cohortLearningFeatures, performanceClasses } from "./performance.ts";

/** A learner can prepare for an enrolled cohort before their first day. */
function studentScheduledClasses(data: StudentPortalData, studentId: string, now: Date) {
  const scheduledCohorts = new Set(
    performanceClasses(data, studentId, now)
      .filter((cohort) => cohort.status === "Current" || cohort.status === "Upcoming")
      .map((cohort) => cohort.id),
  );
  return data.classes.filter(
    (cohort) =>
      cohort.status === "active" &&
      scheduledCohorts.has(cohort.id) &&
      (!data.courses ||
        data.courses.state.enrollments.some(
          (e) => e.courseId === cohort.engineId && e.studentId === studentId,
        )),
  );
}

/** No enrolled cohort is an empty state, not a disabled setting. */
export function studentAttendanceEnabled(
  data: StudentPortalData,
  studentId: string,
  now = new Date(),
): boolean | null {
  const cohorts = studentScheduledClasses(data, studentId, now);
  return cohorts.length ? cohorts.some((c) => cohortLearningFeatures(data, c.id).attendance) : null;
}

export function studentNextLesson(data: StudentPortalData, studentId: string, now = new Date()) {
  const classIds = new Set(studentScheduledClasses(data, studentId, now).map((c) => c.id));
  return data.lessons
    .filter(
      (lesson) =>
        classIds.has(lesson.classId) &&
        lesson.status === "scheduled" &&
        Date.parse(lesson.startsAt) >= now.getTime(),
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}

/** Match the homework history: upcoming lessons and unassigned work are not results. */
export function studentHomeworkSummary(
  records: Pick<HomeworkRecord, "startsAt" | "status">[],
  now = Date.now(),
) {
  let total = 0;
  let incomplete = 0;
  let poor = 0;
  for (const record of records) {
    if (!(Date.parse(record.startsAt) <= now) || record.status === "not_assigned") continue;
    total += 1;
    if (record.status === "incomplete") incomplete += 1;
    if (record.status === "poor") poor += 1;
  }
  return {
    total,
    incomplete,
    poor,
    tone: incomplete ? "red" : poor ? "yellow" : "neutral",
  } as const;
}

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
