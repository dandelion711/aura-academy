import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyState, execute, balances, type Command } from "./course-platform/domain.ts";
import { filterCourseState } from "./course-platform/access.ts";
import { visibleTeacherStudentBilling } from "./course-platform/teacher-billing.ts";
import { portalAttendance } from "./course-platform/portal-adapter.ts";
import { studentViewData } from "./student-view.ts";
import type { CoursePortalSnapshot } from "./course-platform/api";
import type { StudentPortalData } from "./portal-api";

const now = "2026-10-20T12:00:00Z";
function fixture() {
  let state = emptyState();
  for (const [id, teacher, students] of [
    ["shared", "teacher", ["student", "peer"]],
    ["private", "other-teacher", ["student"]],
    ["unrelated", "other-teacher", ["peer"]],
  ] as const) {
    const command = (type: string, data: Command["data"]): Command => ({
      id: `${id}-${type}`,
      type,
      data,
      courseId: type === "course.create" ? undefined : id,
      reason: "Test",
    });
    state = execute(
      state,
      [
        command("course.create", {
          id,
          name: id,
          start: "2026-10-01",
          end: "2026-10-31",
          timezone: "UTC",
          subjects: [{ id: "subject", name: "Speaking" }],
        }),
        command("plan.set", {
          series: id,
          subjectId: "subject",
          from: "2026-10-01",
          days: [1],
          time: id === "private" ? "10:00" : "14:00",
          minutes: 60,
          teachers: [teacher],
        }),
        ...students.map((studentId) => ({
          ...command("enrollment.set", { studentId, from: "2026-10-01" }),
          id: `${id}-enroll-${studentId}`,
        })),
        command("tuition.set", { from: "2026-10-01", amount: 10000, currency: "USD" }),
        command("course.status", { status: "active" }),
      ],
      { id: "admin", role: "admin", active: true },
      "2026-09-01T00:00:00Z",
      state.revision,
    );
  }
  state = execute(
    state,
    [
      {
        id: "receipt",
        courseId: "shared",
        type: "receipt.record",
        reason: "Test",
        data: { studentId: "student", amount: 75000, currency: "USD", date: "2026-09-01" },
      },
    ],
    { id: "admin", role: "admin", active: true },
    "2026-09-01T00:00:00Z",
    state.revision,
  );
  const snapshot: CoursePortalSnapshot = {
    state,
    now,
    balances: balances(state, now),
    identities: Object.fromEntries(
      [
        ...state.courses.map((c) => c.id),
        ...state.courses.map((c) => `${c.id}/subject`),
        ...state.sessions.map((l) => l.id),
      ].map((id) => [id, `db-${id}`]),
    ),
    people: [
      { id: "student", name: "Maya", role: "student" },
      { id: "peer", name: "Leo", role: "student" },
    ],
  };
  const homeworkRecords = portalAttendance(snapshot).map((row) => ({
    id: `${row.lessonId}/${row.studentId}`,
    lessonId: row.lessonId,
    classId: row.classId,
    className: row.className,
    subjectId: "subject",
    subjectName: "Speaking",
    startsAt: row.startsAt,
    studentId: row.studentId,
    studentName: row.studentName,
    status: "completed" as const,
  }));
  const data: StudentPortalData = {
    classes: [],
    lessons: [],
    attendanceRecords: [],
    homeworkRecords,
    performanceRecords: [],
    billing: null,
    billings: [],
    payments: [],
    lessonCoverage: [],
    announcements: ["shared", "private", "unrelated"].map((id) => ({
      id,
      classId: `db-${id}`,
      audience: "students",
      title: id,
      body: id,
      author: "Teacher",
      createdAt: now,
    })),
    exams: ["shared", "private", "unrelated"].map((id) => ({
      id,
      classId: `db-${id}`,
      title: "Midterm",
      className: id,
      score: 80,
    })),
    certificates: ["shared", "private", "unrelated"].map((id) => ({
      id,
      classId: `db-${id}`,
      title: id,
      issuedAt: now,
    })),
    publishedReports: [
      {
        id: "report",
        report_id: "report",
        revision: 1,
        class_id: "db-shared",
        published_at: now,
        snapshot: {
          month: "2026-10",
          subjects: ["shared", "private"].map((id) => ({
            class_id: `db-${id}`,
            class_name: id,
            subject_id: "subject",
            subject_name: "Speaking",
            teacher_name: "Teacher",
            score: 80,
            note: "Saved note",
          })),
        },
      },
    ],
  };
  return { snapshot, data };
}

test("admin student view removes peers and unrelated cohorts while preserving authoritative wallet balances", () => {
  const { snapshot, data } = fixture();
  const result = studentViewData(data, snapshot, "student");
  assert.deepEqual(
    result.classes.map((c) => c.id),
    ["db-shared", "db-private"],
  );
  assert.ok(result.homeworkRecords.length > 0);
  assert.ok(result.homeworkRecords.every((row) => row.studentId === "student"));
  assert.ok(result.attendanceRecords.every((row) => row.studentId === "student"));
  assert.deepEqual(
    result.courses?.balances,
    snapshot.balances.filter((a) => a.studentId === "student"),
  );
  assert.ok(
    result.courses?.state.events.every((e) => e.legs.every((leg) => leg.studentId === "student")),
  );
  assert.deepEqual(
    result.exams.map((exam) => exam.id),
    ["shared", "private"],
  );
});

test("teacher student view cannot restore hidden classes or financial agreements from a staff snapshot", () => {
  const { snapshot, data } = fixture();
  const authorized: CoursePortalSnapshot = {
    ...snapshot,
    state: filterCourseState(snapshot.state, "teacher", "teacher"),
    balances: [],
    studentBilling: visibleTeacherStudentBilling(snapshot.state, "teacher", "teacher", now),
  };
  const result = studentViewData(data, authorized, "student");
  assert.deepEqual(
    result.classes.map((c) => c.id),
    ["db-shared"],
  );
  assert.deepEqual(
    result.announcements.map((post) => post.id),
    ["shared"],
  );
  assert.deepEqual(
    result.exams.map((exam) => exam.id),
    ["shared"],
  );
  assert.deepEqual(
    result.certificates.map((certificate) => certificate.id),
    ["shared"],
  );
  assert.deepEqual(
    result.publishedReports?.[0].snapshot.subjects.map((subject) => subject.class_id),
    ["db-shared"],
  );
  assert.deepEqual(result.courses?.balances, []);
  assert.deepEqual(result.courses?.state.terms, []);
  assert.ok(result.courses?.studentBilling?.every((account) => account.studentId === "student"));
  assert.deepEqual(
    authorized.state,
    filterCourseState(snapshot.state, "teacher", "teacher"),
    "Projection never mutates the staff workspace",
  );
});

test("an unrelated student has no learning or billing data in a teacher snapshot", () => {
  const { snapshot, data } = fixture();
  const result = studentViewData(
    data,
    { ...snapshot, state: filterCourseState(snapshot.state, "teacher", "teacher"), balances: [] },
    "unknown",
  );
  assert.deepEqual(result.classes, []);
  assert.deepEqual(result.homeworkRecords, []);
  assert.deepEqual(result.exams, []);
  assert.deepEqual(result.courses?.state.events, []);
});
