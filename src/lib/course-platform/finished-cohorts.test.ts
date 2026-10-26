import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, execute, balances, preview, type Command, type State } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import { teacherCanRecordPayment } from "./teacher-access.ts";
import { visibleTeacherStudentBilling } from "./teacher-billing.ts";
import { isInactiveCohort } from "../cohort-status.ts";
import { portalClasses } from "./portal-adapter.ts";
const before = "2026-09-01T00:00:00Z";
const after = "2026-10-01T00:00:00Z";
const admin = { id: "admin", role: "admin", active: true };
let sequence = 0;
const command = (
  type: string,
  data: Command["data"] = {},
  courseId = "finished-test",
): Command => ({
  id: `finish-${++sequence}`,
  type,
  data,
  courseId: type === "course.create" ? undefined : courseId,
  reason: "Finish cohort test",
});
const run = (s: State, type: string, data: Command["data"] = {}, at = after, actor = admin) =>
  execute(s, [command(type, data)], actor, at, s.revision);
function fixture() {
  return execute(
    emptyState(),
    [
      command("course.create", {
        id: "finished-test",
        name: "Completed teaching",
        timezone: "UTC",
        start: "2026-09-01",
        end: "2026-09-30",
        subjects: [{ id: "english", name: "English" }],
      }),
      command("plan.set", {
        subjectId: "english",
        from: "2026-09-01",
        until: "2026-09-30",
        days: [1],
        time: "12:00",
        minutes: 60,
        teachers: ["teacher"],
      }),
      command("enrollment.set", { studentId: "student", from: "2026-09-01", until: "2026-09-30" }),
      command("tuition.set", { from: "2026-09-01", amount: 10000, currency: "AED" }),
      command("rate.set", {
        teacherId: "teacher",
        from: "2026-09-01",
        amount: 5000,
        currency: "AED",
      }),
      command("course.status", { status: "active" }),
      command("receipt.record", {
        studentId: "student",
        amount: 15000,
        currency: "AED",
        date: "2026-09-01",
      }),
    ],
    admin,
    before,
    0,
  );
}

test("finished is inactive; finishing preserves records, receipts, debt and prepaid funds", () => {
  const s = fixture();
  const finished = run(s, "course.status", { status: "finished" });
  assert.ok(isInactiveCohort(finished.courses[0].status));
  assert.ok(!isInactiveCohort("active"));
  assert.ok(!isInactiveCohort("draft"));
  for (const field of ["sessions", "plans", "enrollments", "events", "terms", "rates"] as const)
    assert.deepEqual(finished[field], s[field]);
  assert.deepEqual(balances(finished, after), balances(run(s, "renew"), after));
  const student = filterCourseState(finished, "student", "student");
  assert.equal(student.courses[0].status, "finished");
  assert.equal(student.sessions.length, 4);
  assert.equal(student.events[0].amount, 15000);
  assert.equal(
    portalClasses({
      state: student,
      balances: [],
      identities: { "finished-test": "class", "finished-test/english": "subject" },
      now: after,
    })[0].status,
    "finished",
  );
});

test("finishing rejects drafts, upcoming and ongoing teaching without mutating input", () => {
  const s = fixture();
  for (const at of [before, "2026-09-28T12:30:00Z"])
    assert.throws(() => run(s, "course.status", { status: "finished" }, at), /upcoming or ongoing/);
  const draft = structuredClone(s);
  draft.courses[0].status = "draft";
  assert.throws(() => run(draft, "course.status", { status: "finished" }), /Publish this draft/);
  assert.equal(s.courses[0].status, "active");
});

test("finished rolling cohorts do not generate lessons until an explicit reopen", () => {
  const s = fixture();
  s.courses[0].end = null;
  s.plans[0].until = null;
  const finish = command("course.status", { status: "finished" });
  const reviewed = preview(s, [finish], admin, after);
  assert.equal(reviewed.next.sessions.length, 4);
  const finished = execute(s, [finish], admin, after, s.revision);
  assert.deepEqual(execute(finished, [finish], admin, after, s.revision), finished);
  assert.equal(run(finished, "renew", {}, "2027-01-01T00:00:00Z").sessions.length, 4);
  const reopened = run(finished, "course.status", { status: "active" });
  assert.ok(reopened.sessions.some((l) => l.startsAt > after));
  assert.deepEqual(reopened.events, finished.events);
  assert.equal(
    run(finished, "course.status", { status: "archived" }).courses[0].status,
    "archived",
  );
});

test("finished cohorts stop monthly forecasts while retaining current and committed charges", () => {
  const s = execute(
    emptyState(),
    [
      command("course.create", {
        id: "finished-test",
        name: "Monthly",
        timezone: "UTC",
        start: "2026-09-01",
      }),
      command("enrollment.set", { studentId: "student", from: "2026-09-01" }),
      command("tuition.set", {
        from: "2026-09-01",
        amount: 10000,
        currency: "AED",
        basis: "month",
      }),
      command("course.status", { status: "active" }),
    ],
    admin,
    before,
    0,
  );
  // An invoiced future agreement remains payable even after teaching is finished.
  const future = s.obligations.find((o) => o.date === "2026-11-01")!;
  future.committed = true;
  future.invoice = "Agreed final invoice";
  const finished = run(s, "course.status", { status: "finished" }, before);
  assert.ok(finished.obligations.find((o) => o.date === "2026-09-01")!.active);
  assert.ok(finished.obligations.find((o) => o.id === future.id)!.active);
  assert.ok(
    finished.obligations
      .filter((o) => !o.committed && o.date > "2026-09-01")
      .every((o) => !o.active),
  );
  const renewed = run(finished, "renew", {}, "2027-01-01T00:00:00Z");
  assert.equal(renewed.obligations.length, finished.obligations.length);
  assert.ok(!renewed.obligations.find((o) => o.date === "2026-10-01")!.active);
  assert.ok(
    run(finished, "course.status", { status: "active" }, before).obligations.find(
      (o) => o.date === "2026-10-01",
    )!.active,
  );
});

test("former teachers can collect final payments and complete attendance with expired enrollment", () => {
  const finished = run(fixture(), "course.status", { status: "finished" });
  assert.ok(teacherCanRecordPayment(finished, "teacher", "finished-test", after));
  assert.ok(!teacherCanRecordPayment(finished, "stranger", "finished-test", after));
  const teacher = { id: "teacher", role: "teacher", active: true };
  const paid = run(
    finished,
    "receipt.record",
    {
      studentId: "student",
      amount: 2500,
      currency: "AED",
      date: "2026-10-01",
      reference: "Final payment",
      status: "settled",
    },
    after,
    teacher,
  );
  assert.equal(paid.events.length, 2);
  assert.equal(visibleTeacherStudentBilling(paid, "teacher", "teacher", after).length, 1);
  const attended = run(
    paid,
    "session.attendance",
    { id: paid.sessions[0].id, studentId: "student", status: "present", historical: true },
    after,
    teacher,
  );
  assert.equal(attended.sessions[0].attendance?.student.status, "present");
  const archived = run(attended, "course.status", { status: "archived" });
  assert.ok(!teacherCanRecordPayment(archived, "teacher", "finished-test", after));
});

test("finished cohorts require reopening for enrollment, timetable, or future lesson changes", () => {
  const finished = run(fixture(), "course.status", { status: "finished" });
  for (const [type, data] of [
    ["plan.pause", { series: finished.plans[0].series, from: "2026-10-01" }],
    ["enrollment.set", { studentId: "new", from: "2026-10-01" }],
    ["session.add", { subjectId: "english", date: "2026-10-02", time: "12:00", minutes: 60 }],
  ] as const)
    assert.throws(() => run(finished, type, data), /Reopen this finished/);
  assert.throws(
    () =>
      run(finished, "session.edit", {
        id: finished.sessions[0].id,
        historical: true,
        date: "2026-10-02",
        time: "12:00",
      }),
    /upcoming or ongoing/,
  );
  assert.throws(
    () =>
      run(finished, "course.status", { status: "finished" }, after, {
        id: "teacher",
        role: "teacher",
        active: true,
      }),
    /administrator/,
  );
});
