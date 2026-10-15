import { test } from "node:test";
import assert from "node:assert/strict";
import { cohortPaymentCurrency, emptyState, type State } from "./domain.ts";
import { filterCourseState } from "./access.ts";
function fixture(): State {
  const s = emptyState();
  s.courses = [
    { id: "course", name: "Course", status: "active" },
    { id: "draft", name: "Secret draft", status: "draft" },
  ] as State["courses"];
  const lesson = {
    subjectId: "math",
    series: null,
    date: "2026-10-01",
    startsAt: "2026-10-01T12:00:00Z",
    timezone: "UTC",
    minutes: 60,
    actualMinutes: null,
    resourceId: null,
    status: "planned" as const,
    exception: false,
    predecessors: [],
    studentCharge: true,
    teacherPay: true,
    reason: "",
  };
  s.sessions = [
    {
      ...lesson,
      id: "a",
      courseId: "course",
      teachers: ["teacher"],
      attendance: {
        student: { status: "present", charge: true },
        other: { status: "excused", charge: false },
      },
      reason: "Private correction",
    },
    { ...lesson, id: "b", courseId: "draft", teachers: ["teacher"] },
    { ...lesson, id: "c", courseId: "course", teachers: ["other-teacher"] },
  ] as State["sessions"];
  s.enrollments = [
    {
      id: "a",
      courseId: "course",
      studentId: "student",
      from: "2026-01-01",
      until: null,
      pauses: [],
    },
    {
      id: "b",
      courseId: "course",
      studentId: "other",
      from: "2026-01-01",
      until: null,
      pauses: [],
    },
    { id: "d", courseId: "draft", studentId: "student" },
  ] as State["enrollments"];
  s.events = [
    {
      id: "receipt",
      date: "2026-09-01",
      source: null,
      status: "settled",
      kind: "receipt",
      amount: 30000,
      currency: "AED",
      payer: "Parent",
      reference: "BANK-1",
      reason: "Private note",
      legs: [
        { studentId: "student", courseId: "course", amount: 10000, currency: "AED" },
        { studentId: "other", courseId: "course", amount: 20000, currency: "AED" },
      ],
    },
  ] as State["events"];
  s.obligations = [
    { id: "a", studentId: "student", courseId: "course", amount: 10000 },
    { id: "b", studentId: "other", courseId: "course", amount: 20000 },
  ] as State["obligations"];
  s.earnings = [
    { id: "a", teacherId: "teacher", courseId: "course", amount: 5000 },
    { id: "b", teacherId: "other-teacher", courseId: "course", amount: 6000 },
  ] as State["earnings"];
  s.drafts = [
    { id: "a", actor: "admin", revision: 0, commands: [] },
    { id: "b", actor: "other-admin", revision: 0, commands: [] },
  ];
  s.terms = [{ id: "secret" }] as State["terms"];
  s.audit = [{ id: "secret" }] as State["audit"];
  return s;
}
test("Student receives only own money, allocation amount and attendance", () => {
  const safe = filterCourseState(fixture(), "student", "student");
  assert.equal(safe.events[0].amount, 10000);
  assert.equal(safe.events[0].legs.length, 1);
  assert.equal(safe.events[0].payer, "");
  assert.equal(safe.obligations.length, 1);
  assert.deepEqual(Object.keys(safe.sessions[0].attendance!), ["student"]);
  assert.equal(safe.sessions[0].reason, "");
  assert.equal(safe.courses.length, 1);
  assert.equal(safe.earnings.length, 0);
  assert.equal(safe.audit.length, 0);
  assert.equal(safe.terms.length, 0);
});
test("Teacher receives own assignments and earnings without student finances", () => {
  const safe = filterCourseState(fixture(), "teacher", "teacher");
  assert.deepEqual(
    safe.sessions.map((x) => x.id),
    ["a"],
  );
  assert.equal(safe.earnings.length, 1);
  assert.equal(safe.earnings[0].teacherId, "teacher");
  assert.equal(safe.obligations.length, 0);
  assert.equal(safe.events.length, 0);
  assert.equal(safe.audit.length, 0);
});
test("Teacher payment defaults include only the cohort currency, without tuition details", () => {
  const state = fixture();
  state.courses[0].start = "2026-01-01";
  state.courses[0].timezone = "UTC";
  state.terms = [
    {
      id: "default",
      courseId: "course",
      from: "2026-01-01",
      until: null,
      currency: "CNY",
      amount: 25000,
      studentId: null,
      subjectId: null,
    },
    {
      id: "private",
      courseId: "course",
      from: "2026-01-01",
      until: null,
      currency: "USD",
      amount: 1000,
      studentId: "student",
      subjectId: null,
    },
  ] as State["terms"];
  const safe = filterCourseState(state, "teacher", "teacher");
  assert.equal(safe.courses[0].defaultCurrency, "CNY");
  assert.equal(cohortPaymentCurrency(safe, "course", "2026-10-15"), "CNY");
  assert.deepEqual(safe.terms, []);
  assert.equal(state.courses[0].defaultCurrency, undefined);
});
test("Administrator drafts remain private to their author", () => {
  const safe = filterCourseState(fixture(), "admin", "admin");
  assert.deepEqual(
    safe.drafts.map((x) => x.id),
    ["a"],
  );
});
test("Unrelated account cannot retrieve another cohort", () => {
  const safe = filterCourseState(fixture(), "stranger", "student");
  assert.equal(safe.courses.length, 0);
  assert.equal(safe.events.length, 0);
  assert.equal(safe.sessions.length, 0);
  assert.equal(safe.obligations.length, 0);
});

test("Historical wallet money remains visible after an enrollment is removed", () => {
  const s = fixture();
  s.courses.push({ ...s.courses[0], id: "old", status: "archived" });
  s.events[0].legs.push({ studentId: "student", courseId: "old", amount: 5000, currency: "AED" });
  const safe = filterCourseState(s, "student", "student");
  assert.ok(safe.courses.some((c) => c.id === "old"));
  assert.equal(
    safe.events[0].legs.reduce((n, l) => n + l.amount, 0),
    15000,
  );
  assert.equal(
    safe.events[0].legs.some((l) => l.studentId !== "student"),
    false,
  );
});
