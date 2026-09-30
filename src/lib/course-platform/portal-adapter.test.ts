import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, execute, balances, type Command } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import {
  portalClasses,
  portalAttendance,
  portalLessons,
  integrateStudent,
  formatCourseMoney,
  localDateKey,
} from "./portal-adapter.ts";
import type { CoursePortalSnapshot } from "./api.ts";
import type { StudentPortalData } from "../portal-api.ts";
function fixture(): CoursePortalSnapshot {
  const actions: Command[] = [
    {
      id: "create",
      type: "course.create",
      reason: "Test",
      data: {
        id: "course",
        name: "English B2",
        start: "2026-10-01",
        end: "2026-10-31",
        timezone: "UTC",
        subjects: [{ id: "s", name: "Speaking" }],
      },
    },
    ...[
      [
        "plan.set",
        {
          series: "weekly",
          subjectId: "s",
          from: "2026-10-01",
          days: [1],
          time: "22:00",
          minutes: 60,
          teachers: ["teacher"],
        },
      ],
      ["enrollment.set", { studentId: "student", from: "2026-10-10", until: "2026-10-29" }],
      ["enrollment.pause", { id: "c1", from: "2026-10-18", until: "2026-10-21" }],
      ["tuition.set", { from: "2026-10-01", amount: 10000, currency: "AED" }],
      ["course.status", { status: "active" }],
    ].map(([type, data], i) => ({
      id: `c${i}`,
      type: type as string,
      data: data as Record<string, unknown>,
      courseId: "course",
      reason: "Test",
    })),
  ];
  const state = execute(
    emptyState(),
    actions,
    { id: "admin", role: "admin", active: true },
    "2026-09-01T00:00:00.000Z",
    0,
  );
  const ids = [...state.courses.map((c) => c.id), "course/s", ...state.sessions.map((l) => l.id)];
  return {
    state,
    now: "2026-09-01T00:00:00.000Z",
    balances: balances(state, "2026-09-01T00:00:00.000Z"),
    identities: Object.fromEntries(ids.map((id, i) => [id, `relational-${i}`])),
    people: [
      { id: "student", name: "Maya", role: "student" },
      { id: "teacher", name: "Elena", role: "teacher" },
    ],
  };
}
test("Portal lessons and attendance respect each learner's join, pause and leave dates", () => {
  const snapshot = fixture();
  assert.deepEqual(
    portalLessons(snapshot, "student").map((l) => l.startsAt.slice(0, 10)),
    ["2026-10-12", "2026-10-26"],
  );
  assert.equal(portalAttendance(snapshot, "student").length, 2);
  const safe = filterCourseState(snapshot.state, "student", "student");
  assert.equal(safe.sessions.length, 2);
  assert.equal(portalClasses(snapshot)[0].subjects[0].id, snapshot.identities["course/s"]);
  assert.equal(portalClasses(snapshot)[0].subjects[0].scheduleSlots.length, 0);
});
test("Staff attendance retains ended enrollments and saved marks within participation dates", () => {
  const snapshot = fixture();
  snapshot.now = "2026-11-01T00:00:00.000Z";
  const lesson = snapshot.state.sessions.find((l) => l.date === "2026-10-12")!;
  lesson.attendance = { student: { status: "present", charge: true } };

  const records = portalAttendance(snapshot);
  assert.deepEqual(
    records.map((r) => r.startsAt.slice(0, 10)).sort(),
    ["2026-10-12", "2026-10-26"],
  );
  assert.equal(records.find((r) => r.lessonId === snapshot.identities[lesson.id])?.status, "present");
  assert.ok(records.every((r) => r.studentId === "student" && r.studentName === "Maya"));
  assert.equal(records[0].classId, portalClasses(snapshot)[0].id);
});
test("Cancelled lessons stay in student schedule and attendance history but disappear from homework", () => {
  const snapshot = fixture();
  const lesson = snapshot.state.sessions.find((l) => l.date === "2026-10-12")!;
  lesson.status = "cancelled";
  const data = {
    classes: [],
    lessons: [],
    attendanceRecords: [],
    homeworkRecords: [{ lessonId: snapshot.identities[lesson.id] }],
    performanceRecords: [],
    announcements: [],
    billing: null,
    billings: [],
    payments: [],
    lessonCoverage: [],
    exams: [],
    certificates: [],
  } as unknown as StudentPortalData;
  const adapted = integrateStudent(data, snapshot, "student");
  assert.equal(adapted.lessons.length, 2);
  assert.equal(adapted.attendanceRecords.length, 2);
  assert.equal(
    adapted.attendanceRecords.find((record) => record.lessonId === snapshot.identities[lesson.id])
      ?.lessonStatus,
    "cancelled",
  );
  assert.equal(portalAttendance(snapshot).length, 1);
  assert.equal(adapted.homeworkRecords.length, 0);
  assert.equal(adapted.courses, snapshot);
});
test("Teacher substitution filters the old teacher out of lesson access", () => {
  const snapshot = fixture();
  snapshot.state.sessions[0].teachers = ["substitute"];
  const safe = filterCourseState(snapshot.state, "teacher", "teacher");
  assert.ok(safe.sessions.every((l) => l.teachers.includes("teacher")));
  assert.equal(safe.sessions.length, 3);
});
test("Meeting links keep their relational lesson identity", () => {
  const snapshot = fixture();
  const lesson = snapshot.state.sessions[1];
  snapshot.meetingUrls = { [snapshot.identities[lesson.id]]: "https://example.com/meeting" };
  assert.equal(portalLessons(snapshot, "student")[0].meetingUrl, "https://example.com/meeting");
});
test("Money uses each currency's minor units and calendar dates use the device timezone", () => {
  assert.match(formatCourseMoney(12345, "AED"), /123\.45/);
  assert.match(formatCourseMoney(12345, "JPY"), /12,345/);
  assert.match(formatCourseMoney(12345, "KWD"), /12\.345/);
  const previous = process.env.TZ;
  try {
    process.env.TZ = "Asia/Dubai";
    assert.equal(localDateKey("2026-10-01T22:00:00Z"), "2026-10-02");
    assert.equal(localDateKey("2026-10-01"), "2026-10-01");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
