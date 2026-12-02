import type { StudentLesson, StudentPortalData } from "./portal-api";
import type { LessonAttendanceRecord } from "./portal-data";
import type { HomeworkRecord } from "./portal-workflows";
import { cohortLearningFeatures, performanceClasses } from "./performance.ts";
import { dateInZone } from "./schedule.ts";
import { addDays } from "./course-platform/time.ts";
import { tuitionCoverageRecords, tuitionCoverageSummary } from "./tuition-coverage.ts";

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

export function studentUpcomingLessons(
  data: StudentPortalData,
  studentId: string,
  now = new Date(),
  limit = 4,
): StudentLesson[] {
  if (limit <= 0) return [];
  const classIds = new Set(studentScheduledClasses(data, studentId, now).map((c) => c.id));
  return data.lessons
    .filter(
      (lesson) =>
        classIds.has(lesson.classId) &&
        lesson.status === "scheduled" &&
        Date.parse(lesson.startsAt) >= now.getTime(),
    )
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, limit);
}

export function studentNextLesson(data: StudentPortalData, studentId: string, now = new Date()) {
  return studentUpcomingLessons(data, studentId, now, 1)[0];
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

export type StudentWeekStripDay = {
  dateKey: string;
  weekdayDate: Date;
  dots: number;
  isToday: boolean;
  isPast: boolean;
  isNext: boolean;
};

export type StudentWeekStrip = {
  nextLesson: StudentLesson | undefined;
  days: StudentWeekStripDay[];
};

/** Build the Monday–Sunday week strip around `now` in `displayZone`. */
export function studentWeekStrip(
  data: StudentPortalData,
  studentId: string,
  now = new Date(),
  displayZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): StudentWeekStrip {
  const todayKey = dateInZone(now, displayZone);
  const weekday = new Date(`${todayKey}T12:00:00Z`).getUTCDay();
  const mondayKey = addDays(todayKey, -((weekday + 6) % 7));
  const classIds = new Set(studentScheduledClasses(data, studentId, now).map((c) => c.id));
  const nextLesson = studentNextLesson(data, studentId, now);
  const nextParsed = nextLesson ? Date.parse(nextLesson.startsAt) : Number.NaN;
  const nextLessonKey = Number.isFinite(nextParsed)
    ? dateInZone(new Date(nextParsed), displayZone)
    : null;

  const dotCounts = new Map<string, number>();
  for (const lesson of data.lessons) {
    if (lesson.status !== "scheduled" || !classIds.has(lesson.classId)) continue;
    const parsed = Date.parse(lesson.startsAt);
    if (!Number.isFinite(parsed)) continue;
    const dayKey = dateInZone(new Date(parsed), displayZone);
    dotCounts.set(dayKey, (dotCounts.get(dayKey) ?? 0) + 1);
  }

  const days: StudentWeekStripDay[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const dateKey = addDays(mondayKey, offset);
    days.push({
      dateKey,
      weekdayDate: new Date(`${dateKey}T12:00:00Z`),
      dots: dotCounts.get(dateKey) ?? 0,
      isToday: dateKey === todayKey,
      isPast: dateKey < todayKey,
      isNext: dateKey === nextLessonKey,
    });
  }

  return { nextLesson, days };
}

export type StudentHomeworkAttentionItem = {
  lessonId: string;
  startsAt: string;
  status: "incomplete" | "poor";
};

export type StudentHomeworkOverview = {
  total: number;
  completed: number;
  incomplete: number;
  poor: number;
  rate: number | null;
  tone: "red" | "yellow" | "neutral";
  attentionItems: StudentHomeworkAttentionItem[];
};

/** Summarize past assigned homework and return attention items newest-first. */
export function studentHomeworkOverview(
  records: Pick<HomeworkRecord, "lessonId" | "startsAt" | "status">[],
  now = Date.now(),
): StudentHomeworkOverview {
  let total = 0;
  let completed = 0;
  let incomplete = 0;
  let poor = 0;
  const attentionItems: StudentHomeworkAttentionItem[] = [];

  for (const record of records) {
    if (!(Date.parse(record.startsAt) <= now) || record.status === "not_assigned") continue;
    total += 1;
    if (record.status === "completed") completed += 1;
    else if (record.status === "incomplete") {
      incomplete += 1;
      attentionItems.push({
        lessonId: record.lessonId,
        startsAt: record.startsAt,
        status: "incomplete",
      });
    } else if (record.status === "poor") {
      poor += 1;
      attentionItems.push({
        lessonId: record.lessonId,
        startsAt: record.startsAt,
        status: "poor",
      });
    }
  }

  attentionItems.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

  return {
    total,
    completed,
    incomplete,
    poor,
    rate: total > 0 ? Math.round((completed / total) * 100) : null,
    tone: incomplete > 0 ? "red" : poor > 0 ? "yellow" : "neutral",
    attentionItems,
  };
}

export type StudentAttendanceAttentionItem = {
  lessonId: string;
  startsAt: string;
  status: "absent" | "late";
};

/** Return past non-cancelled absent or late attendance records newest-first. */
export function studentAttendanceAttentionItems(
  records: Pick<LessonAttendanceRecord, "lessonId" | "startsAt" | "status" | "lessonStatus">[],
  now = Date.now(),
): StudentAttendanceAttentionItem[] {
  const items: StudentAttendanceAttentionItem[] = [];
  for (const record of records) {
    if (record.lessonStatus === "cancelled") continue;
    if (!(Date.parse(record.startsAt) <= now)) continue;
    if (record.status !== "absent" && record.status !== "late") continue;
    items.push({
      lessonId: record.lessonId,
      startsAt: record.startsAt,
      status: record.status,
    });
  }
  return items.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
}

export type StudentBillingRunwayCapsule = "covered" | "partial" | "uncovered";

export type StudentBillingRunwayAccount = {
  id: string;
  name: string | undefined;
  currency: string;
  paidThrough: string | null;
  coveredLessons: number;
  capsules: StudentBillingRunwayCapsule[];
  status: "covered" | "low" | "uncovered";
};

const RUNWAY_CAPSULE_COUNT = 8;

function buildRunwayCapsules(
  upcomingStatuses: StudentBillingRunwayCapsule[],
  paidThrough: string | null,
  todayKey: string,
): StudentBillingRunwayCapsule[] {
  if (upcomingStatuses.length > 0) {
    const capsules = upcomingStatuses.slice(0, RUNWAY_CAPSULE_COUNT);
    while (capsules.length < RUNWAY_CAPSULE_COUNT) capsules.push("uncovered");
    return capsules;
  }
  const fallback: StudentBillingRunwayCapsule =
    paidThrough && paidThrough >= todayKey ? "covered" : "uncovered";
  return Array.from({ length: RUNWAY_CAPSULE_COUNT }, () => fallback);
}

function runwayStatus(
  paidThrough: string | null,
  coveredLessons: number,
  todayKey: string,
): "covered" | "low" | "uncovered" {
  if ((!paidThrough || paidThrough < todayKey) && coveredLessons === 0) return "uncovered";
  if (coveredLessons > 0 && coveredLessons <= 2) return "low";
  return "covered";
}

/** Build the 8-capsule upcoming tuition runway per balance or legacy billing account. */
export function studentBillingRunway(
  data: StudentPortalData,
  displayZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  now = new Date(),
): StudentBillingRunwayAccount[] {
  const todayKey = dateInZone(now, displayZone);

  if (data.courses) {
    const coursesSnapshot = data.courses;
    return coursesSnapshot.balances.map((account) => {
      const records = tuitionCoverageRecords(coursesSnapshot, account, displayZone);
      const paidThrough = tuitionCoverageSummary(
        coursesSnapshot,
        account,
        displayZone,
        records,
      ).coveredThrough;
      const upcoming = records
        .filter((record) => record.date >= todayKey)
        .sort((a, b) => (a.startsAt ?? a.date).localeCompare(b.startsAt ?? b.date));
      const coveredLessons = upcoming.filter((record) => record.status === "covered").length;
      const capsules = buildRunwayCapsules(
        upcoming.map((record) => record.status),
        paidThrough,
        todayKey,
      );
      const name =
        coursesSnapshot.state.courses.find((course) => course.id === account.courseId)?.name ??
        data.classes.find((cohort) => cohort.engineId === account.courseId)?.name;

      return {
        id: `${account.courseId}/${account.currency}`,
        name,
        currency: account.currency,
        paidThrough,
        coveredLessons,
        capsules,
        status: runwayStatus(paidThrough, coveredLessons, todayKey),
      };
    });
  }

  return data.billings.map((account) => {
    const paidThrough = account.paidThrough || null;
    const upcoming = data.lessons
      .filter((lesson) => lesson.classId === account.classId && lesson.status === "scheduled")
      .flatMap((lesson) => {
        const parsed = Date.parse(lesson.startsAt);
        if (!Number.isFinite(parsed)) return [];
        const dateKey = dateInZone(new Date(parsed), displayZone);
        return dateKey >= todayKey ? [{ dateKey, parsed }] : [];
      })
      .sort((a, b) => a.parsed - b.parsed);

    const statuses: StudentBillingRunwayCapsule[] = upcoming.map(({ dateKey }) =>
      paidThrough && dateKey <= paidThrough ? "covered" : "uncovered",
    );
    const coveredLessons = statuses.filter((status) => status === "covered").length;

    return {
      id: `${account.classId}/${account.currency}`,
      name: data.classes.find((cohort) => cohort.id === account.classId)?.name ?? account.className,
      currency: account.currency,
      paidThrough,
      coveredLessons,
      capsules: buildRunwayCapsules(statuses, paidThrough, todayKey),
      status: runwayStatus(paidThrough, coveredLessons, todayKey),
    };
  });
}

export type StudentPendingEvaluation = {
  id: string;
  classId: string;
  className: string;
  component: "midterm" | "final";
  title: string;
};

/** List pending midterm/final teacher evaluations for exam-enabled cohorts, deduped by exam id. */
export function studentPendingEvaluations(
  data: Pick<StudentPortalData, "classes" | "courses" | "exams">,
  examsOverride?: StudentPortalData["exams"],
): StudentPendingEvaluation[] {
  const featureData = {
    classes: data.classes,
    courses: data.courses,
    attendanceRecords: [],
    homeworkRecords: [],
    performanceRecords: [],
  };
  const seen = new Set<string>();
  const pending: StudentPendingEvaluation[] = [];
  for (const exam of examsOverride ?? data.exams) {
    if (!exam.evaluationRequired || !exam.component || !exam.classId) continue;
    if (cohortLearningFeatures(featureData, exam.classId).exams === false) continue;
    if (seen.has(exam.id)) continue;
    seen.add(exam.id);
    pending.push({
      id: exam.id,
      classId: exam.classId,
      className: exam.className,
      component: exam.component,
      title: exam.title,
    });
  }
  return pending;
}
