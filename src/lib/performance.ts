import type { StudentPortalData } from "./portal-api";
import type { MonthlyReportVersion } from "./notifications";
import { weightedAttendanceRate } from "./student-performance.ts";
import { learningFeatures } from "./course-platform/learning-features.ts";

type PerformanceData = Pick<
  StudentPortalData,
  "attendanceRecords" | "homeworkRecords" | "performanceRecords"
> &
  Partial<Pick<StudentPortalData, "lessons" | "classes" | "courses">>;

export function cohortLearningFeatures(data: PerformanceData, classId: string) {
  const cohort = data.classes?.find((c) => c.id === classId);
  const course = data.courses?.state.courses.find(
    (c) => c.id === (cohort?.engineId ?? classId) || data.courses?.identities[c.id] === classId,
  );
  return learningFeatures(course?.learningFeatures ?? cohort?.learningFeatures);
}

/** Fill percentage defaults from the schedule without changing saved markings. */
export function performanceAttendanceRecords(data: PerformanceData) {
  type Record = Pick<
    StudentPortalData["attendanceRecords"][number],
    "lessonId" | "classId" | "startsAt" | "lessonStatus" | "status"
  >;
  const records = new Map<string, Record>(
    data.attendanceRecords.map((record) => [record.lessonId, record]),
  );
  for (const lesson of data.lessons ?? []) {
    if (lesson.status === "cancelled") {
      records.delete(lesson.id);
      continue;
    }
    const marked = records.get(lesson.id);
    records.set(lesson.id, {
      ...lesson,
      ...marked,
      lessonId: lesson.id,
      lessonStatus: lesson.status,
      status: marked?.status ?? null,
    });
  }
  return [...records.values()].filter((record) => record.lessonStatus !== "cancelled");
}

/** Reports are read in pages; choose revisions by identity, never arrival order. */
export function latestPerformanceReports(reports: MonthlyReportVersion[]) {
  const latest = new Map<string, MonthlyReportVersion>();
  for (const report of reports) {
    const previous = latest.get(report.report_id);
    if (!previous || previous.revision < report.revision) latest.set(report.report_id, report);
  }
  return [...latest.values()];
}

export function cohortPerformance(data: PerformanceData, classId: string, now = Date.now()) {
  const enabled = cohortLearningFeatures(data, classId);
  const attendance = performanceAttendanceRecords(data).filter((r) => r.classId === classId);
  const cancelled = new Set(
    data.lessons?.filter((lesson) => lesson.status === "cancelled").map((lesson) => lesson.id),
  );
  const homework = new Map(
    data.homeworkRecords
      .filter((r) => r.classId === classId && !cancelled.has(r.lessonId))
      .map((r) => [r.lessonId, { startsAt: r.startsAt, status: r.status }]),
  );
  for (const lesson of attendance) {
    if (!homework.has(lesson.lessonId))
      homework.set(lesson.lessonId, { startsAt: lesson.startsAt, status: "not_assigned" });
  }
  const incomplete = [...homework.values()].filter(
    (r) => Date.parse(r.startsAt) <= now && (r.status === "incomplete" || r.status === "poor"),
  ).length;
  const classwork = data.performanceRecords.filter((r) => r.classId === classId);
  const scores = {
    attendance:
      enabled.attendance && attendance.length ? weightedAttendanceRate(attendance, now) : null,
    homework:
      enabled.homework && homework.size
        ? Math.round((100 * (homework.size - incomplete)) / homework.size)
        : null,
    classwork:
      enabled.classwork && classwork.length
        ? Math.round(classwork.reduce((sum, r) => sum + r.score, 0) / classwork.length)
        : null,
  };
  const included = (["attendance", "homework", "classwork"] as const)
    .filter((key) => enabled[key])
    .map((key) => scores[key]);
  return {
    ...scores,
    enabled,
    overall:
      included.length && included.every((v) => v !== null)
        ? Math.round(included.reduce<number>((sum, value) => sum + value!, 0) / included.length)
        : null,
    attendanceCount: enabled.attendance ? attendance.length : 0,
    homeworkCount: enabled.homework ? homework.size : 0,
    classworkCount: enabled.classwork ? classwork.length : 0,
  };
}

export type PerformanceClass = {
  id: string;
  name: string;
  level: string;
  status: "Current" | "Paused" | "Upcoming" | "Completed" | "Finished" | "Archived";
};
export function performanceClasses(
  data: StudentPortalData,
  studentId: string,
  now = new Date(),
): PerformanceClass[] {
  const result: PerformanceClass[] = data.classes.map((c) => {
    const course = data.courses?.state.courses.find((item) => item.id === c.engineId);
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: course?.timezone ?? "Asia/Dubai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const enrollments = data.courses?.state.enrollments.filter(
      (e) => e.courseId === c.engineId && e.studentId === studentId,
    );
    const active = enrollments?.filter((e) => e.from <= today && (!e.until || e.until > today));
    const status: PerformanceClass["status"] =
      c.status === "archived"
        ? "Archived"
        : c.status === "finished" || course?.status === "finished"
          ? "Finished"
          : c.endsOn && c.endsOn < today
            ? "Completed"
            : enrollments?.length
              ? active?.length
                ? active.some(
                    (e) => !e.pauses.some((p) => p.from <= today && (!p.until || p.until > today)),
                  )
                  ? "Current"
                  : "Paused"
                : enrollments.some((e) => e.from > today)
                  ? "Upcoming"
                  : "Completed"
              : c.startsOn && c.startsOn > today
                ? "Upcoming"
                : "Current";
    return { id: c.id, name: c.name, level: c.level, status };
  });
  // Small authorized headers keep historical cohorts discoverable before detail loads.
  for (const cohort of data.historyClasses ?? []) {
    if (!result.some((item) => item.id === cohort.id))
      result.push({
        id: cohort.id,
        name: cohort.name,
        level: cohort.level,
        status:
          cohort.status === "archived"
            ? "Archived"
            : cohort.status === "active"
              ? "Current"
              : "Finished",
      });
  }
  // Historical reports remain accessible even when a course leaves the current snapshot.
  for (const report of data.publishedReports ?? []) {
    if (report.class_id && !result.some((c) => c.id === report.class_id))
      result.push({
        id: report.class_id,
        name: report.class_name ?? report.snapshot.class_name ?? "Class",
        level: "",
        status: "Completed",
      });
    for (const subject of report.snapshot.subjects) {
      if (!result.some((c) => c.id === subject.class_id))
        result.push({
          id: subject.class_id,
          name: subject.class_name,
          level: "",
          status: "Completed",
        });
    }
  }
  for (const record of [...(data.exams ?? []), ...(data.certificates ?? [])]) {
    if (record.classId && !result.some((c) => c.id === record.classId))
      result.push({
        id: record.classId,
        name: record.className ?? "Class",
        level: "",
        status: "Completed",
      });
  }
  const order = { Current: 0, Paused: 1, Upcoming: 2, Completed: 3, Finished: 3, Archived: 4 };
  return result.sort(
    (a, b) =>
      order[a.status] - order[b.status] || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}
