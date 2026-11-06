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
function fixture(recorded = true) {
  const state = execute(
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
  return recorded
    ? execute(
        state,
        state.sessions.map((lesson) =>
          command("session.outcome", { id: lesson.id, status: "delivered", historical: true }),
        ),
        admin,
        after,
        state.revision,
      )
    : state;
}

function cancelledFixture() {
  const state = fixture(false);
  for (const lesson of state.sessions) lesson.status = "cancelled";
  return run(state, "renew");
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

test("finishing rejects drafts without mutating input", () => {
  const draft = fixture();
  draft.courses[0].status = "draft";
  const original = structuredClone(draft);
  assert.throws(() => run(draft, "course.status", { status: "finished" }), /Publish this draft/);
  assert.deepEqual(draft, original);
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
  assert.ok(!renewed.obligations.find((o) => o.date === "2026-10-01")?.active);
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
    /Reopen this finished/,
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

test("finishing deprecates unused cancelled slots and releases prepaid forecasts", () => {
  const state = cancelledFixture();
  const reviewed = preview(state, [command("course.status", { status: "finished" })], admin, after);
  assert.equal(reviewed.deprecatedLessons?.length, 4);
  assert.equal(reviewed.next.sessions.length, 0);
  assert.equal(reviewed.next.obligations.length, 0);
  assert.equal(reviewed.next.earnings.length, 0);
  assert.deepEqual(reviewed.next.events, state.events);
  assert.equal(balances(reviewed.next, after)[0].credit, 15000);
  assert.equal(state.sessions.length, 4, "Review never changes the live input");
  const renewed = run(reviewed.next, "renew", {}, "2027-01-01T00:00:00Z");
  assert.equal(renewed.sessions.length, 0);
});

test("finishing cancels upcoming lessons, releases forecasts and does not regenerate teaching", () => {
  const state = fixture(false);
  const original = structuredClone(state);
  const finish = command("course.status", { status: "finished" });
  const reviewed = preview(state, [finish], admin, before);
  assert.equal(reviewed.deprecatedLessons?.length, state.sessions.length);
  assert.equal(reviewed.next.sessions.length, 0);
  assert.equal(reviewed.next.obligations.length, 0);
  assert.equal(reviewed.next.earnings.length, 0);
  assert.deepEqual(reviewed.next.events, state.events);
  assert.equal(balances(reviewed.next, before)[0].credit, 15000);
  assert.deepEqual(state, original, "Preview leaves the input unchanged");
  const finished = execute(state, [finish], admin, before, state.revision);
  assert.deepEqual(finished, reviewed.next);
  assert.deepEqual(execute(finished, [finish], admin, before, state.revision), finished);
  assert.equal(run(finished, "renew").sessions.length, 0);
});

test("finishing preserves protected upcoming lessons as permanent, unpaid cancellations", () => {
  const state = fixture(false);
  const lesson = state.sessions[0];
  // External homework keeps the slot in active history so its cancellation is inspectable.
  const finished = execute(
    state,
    [command("course.status", { status: "finished" })],
    admin,
    lesson.startsAt,
    state.revision,
    new Set([lesson.id]),
  );
  assert.equal(finished.sessions.length, 1);
  assert.equal(finished.sessions[0].status, "cancelled");
  assert.equal(finished.sessions[0].cancelledWithoutReplacement, true);
  assert.equal(finished.sessions[0].exception, true);
  assert.equal(finished.sessions[0].studentCharge, false);
  assert.equal(finished.sessions[0].teacherPay, false);
  assert.equal(finished.sessions[0].reason, "Finish cohort test");
  assert.equal(run(finished, "renew").sessions.length, 1);
});

test("awaiting confirmation blocks finishing atomically, including ongoing lessons", () => {
  const state = fixture(false);
  const original = structuredClone(state);
  for (const at of ["2026-09-07T12:00:00.001Z", "2026-09-07T12:30:00Z", after]) {
    assert.throws(
      () => preview(state, [command("course.status", { status: "finished" })], admin, at),
      /awaiting confirmation/,
    );
    assert.throws(
      () => run(state, "course.status", { status: "finished" }, at),
      /awaiting confirmation/,
    );
    assert.deepEqual(
      state,
      original,
      "Failed finishing cannot cancel future lessons or change finances",
    );
  }
});

test("a batch can resolve awaiting lessons before finishing and keep delivered history", () => {
  const state = fixture(false);
  const lesson = state.sessions[0];
  const finished = execute(
    state,
    [
      command("session.outcome", { id: lesson.id, status: "delivered", historical: true }),
      command("course.status", { status: "finished" }),
    ],
    admin,
    "2026-09-07T13:00:00Z",
    state.revision,
  );
  assert.equal(finished.sessions.length, 1);
  assert.equal(finished.sessions[0].status, "delivered");
  assert.deepEqual(finished.events, state.events);
});

test("cleanup keeps actual learning, payouts, explicit charges and closed financial periods", () => {
  const guards = [
    (s: State) => {
      s.sessions[0].attendance = { student: { status: "present", charge: true } };
    },
    (s: State) => {
      s.sessions[0].actualMinutes = 30;
    },
    (s: State) => {
      s.earnings[0].paid = 100;
      s.earnings[0].committed = true;
      s.earnings[0].approved = true;
    },
    (s: State) => {
      s.earnings[0].agreed = true;
    },
    (s: State) => {
      s.earnings[0].adjustment = 100;
      s.earnings[0].agreed = true;
    },
    (s: State) => {
      s.obligations[0].invoice = "Final invoice";
    },
    (s: State) => {
      s.obligations[0].override = { amount: 10000, currency: "AED" };
    },
    (s: State) => {
      s.obligations[0].adjustment = 100;
    },
    (s: State) => {
      s.closedThrough = s.sessions[0].date;
    },
  ];
  for (const guard of guards) {
    const state = cancelledFixture();
    guard(state);
    const finished = run(state, "course.status", { status: "finished" });
    assert.ok(finished.sessions.some((l) => l.id === state.sessions[0].id));
    assert.ok(finished.sessions.length < state.sessions.length);
  }
});

test("external recorded homework is preserved and invalidates a prior deprecation preview", () => {
  const state = cancelledFixture();
  const finish = command("course.status", { status: "finished" });
  const initial = preview(state, [finish], admin, after);
  const withHomework = preview(state, [finish], admin, after, new Set([state.sessions[0].id]));
  assert.equal(withHomework.next.sessions.length, 1);
  assert.equal(withHomework.deprecatedLessons?.length, 3);
  assert.notDeepEqual(initial.deprecatedLessons, withHomework.deprecatedLessons);
  assert.ok(withHomework.next.obligations.some((o) => o.sessionIds.includes(state.sessions[0].id)));
});

test("cleanup removes cancelled predecessor links without changing delivered replacement tuition", () => {
  const state = cancelledFixture();
  const original = state.sessions[0],
    replacement = state.sessions[1];
  original.status = "cancelled";
  original.studentCharge = false;
  original.teacherPay = false;
  replacement.status = "delivered";
  replacement.predecessors = [original.id];
  state.obligations[0].sessionIds = [original.id, replacement.id];
  state.obligations = [state.obligations[0]];
  const finished = run(state, "course.status", { status: "finished" });
  assert.deepEqual(
    finished.sessions.map((l) => l.id),
    [replacement.id],
  );
  assert.deepEqual(finished.sessions[0].predecessors, []);
  assert.deepEqual(finished.obligations[0].sessionIds, [replacement.id]);
  assert.equal(finished.obligations[0].amount, state.obligations[0].amount);
});

test("older finished cohorts with protected unconfirmed history do not block unrelated saves", () => {
  const state = fixture(false);
  state.courses[0].status = "finished";
  state.sessions[0].attendance = { student: { status: "present", charge: true } };
  const renewed = run(state, "renew");
  assert.equal(renewed.courses[0].status, "finished");
  assert.deepEqual(renewed.sessions, state.sessions);
  assert.throws(() => run(state, "course.status", { status: "finished" }), /awaiting confirmation/);
});
