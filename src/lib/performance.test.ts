import { test } from "node:test";
import assert from "node:assert/strict";
import { cohortPerformance, latestPerformanceReports, performanceClasses } from "./performance.ts";
import type { StudentPortalData } from "./portal-api";
import type { MonthlyReportVersion } from "./notifications";
const now = Date.parse("2026-10-01T12:00:00Z");
function data(): StudentPortalData {
  return {
    classes: [],
    attendanceRecords: [
      { classId: "a", status: "present", startsAt: "2026-09-01" },
      { classId: "b", status: "absent", startsAt: "2026-09-01" },
      { classId: "a", status: "absent", startsAt: "2026-11-01" },
    ],
    homeworkRecords: [
      { classId: "a", status: "completed", startsAt: "2026-09-01" },
      { classId: "b", status: "incomplete", startsAt: "2026-09-01" },
      { classId: "a", status: "incomplete", startsAt: "2026-11-01" },
      { classId: "a", status: "not_assigned", startsAt: "2026-09-02" },
    ],
    performanceRecords: [
      { classId: "a", score: 90 },
      { classId: "b", score: 30 },
    ],
  } as unknown as StudentPortalData;
}
test("each cohort uses its own attendance, homework and published subject scores", () => {
  assert.deepEqual(cohortPerformance(data(), "a", now), {
    attendance: 100,
    homework: 100,
    classwork: 90,
    overall: 97,
    attendanceCount: 1,
    homeworkCount: 1,
    classworkCount: 1,
  });
  assert.deepEqual(cohortPerformance(data(), "b", now), {
    attendance: 0,
    homework: 0,
    classwork: 30,
    overall: 10,
    attendanceCount: 1,
    homeworkCount: 1,
    classworkCount: 1,
  });
});
test("missing evidence is ungraded and a genuine zero remains a score", () => {
  assert.equal(cohortPerformance(data(), "new", now).overall, null);
  const d = data();
  d.performanceRecords = [];
  assert.equal(cohortPerformance(d, "a", now).classwork, null);
  assert.equal(cohortPerformance(d, "a", now).overall, null);
  d.performanceRecords = [{ classId: "a", score: 0 }] as StudentPortalData["performanceRecords"];
  assert.equal(cohortPerformance(d, "a", now).overall, 67);
});
test("latest revisions are selected by report ID regardless of page order or equal revision numbers", () => {
  const reports = Array.from({ length: 1200 }, (_, i) => ({
    id: `v${i}`,
    report_id: `r${i % 400}`,
    revision: Math.floor(i / 400) + 1,
  })) as MonthlyReportVersion[];
  assert.equal(latestPerformanceReports(reports).length, 400);
  assert.ok(latestPerformanceReports(reports.reverse()).every((r) => r.revision === 3));
});
test("same-level cohorts remain named and historical, paused and future enrollments are distinguished", () => {
  const d = data();
  d.classes = ["archived", "ended", "paused", "current", "future"].map((id) => ({
    id,
    engineId: id,
    name: `Class ${id}`,
    level: "B2",
    status: id === "archived" ? "archived" : "active",
    startsOn: "2026-01-01",
    endsOn: "",
  })) as StudentPortalData["classes"];
  d.courses = {
    state: {
      courses: d.classes.map((c) => ({ id: c.id, timezone: "UTC" })),
      enrollments: d.classes.map((c) => ({
        courseId: c.id,
        studentId: "s",
        from: c.id === "future" ? "2026-11-01" : "2026-01-01",
        until: c.id === "ended" ? "2026-10-01" : null,
        pauses: c.id === "paused" ? [{ from: "2026-10-01", until: null }] : [],
      })),
    },
  } as StudentPortalData["courses"];
  assert.deepEqual(
    performanceClasses(d, "s", new Date(now)).map((c) => [c.id, c.status]),
    [
      ["current", "Current"],
      ["paused", "Paused"],
      ["future", "Upcoming"],
      ["ended", "Completed"],
      ["archived", "Archived"],
    ],
  );
});

test("a withdrawn latest revision does not resurrect an earlier score", () => {
  const reports = [
    {
      id: "old",
      report_id: "r",
      revision: 1,
      snapshot: { month: "2026-09", subjects: [{ class_id: "a", score: 90 }] },
    },
    {
      id: "new",
      report_id: "r",
      revision: 2,
      snapshot: { month: "2026-09", withdrawn: true, subjects: [] },
    },
  ] as unknown as MonthlyReportVersion[];
  const d = data();
  d.performanceRecords = latestPerformanceReports(reports).flatMap((r) =>
    r.snapshot.subjects.map((subject) => ({ classId: subject.class_id, score: subject.score })),
  ) as StudentPortalData["performanceRecords"];
  assert.equal(cohortPerformance(d, "a", now).classwork, null);
});
