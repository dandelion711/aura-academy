import assert from "node:assert/strict";
import { test } from "node:test";
import { balances, emptyState, execute, type Command } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import { visibleTeacherStudentBilling } from "./teacher-billing.ts";

const now = "2026-10-15T08:00:00.000Z";
function fixture() {
  let id = 0;
  const command = (type: string, courseId: string, data: Command["data"]): Command => ({
    id: `billing-${++id}`,
    type,
    courseId: type === "course.create" ? undefined : courseId,
    data,
    reason: "Billing fixture",
  });
  return execute(
    emptyState(),
    [
      ...["managed", "taught", "hidden"].flatMap((courseId) => [
        command("course.create", courseId, {
          id: courseId,
          name: courseId,
          start: "2026-10-01",
          end: "2026-11-01",
          timezone: "UTC",
          subjects: [{ id: "english", name: "English" }],
        }),
        command("plan.set", courseId, {
          subjectId: "english",
          series: courseId,
          from: "2026-10-01",
          days: [4],
          time: "12:00",
          minutes: 60,
          teachers: courseId === "taught" ? ["teacher"] : ["other"],
        }),
        command("enrollment.set", courseId, { studentId: "student", from: "2026-10-01" }),
        command("tuition.set", courseId, { from: "2026-10-01", amount: 1000, currency: "USD" }),
        command("course.status", courseId, { status: "active" }),
      ]),
      command("course.managers", "managed", { teacherIds: ["teacher"] }),
      command("receipt.record", "hidden", {
        studentId: "student",
        amount: 8000,
        currency: "USD",
        date: "2026-10-01",
        payer: "Private payer",
        reference: "Private reference",
        status: "settled",
      }),
    ],
    { id: "admin", role: "admin", active: true },
    "2026-10-01T00:00:00.000Z",
    0,
  );
}

test("teachers see summary totals only for managed and currently taught cohorts", () => {
  const state = fixture();
  const rows = visibleTeacherStudentBilling(state, "teacher", "teacher", now);
  assert.deepEqual([...new Set(rows.map((row) => row.courseId))].sort(), ["managed", "taught"]);
  const authoritative = balances(state, now);
  for (const row of rows) {
    const expected = authoritative.find((account) => account.courseId === row.courseId)!;
    assert.equal(row.dueNow, expected.dueNow);
    assert.equal(row.outstanding, expected.outstanding);
    assert.equal(row.currentBalance, expected.sharedAccountFunds);
    assert.equal(row.paidThrough, expected.paidThrough);
    assert.deepEqual(
      Object.keys(row).sort(),
      [
        "courseId",
        "studentId",
        "currency",
        "dueNow",
        "currentBalance",
        "outstanding",
        "paidThrough",
      ].sort(),
    );
  }
  assert.ok(
    rows.some((row) => row.dueNow > 0),
    "overdue tuition remains visible",
  );
  assert.ok(
    rows.some((row) => row.paidThrough),
    "paid coverage remains visible",
  );
  assert.notDeepEqual(
    rows.map((row) => row.dueNow),
    balances(filterCourseState(state, "teacher", "teacher"), now).map((row) => row.dueNow),
  );
  const safe = filterCourseState(state, "teacher", "teacher");
  assert.deepEqual(safe.terms, []);
  assert.deepEqual(safe.obligations, []);
  assert.deepEqual(safe.events, []);
});

test("revoked managers, former teachers, unrelated callers and other roles get no billing", () => {
  const state = fixture();
  assert.deepEqual(visibleTeacherStudentBilling(state, "stranger", "teacher", now), []);
  for (const role of ["student", "admin", "unknown"])
    assert.deepEqual(visibleTeacherStudentBilling(state, "teacher", role, now), []);
  state.courses.find((course) => course.id === "managed")!.managerIds = [];
  state.courses.find((course) => course.id === "managed")!.createdBy = "teacher";
  state.plans.forEach((plan) => {
    plan.until = "2026-10-10";
  });
  state.sessions.forEach((session) => {
    session.date = "2026-10-01";
  });
  assert.deepEqual(visibleTeacherStudentBilling(state, "teacher", "teacher", now), []);
});

test("currencies stay separate and students without enrollment are excluded", () => {
  const state = fixture();
  state.events.push({
    ...state.events[0],
    id: "eur",
    currency: "EUR",
    amount: 700,
    legs: [{ courseId: "managed", studentId: "student", currency: "EUR", amount: 700 }],
  });
  state.events.push({
    ...state.events[0],
    id: "unenrolled",
    amount: 900,
    legs: [{ courseId: "managed", studentId: "stranger", currency: "USD", amount: 900 }],
  });
  const rows = visibleTeacherStudentBilling(state, "teacher", "teacher", now);
  assert.deepEqual(
    rows.filter((row) => row.courseId === "managed").map((row) => row.currency),
    ["EUR", "USD"],
  );
  assert.equal(rows.find((row) => row.currency === "EUR")?.currentBalance, 700);
  assert.ok(rows.every((row) => row.studentId === "student"));
});
