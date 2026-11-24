import assert from "node:assert/strict";
import { test } from "node:test";
import type { StudentPortalData } from "./portal-api";
import { emptyState } from "./course-platform/domain.ts";
import { cohortPerformance } from "./performance.ts";
import { weightedAttendanceRate } from "./student-performance.ts";
import {
  studentAttendanceEnabled,
  studentHomeworkSummary,
  studentNextLesson,
  studentOverviewData,
} from "./student-overview.ts";

const now = new Date("2026-10-01T12:00:00Z");

test("homework warnings include older exceptions and prioritize incomplete work", () => {
  const records = [
    { startsAt: "2026-10-01T10:00:00Z", status: "completed" },
    { startsAt: "2026-09-28T10:00:00Z", status: "poor" },
    { startsAt: "2026-09-25T10:00:00Z", status: "incomplete" },
    { startsAt: "2026-09-24T10:00:00Z", status: "poor" },
  ] as const;
  assert.deepEqual(studentHomeworkSummary([...records], now.getTime()), {
    total: 4,
    incomplete: 1,
    poor: 2,
    tone: "red",
  });
  assert.deepEqual(
    studentHomeworkSummary(
      records.filter((r) => r.status !== "incomplete"),
      now.getTime(),
    ),
    {
      total: 3,
      incomplete: 0,
      poor: 2,
      tone: "yellow",
    },
  );
  assert.deepEqual(
    studentHomeworkSummary(
      records.filter((r) => r.status === "completed"),
      now.getTime(),
    ),
    {
      total: 1,
      incomplete: 0,
      poor: 0,
      tone: "neutral",
    },
  );
});

test("upcoming, unassigned and invalid homework dates do not create warnings or completed totals", () => {
  assert.deepEqual(
    studentHomeworkSummary(
      [
        { startsAt: "2026-10-02T10:00:00Z", status: "incomplete" },
        { startsAt: "2026-10-02T10:00:00Z", status: "poor" },
        { startsAt: "2026-09-28T10:00:00Z", status: "not_assigned" },
        { startsAt: "invalid", status: "incomplete" },
      ],
      now.getTime(),
    ),
    { total: 0, incomplete: 0, poor: 0, tone: "neutral" },
  );
  assert.deepEqual(studentHomeworkSummary([], now.getTime()), {
    total: 0,
    incomplete: 0,
    poor: 0,
    tone: "neutral",
  });
});

function fixture(): StudentPortalData {
  const ids = ["current", "ended", "paused", "future", "archived", "draft", "other"];
  const classes = ids.map((id) => ({
    id: `class-${id}`,
    engineId: id,
    name: id,
    status: id === "archived" ? "archived" : id === "draft" ? "draft" : "active",
    startsOn: "2026-01-01",
    endsOn: "",
    subjects: [{ id: `subject-${id}` }],
  })) as StudentPortalData["classes"];
  return {
    classes,
    courses: {
      now: now.toISOString(),
      identities: {},
      balances: ids.map((courseId) => ({ courseId, studentId: "student" })),
      state: {
        ...emptyState(),
        courses: ids.map((id) => ({ id, timezone: "UTC" })),
        enrollments: ids.map((courseId) => ({
          courseId,
          studentId: courseId === "other" ? "someone-else" : "student",
          from: courseId === "future" ? "2026-11-01" : "2026-01-01",
          until: courseId === "ended" ? "2026-10-01" : null,
          pauses: courseId === "paused" ? [{ from: "2026-10-01", until: null }] : [],
        })),
      },
    },
    lessons: ids.map((id) => ({
      id: `lesson-${id}`,
      classId: `class-${id}`,
      status: "scheduled",
      startsAt: "2026-10-02T12:00:00Z",
    })),
    attendanceRecords: ids.map((id) => ({
      lessonId: `lesson-${id}`,
      classId: `class-${id}`,
      status: id === "current" ? "present" : "absent",
      startsAt: "2026-09-01T12:00:00Z",
    })),
    homeworkRecords: ids.map((id) => ({
      lessonId: `lesson-${id}`,
      classId: `class-${id}`,
      status: id === "current" ? "completed" : "incomplete",
      startsAt: "2026-09-01T12:00:00Z",
    })),
    performanceRecords: ids.map((id) => ({ classId: `class-${id}`, score: 90 })),
    announcements: [...ids.map((id) => ({ classId: `class-${id}` })), { id: "general" }],
    billing: null,
    billings: ids.map((id) => ({ classId: `class-${id}` })),
    payments: [],
    lessonCoverage: [],
    exams: [],
    certificates: [],
  } as unknown as StudentPortalData;
}

test("overview cards include only active cohorts with a current student enrollment", () => {
  const original = fixture();
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current"],
  );
  for (const rows of [data.lessons, data.homeworkRecords, data.performanceRecords, data.billings]) {
    assert.deepEqual(
      rows.map((r) => r.classId),
      ["class-current"],
    );
  }
  assert.equal(weightedAttendanceRate(data.attendanceRecords, now.getTime()), 100);
  assert.equal(cohortPerformance(data, "class-current", now.getTime()).overall, 97);
  assert.deepEqual(
    data.announcements.map((a) => a.classId),
    ["class-current", undefined],
  );
  assert.deepEqual(
    data.courses?.balances.map((a) => a.courseId),
    ["current"],
  );
  assert.equal(data.billing?.classId, "class-current");
  assert.equal(original.classes.length, 7);
  assert.equal(original.courses?.balances.length, 7);
  assert.equal(original.homeworkRecords.length, 7);
});

test("next lesson includes a future enrollment while current summaries stay empty", () => {
  const data = fixture();
  data.classes = data.classes.filter((c) => c.engineId === "future");
  data.classes[0].startsOn = "2026-11-01";
  data.lessons = [
    {
      ...data.lessons[0],
      id: "first-future-lesson",
      classId: "class-future",
      startsAt: "2026-11-01T10:00:00Z",
    },
  ];
  assert.equal(studentOverviewData(data, "student", now).lessons.length, 0);
  assert.equal(studentNextLesson(data, "student", now)?.id, "first-future-lesson");
  assert.equal(studentNextLesson(data, "former-student", now), undefined);
  data.classes[0].status = "finished";
  assert.equal(studentNextLesson(data, "student", now), undefined);
});

test("next lesson sorts current and upcoming lessons and excludes cancelled and inactive cohorts", () => {
  const data = fixture();
  for (const lesson of data.lessons) lesson.startsAt = "2026-11-02T10:00:00Z";
  const upcoming = data.lessons.find((l) => l.classId === "class-future")!;
  upcoming.startsAt = "2026-11-01T10:00:00Z";
  const originalOrder = data.lessons.map((l) => l.id);
  assert.equal(studentNextLesson(data, "student", now)?.id, upcoming.id);
  upcoming.status = "cancelled";
  assert.equal(studentNextLesson(data, "student", now)?.classId, "class-current");
  data.lessons.find((l) => l.classId === "class-current")!.startsAt = "2026-09-01T10:00:00Z";
  assert.equal(studentNextLesson(data, "student", now), undefined);
  assert.deepEqual(
    data.lessons.map((l) => l.id),
    originalOrder,
  );
});

test("students without an active cohort see empty summaries instead of historical data", () => {
  const data = studentOverviewData(fixture(), "former-student", now);
  assert.equal(data.classes.length, 0);
  assert.equal(data.lessons.length, 0);
  assert.equal(data.attendanceRecords.length, 0);
  assert.equal(data.homeworkRecords.length, 0);
  assert.equal(data.performanceRecords.length, 0);
  assert.equal(data.courses?.balances.length, 0);
  assert.equal(data.billing, null);
  assert.deepEqual(
    data.announcements.map((a) => a.id),
    ["general"],
  );
});

test("legacy and demo cohorts exclude draft, archived, completed and upcoming classes", () => {
  const original = fixture();
  delete original.courses;
  original.classes.find((c) => c.id === "class-ended")!.endsOn = "2026-09-30";
  original.classes.find((c) => c.id === "class-future")!.startsOn = "2026-11-01";
  original.classes = original.classes.filter(
    (c) => !["class-paused", "class-other"].includes(c.id),
  );
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current"],
  );
  assert.equal(data.billings.length, 1);
  assert.equal(data.billing?.classId, "class-current");
});

test("multiple current cohorts remain visible and account counts use engine identities", () => {
  const original = fixture();
  original.courses!.state.enrollments.find((e) => e.courseId === "paused")!.pauses = [];
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current", "class-paused"],
  );
  assert.deepEqual(
    data.courses?.balances.map((a) => a.courseId),
    ["current", "paused"],
  );
  assert.equal(data.billings.length, 2);
  assert.equal(data.billing, null);
});

test("finished cohorts leave every current overview summary while keeping the original history", () => {
  const original = fixture();
  original.classes.find((c) => c.id === "class-current")!.status = "finished";
  const overview = studentOverviewData(original, "student", now);
  assert.equal(overview.classes.length, 0);
  assert.equal(overview.lessons.length, 0);
  assert.equal(overview.homeworkRecords.length, 0);
  assert.equal(overview.attendanceRecords.length, 0);
  assert.equal(overview.performanceRecords.length, 0);
  assert.equal(overview.billings.length, 0);
  assert.equal(overview.courses?.balances.length, 0);
  assert.equal(original.classes.find((c) => c.id === "class-current")!.status, "finished");
  assert.ok(original.homeworkRecords.some((h) => h.classId === "class-current"));
});

test("attendance setting includes upcoming enrollment without including future results", () => {
  const data = fixture();
  data.classes = data.classes.filter((c) => c.engineId === "future");
  assert.equal(studentAttendanceEnabled(data, "student", now), true);
  assert.equal(studentOverviewData(data, "student", now).attendanceRecords.length, 0);
  data.courses!.state.courses.find((c) => c.id === "future")!.learningFeatures = {
    attendance: false,
    classwork: true,
    homework: true,
    exams: true,
  };
  assert.equal(studentAttendanceEnabled(data, "student", now), false);
  assert.equal(studentAttendanceEnabled(data, "unrelated", now), null);
  data.classes[0].status = "finished";
  assert.equal(studentAttendanceEnabled(data, "student", now), null);
});
