import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cohortPerformance,
  latestPerformanceReports,
  performanceAttendanceRecords,
  performanceClasses,
} from "./performance.ts";
import type { StudentPortalData } from "./portal-api";
import type { MonthlyReportVersion } from "./notifications";
const now = Date.parse("2026-10-01T12:00:00Z");
function data(): StudentPortalData {
  return {
    classes: [],
    attendanceRecords: [
      { lessonId: "a1", classId: "a", status: "present", startsAt: "2026-09-01" },
      { lessonId: "b1", classId: "b", status: "absent", startsAt: "2026-09-01" },
      { lessonId: "a2", classId: "a", status: "absent", startsAt: "2026-11-01" },
    ],
    homeworkRecords: [
      { lessonId: "a1", classId: "a", status: "completed", startsAt: "2026-09-01" },
      { lessonId: "b1", classId: "b", status: "incomplete", startsAt: "2026-09-01" },
      { lessonId: "a2", classId: "a", status: "incomplete", startsAt: "2026-11-01" },
      { lessonId: "a3", classId: "a", status: "not_assigned", startsAt: "2026-09-02" },
    ],
    performanceRecords: [
      { classId: "a", score: 90 },
      { classId: "b", score: 30 },
    ],
  } as unknown as StudentPortalData;
}
test("each cohort uses its own attendance, homework and published subject scores", () => {
  assert.deepEqual(cohortPerformance(data(), "a", now), {
    enabled: { classwork: true, homework: true, attendance: true, exams: true },
    attendance: 100,
    homework: 100,
    classwork: 90,
    overall: 97,
    attendanceCount: 2,
    homeworkCount: 3,
    classworkCount: 1,
  });
  assert.deepEqual(cohortPerformance(data(), "b", now), {
    enabled: { classwork: true, homework: true, attendance: true, exams: true },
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

test("all scheduled lessons count by default, with past markings and mixes preserved", () => {
  const d = data();
  d.attendanceRecords[0].status = "late";
  d.homeworkRecords[0].status = "poor";
  d.lessons = [
    { id: "a1", classId: "a", startsAt: "2026-09-01", status: "completed" },
    { id: "a2", classId: "a", startsAt: "2026-11-01", status: "scheduled" },
    { id: "a3", classId: "a", startsAt: "2026-09-02", status: "scheduled" },
    { id: "a4", classId: "a", startsAt: "2026-09-03", status: "scheduled" },
    { id: "a5", classId: "a", startsAt: "2026-11-02", status: "scheduled" },
  ] as StudentPortalData["lessons"];
  const before = structuredClone(d);
  assert.deepEqual(cohortPerformance(d, "a", now), {
    enabled: { classwork: true, homework: true, attendance: true, exams: true },
    attendance: 80,
    homework: 80,
    classwork: 90,
    overall: 83,
    attendanceCount: 5,
    homeworkCount: 5,
    classworkCount: 1,
  });
  assert.equal(cohortPerformance(d, "b", now).overall, 10);
  assert.deepEqual(d, before);
  assert.equal(performanceAttendanceRecords(d).filter((r) => r.status === null).length, 3);
});

test("a schedule without markings starts at 100 and cancelled lessons never contribute", () => {
  const d = data();
  d.attendanceRecords = [];
  d.homeworkRecords = [];
  d.lessons = [
    { id: "a1", classId: "a", startsAt: "2026-11-01", status: "scheduled" },
  ] as StudentPortalData["lessons"];
  assert.equal(cohortPerformance(d, "a", now).attendance, 100);
  assert.equal(cohortPerformance(d, "a", now).homework, 100);
  d.lessons[0].status = "cancelled";
  d.attendanceRecords = data().attendanceRecords;
  d.homeworkRecords = data().homeworkRecords;
  const score = cohortPerformance(d, "a", now);
  assert.equal(score.attendanceCount, 1);
  assert.equal(score.homeworkCount, 2);
  assert.equal(score.attendance, 100);
  assert.equal(score.homework, 100);
});

test("classwork is the rounded average of every published marking within the cohort", () => {
  const d = data();
  d.performanceRecords = [
    { classId: "a", subjectId: "speaking", month: "2026-08", score: 90 },
    { classId: "a", subjectId: "grammar", month: "2026-08", score: 60 },
    { classId: "a", subjectId: "speaking", month: "2026-09", score: 100 },
    { classId: "a", subjectId: "grammar", month: "2026-09", score: 0 },
    { classId: "b", subjectId: "speaking", month: "2026-09", score: 10 },
  ] as StudentPortalData["performanceRecords"];
  const score = cohortPerformance(d, "a", now);
  assert.equal(score.classwork, 63);
  assert.equal(score.classworkCount, 4);
  assert.equal(cohortPerformance(d, "b", now).classwork, 10);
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

test("all score combinations average only enabled components, including zero and no scores", () => {
  for (let mask = 0; mask < 16; mask++) {
    const features = {
      classwork: !!(mask & 1),
      homework: !!(mask & 2),
      attendance: !!(mask & 4),
      exams: !!(mask & 8),
    };
    const d = data();
    d.classes = [{ id: "b", learningFeatures: features }] as StudentPortalData["classes"];
    const score = cohortPerformance(d, "b", now);
    const included = [
      features.classwork ? 30 : null,
      features.homework ? 0 : null,
      features.attendance ? 0 : null,
    ].filter((v) => v !== null);
    assert.equal(
      score.overall,
      included.length
        ? Math.round(included.reduce((sum, v) => sum + v, 0) / included.length)
        : null,
    );
    assert.equal(score.classwork, features.classwork ? 30 : null);
    assert.equal(score.homework, features.homework ? 0 : null);
    assert.equal(score.attendance, features.attendance ? 0 : null);
    assert.equal(
      cohortPerformance(d, "a", now).overall,
      97,
      "settings do not leak to other cohorts",
    );
  }
});

test("disabled missing scores do not block overall; an enabled missing score still blocks it", () => {
  const d = data();
  d.performanceRecords = [];
  d.classes = [
    {
      id: "a",
      learningFeatures: { classwork: false, homework: true, attendance: true, exams: false },
    },
  ] as StudentPortalData["classes"];
  assert.equal(cohortPerformance(d, "a", now).overall, 100);
  d.classes[0].learningFeatures!.classwork = true;
  assert.equal(cohortPerformance(d, "a", now).overall, null);
});

test("explicitly finished cohorts remain in history without needing an end date", () => {
  const d = data();
  d.classes = [
    {
      id: "finished",
      engineId: "finished",
      name: "Finished cohort",
      level: "B2",
      status: "finished",
      startsOn: "2026-01-01",
      endsOn: "",
    },
  ] as StudentPortalData["classes"];
  assert.deepEqual(
    performanceClasses(d, "s", new Date(now)).map((c) => c.status),
    ["Finished"],
  );
  // The authoritative engine status also wins during a relational refresh.
  d.classes[0].status = "active";
  d.courses = {
    state: { courses: [{ id: "finished", status: "finished", timezone: "UTC" }], enrollments: [] },
  } as unknown as StudentPortalData["courses"];
  assert.equal(performanceClasses(d, "s", new Date(now))[0].status, "Finished");
});
