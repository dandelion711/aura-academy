import type { StudentPortalData } from "./portal-api";
import type { MonthlyReportVersion } from "./notifications";
import { weightedAttendanceRate } from "./student-performance.ts";

/** Reports are read in pages; choose revisions by identity, never arrival order. */
export function latestPerformanceReports(reports: MonthlyReportVersion[]) {
  const latest = new Map<string, MonthlyReportVersion>();
  for (const report of reports) {
    const previous = latest.get(report.report_id);
    if (!previous || previous.revision < report.revision) latest.set(report.report_id, report);
  }
  return [...latest.values()];
}

export function cohortPerformance(
  data: Pick<StudentPortalData, "attendanceRecords" | "homeworkRecords" | "performanceRecords">,
  classId: string,
  now = Date.now(),
) {
  const attendance = data.attendanceRecords.filter(
    (r) => r.classId === classId && r.status && Date.parse(r.startsAt) <= now,
  );
  const homework = data.homeworkRecords.filter(
    (r) => r.classId === classId && r.status !== "not_assigned" && Date.parse(r.startsAt) <= now,
  );
  const classwork = data.performanceRecords.filter((r) => r.classId === classId);
  const scores = {
    attendance: attendance.length ? weightedAttendanceRate(attendance, now) : null,
    homework: homework.length
      ? Math.round(
          (100 * homework.filter((r) => r.status === "completed").length) / homework.length,
        )
      : null,
    classwork: classwork.length
      ? Math.round(classwork.reduce((sum, r) => sum + r.score, 0) / classwork.length)
      : null,
  };
  return {
    ...scores,
    overall: Object.values(scores).every((v) => v !== null)
      ? Math.round((scores.attendance! + scores.homework! + scores.classwork!) / 3)
      : null,
    attendanceCount: attendance.length,
    homeworkCount: homework.length,
    classworkCount: classwork.length,
  };
}

export type PerformanceClass = {
  id: string;
  name: string;
  level: string;
  status: "Current" | "Paused" | "Upcoming" | "Completed" | "Archived";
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
  const order = { Current: 0, Paused: 1, Upcoming: 2, Completed: 3, Archived: 4 };
  return result.sort(
    (a, b) =>
      order[a.status] - order[b.status] || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}
