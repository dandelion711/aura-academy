import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import { scopePortalState } from "./read-scope.ts";

export function historyFixture(): State {
  const state = emptyState();
  for (const [id, status] of [
    ["current", "active"],
    ["old", "finished"],
    ["archive", "archived"],
    ["unrelated", "finished"],
  ] as const) {
    state.courses.push({
      id,
      status,
      name: id,
      start: "2025-01-01",
      end: null,
      timezone: "UTC",
      endRule: "date",
      target: 0,
      dueDays: 0,
      subjects: [{ id: "subject", name: "Subject" }],
    });
    state.enrollments.push({
      id: `enroll-${id}`,
      courseId: id,
      studentId: id === "unrelated" ? "other-student" : "student",
      from: "2025-01-01",
      until: null,
      pauses: [],
    });
    state.sessions.push({
      id: `lesson-${id}`,
      courseId: id,
      subjectId: "subject",
      series: null,
      date: "2025-01-01",
      startsAt: "2025-01-01T10:00:00Z",
      timezone: "UTC",
      minutes: 60,
      actualMinutes: null,
      reason: "",
      teachers: id === "unrelated" ? ["other-teacher"] : ["teacher"],
      resourceId: null,
      status: "delivered",
      exception: false,
      predecessors: [],
      studentCharge: true,
      teacherPay: true,
      attendance: { student: { status: "present", charge: true } },
    });
  }
  state.events.push({
    id: "shared",
    kind: "receipt",
    date: "2025-01-01",
    amount: 100,
    currency: "USD",
    payer: "",
    reference: "",
    source: null,
    status: "settled",
    reason: "",
    legs: [
      { courseId: "current", studentId: "student", currency: "USD", amount: 50 },
      { courseId: "old", studentId: "student", currency: "USD", amount: 50 },
    ],
  });
  state.audit.push({
    id: "audit",
    at: "2025-01-01T00:00:00Z",
    actor: "admin",
    command: {
      id: "audit",
      type: "course.status",
      courseId: "old",
      reason: "",
      data: { status: "finished" },
    },
  });
  state.outbox.push({
    id: "notice",
    courseId: "old",
    revision: 1,
    status: "delivered",
    attempts: 1,
  });
  return state;
}

test("startup keeps discoverable headers and membership but excludes archived detail and operational history", () => {
  const state = historyFixture(),
    before = structuredClone(state);
  const current = scopePortalState(state, "current");
  assert.deepEqual(
    current.state.sessions.map((row) => row.courseId),
    ["current"],
  );
  assert.deepEqual(current.deferredCourseIds, ["old", "archive", "unrelated"]);
  assert.equal(current.state.courses.length, 4);
  assert.equal(current.state.enrollments.length, 4);
  assert.deepEqual(current.cohortTeachers.old, ["teacher"]);
  assert.deepEqual(
    current.state.events,
    [],
    "mixed-cohort events must not be rewritten or used as a partial wallet",
  );
  assert.deepEqual(current.state.audit, []);
  assert.deepEqual(current.state.outbox, []);
  assert.deepEqual(state, before, "scoping never changes canonical or recoverable records");
});

test("explicit history retains the same authorized records for students, teachers and admins", () => {
  const state = historyFixture();
  for (const [id, role] of [
    ["student", "student"],
    ["teacher", "teacher"],
    ["admin", "admin"],
  ]) {
    const authorized = filterCourseState(state, id, role);
    const history = scopePortalState(authorized, "history");
    assert.deepEqual(history.state, authorized);
    assert.deepEqual(history.deferredCourseIds, []);
    assert.ok(history.state.sessions.some((row) => row.courseId === "old"));
    assert.ok(history.state.sessions.some((row) => row.courseId === "archive"));
    if (role !== "admin") {
      assert.ok(!history.state.courses.some((row) => row.id === "unrelated"));
      assert.ok(!scopePortalState(authorized, "current").cohortTeachers.unrelated);
    }
  }
});

test("selecting one historical cohort leaves every other archived payload deferred", () => {
  const state = historyFixture();
  const authorized = filterCourseState(state, "student", "student");
  const selected = scopePortalState(authorized, "history", ["old"]);
  assert.deepEqual(
    selected.state.sessions.map((row) => row.courseId),
    ["current", "old"],
  );
  assert.deepEqual(selected.deferredCourseIds, ["archive"]);
  const unopened = scopePortalState(authorized, "history", []);
  assert.deepEqual(
    unopened.state.sessions.map((row) => row.courseId),
    ["current"],
  );
  const unrelated = scopePortalState(authorized, "history", ["unrelated"]);
  assert.deepEqual(
    unrelated.state.sessions.map((row) => row.courseId),
    ["current"],
  );
  assert.ok(!unrelated.state.courses.some((row) => row.id === "unrelated"));
});
