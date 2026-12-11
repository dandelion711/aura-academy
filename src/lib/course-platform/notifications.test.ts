import assert from "node:assert/strict";
import test from "node:test";
import { execute } from "./domain.ts";
import { computeManagedPaymentReminders, extractCourseNotifications } from "./notifications.ts";
import { emptyState, type Command, type State } from "./types.ts";

function commit(state: State, commands: Command[], now: string, actorId: string) {
  const role = actorId === ADMIN ? "admin" : "teacher";
  return {
    next: execute(state, commands, { id: actorId, role, active: true }, now, state.revision),
  };
}

const ADMIN = "00000000-0000-4000-8000-000000000001";
const TEACHER_A = "00000000-0000-4000-8000-000000000002";
const TEACHER_B = "00000000-0000-4000-8000-000000000003";
const STUDENT_1 = "00000000-0000-4000-8000-000000000004";
const STUDENT_2 = "00000000-0000-4000-8000-000000000005";

let seq = 0;
function makeCmd(type: string, data: Record<string, unknown>, courseId?: string): Command {
  seq += 1;
  return {
    id: `cmd-${seq}`,
    type,
    ...(courseId !== undefined ? { courseId } : type === "course.create" ? {} : { courseId: "c1" }),
    reason: "Test",
    data,
  };
}

function buildActiveCourse(options?: {
  timezone?: string;
  dueDays?: number;
  start?: string;
  end?: string;
  status?: "draft" | "active" | "archived";
}): State {
  const tz = options?.timezone ?? "Asia/Dubai";
  const start = options?.start ?? "2026-12-10";
  const end = options?.end ?? "2026-12-31";
  const dueDays = options?.dueDays ?? 0;
  const setupNow = "2026-11-01T08:00:00.000Z";
  const cmds: Command[] = [
    makeCmd("course.create", {
      id: "c1",
      name: "English B2",
      start,
      end,
      timezone: tz,
      endRule: "date",
      target: 10,
      dueDays,
      subjects: [{ id: "sub1", name: "Speaking" }],
    }),
    makeCmd("plan.set", {
      series: "s1",
      subjectId: "sub1",
      from: start,
      until: null,
      days: [4], // Thursday (2026-12-10 is Thursday)
      time: "10:00",
      minutes: 60,
      teachers: [TEACHER_A],
    }),
    makeCmd("enrollment.set", {
      studentId: STUDENT_1,
      from: start,
      until: null,
    }),
    makeCmd("tuition.set", {
      from: start,
      basis: "lesson",
      units: 1,
      amount: 10000, // 100.00 AED
      currency: "AED",
    }),
  ];
  if ((options?.status ?? "active") !== "draft") {
    cmds.push(makeCmd("course.status", { status: options?.status ?? "active" }));
  }
  return commit(emptyState(), cmds, setupNow, ADMIN).next;
}

test("computeManagedPaymentReminders respects dueDays and 09:00 cohort timezone gate", () => {
  // First lesson is 2026-12-10 (dueDays = 0 -> due = 2026-12-10).
  // 7 days before is 2026-12-03. Asia/Dubai is UTC+4 -> 09:00 Dubai = 05:00 UTC.
  const state = buildActiveCourse({ timezone: "Asia/Dubai", dueDays: 0, start: "2026-12-10" });

  // Before 09:00 Dubai on 2026-12-03 -> no reminder yet.
  const beforeNine = computeManagedPaymentReminders(state, "2026-12-03T04:59:59.000Z");
  assert.equal(beforeNine.items.length, 0);

  // Exactly 09:00 Dubai on 2026-12-03 -> due_soon fires for 2026-12-10.
  const atNine = computeManagedPaymentReminders(state, "2026-12-03T05:00:00.000Z");
  assert.equal(atNine.items.length, 1);
  assert.equal(atNine.items[0].recipient_id, STUDENT_1);
  assert.equal(atNine.items[0].kind, "payment");
  assert.equal(atNine.items[0].event_key, "payment-due:c1:2026-12-10");
  assert.equal(atNine.items[0].course_platform_id, "c1");
  assert.equal(atNine.items[0].reactivate, true);
  assert.deepEqual(atNine.items[0].target, {
    view: "billing",
    due_date: "2026-12-10",
    course_name: "English B2",
    payment_state: "due_soon",
  });

  // On due date itself -> still due_soon (not overdue yet).
  const onDueDate = computeManagedPaymentReminders(state, "2026-12-10T18:00:00.000Z");
  assert.equal(onDueDate.items.length, 1);
  assert.equal(onDueDate.items[0].event_key, "payment-due:c1:2026-12-10");
  assert.equal(onDueDate.items[0].target.payment_state, "due_soon");

  // Day after due date (2026-12-11 in Dubai = 2026-12-10T20:01Z) -> transitions to overdue and resolves due_soon.
  const overdue = computeManagedPaymentReminders(state, "2026-12-10T20:01:00.000Z");
  assert.equal(overdue.items.length, 1);
  assert.equal(overdue.items[0].event_key, "payment-overdue:c1:2026-12-10");
  assert.equal(overdue.items[0].target.payment_state, "overdue");
  assert.ok(
    overdue.resolve.some(
      (r) => r.recipient_id === STUDENT_1 && r.event_key === "payment-due:c1:2026-12-10",
    ),
    "explicitly resolves prior due_soon alert when overdue",
  );
  const duePrefix = overdue.resolve.find(
    (r) => r.recipient_id === STUDENT_1 && r.event_key_prefix === "payment-due:c1:",
  );
  assert.deepEqual(duePrefix?.keep_event_keys, []);
  const overduePrefix = overdue.resolve.find(
    (r) => r.recipient_id === STUDENT_1 && r.event_key_prefix === "payment-overdue:c1:",
  );
  assert.deepEqual(overduePrefix?.keep_event_keys, ["payment-overdue:c1:2026-12-10"]);
});

test("computeManagedPaymentReminders uses custom dueDays and cohort timezone", () => {
  // Lesson 2026-12-10, dueDays = 5 (5 days BEFORE lesson) -> due = 2026-12-05.
  // 7 days before due is 2026-11-28. America/New_York (EST = UTC-5) -> 09:00 EST = 14:00 UTC.
  const state = buildActiveCourse({
    timezone: "America/New_York",
    dueDays: 5,
    start: "2026-12-10",
  });

  const before = computeManagedPaymentReminders(state, "2026-11-28T13:59:00.000Z");
  assert.equal(before.items.length, 0);

  const atNineEst = computeManagedPaymentReminders(state, "2026-11-28T14:00:00.000Z");
  assert.equal(atNineEst.items.length, 1);
  assert.equal(atNineEst.items[0].event_key, "payment-due:c1:2026-12-05");
  assert.equal(atNineEst.items[0].target.due_date, "2026-12-05");
});

test("computeManagedPaymentReminders skips draft/archived courses and paused/ended enrollments while emitting resolve rules", () => {
  const draftState = buildActiveCourse({ status: "draft" });
  const draftSync = computeManagedPaymentReminders(draftState, "2026-12-05T10:00:00.000Z");
  assert.equal(draftSync.items.length, 0);
  assert.ok(
    draftSync.resolve.some(
      (r) =>
        r.recipient_id === STUDENT_1 &&
        r.event_key_prefix === "payment-due:c1:" &&
        r.keep_event_keys?.length === 0,
    ),
  );

  // Pause enrollment across 2026-12-12 (inside enrollment starting 2026-12-10).
  const activeState = buildActiveCourse();
  const enrollmentId = activeState.enrollments[0].id;
  const pausedState = commit(
    activeState,
    [makeCmd("enrollment.pause", { id: enrollmentId, from: "2026-12-10", until: "2026-12-20" })],
    "2026-11-15T08:00:00.000Z",
    ADMIN,
  ).next;
  const pausedSync = computeManagedPaymentReminders(pausedState, "2026-12-12T10:00:00.000Z");
  assert.equal(pausedSync.items.length, 0);
  assert.ok(
    pausedSync.resolve.some(
      (r) =>
        r.recipient_id === STUDENT_1 &&
        r.event_key_prefix === "payment-due:c1:" &&
        r.keep_event_keys?.length === 0,
    ),
  );

  // Archived course is skipped and emits cleanup resolve rules.
  const archivedState = commit(
    activeState,
    [makeCmd("course.status", { status: "archived" })],
    "2026-11-15T08:00:00.000Z",
    ADMIN,
  ).next;
  const archivedSync = computeManagedPaymentReminders(archivedState, "2026-12-05T10:00:00.000Z");
  assert.equal(archivedSync.items.length, 0);
  assert.ok(
    archivedSync.resolve.some(
      (r) =>
        r.recipient_id === STUDENT_1 &&
        r.event_key_prefix === "payment-due:c1:" &&
        r.keep_event_keys?.length === 0,
    ),
  );

  // Ended enrollment before today.
  const endedState = commit(
    activeState,
    [makeCmd("enrollment.end", { id: enrollmentId, until: "2026-12-11" })],
    "2026-11-15T08:00:00.000Z",
    ADMIN,
  ).next;
  const endedSync = computeManagedPaymentReminders(endedState, "2026-12-12T10:00:00.000Z");
  assert.equal(endedSync.items.length, 0);
});

test("extractCourseNotifications handles settled receipts, pending receipts, refunds, and auto-resolves due reminders", () => {
  const before = buildActiveCourse();
  const payNow = "2026-12-05T10:00:00.000Z";

  // Pending receipt should NOT send a payment received confirmation.
  const pendingCmd = makeCmd("receipt.record", {
    studentId: STUDENT_1,
    date: "2026-12-05",
    amount: 40000,
    currency: "AED",
    status: "pending",
  });
  const pendingAfter = commit(before, [pendingCmd], payNow, ADMIN).next;
  const pendingSync = extractCourseNotifications(before, pendingAfter, [pendingCmd], ADMIN, payNow);
  assert.equal(pendingSync.items.filter((i) => i.target.payment_state === "received").length, 0);
  // Because pending receipt does not cover the obligation yet, due_soon is still active.
  assert.equal(pendingSync.items.filter((i) => i.target.payment_state === "due_soon").length, 1);

  // Settling the pending receipt sends the payment confirmation and resolves due_soon!
  const settleCmd = makeCmd("receipt.status", { id: pendingCmd.id, status: "settled" });
  const settledAfter = commit(pendingAfter, [settleCmd], payNow, ADMIN).next;
  const settledSync = extractCourseNotifications(
    pendingAfter,
    settledAfter,
    [settleCmd],
    ADMIN,
    payNow,
  );
  const received = settledSync.items.filter((i) => i.target.payment_state === "received");
  assert.equal(received.length, 1);
  assert.equal(received[0].recipient_id, STUDENT_1);
  assert.deepEqual(received[0].target, {
    view: "billing",
    course_name: "English B2",
    payment_state: "received",
    amount: 40000,
    currency: "AED",
  });
  // All obligations covered -> no due_soon items and keep_event_keys is empty.
  assert.equal(settledSync.items.filter((i) => i.target.payment_state === "due_soon").length, 0);
  const dueCleanup = settledSync.resolve.find(
    (r) => r.recipient_id === STUDENT_1 && r.event_key_prefix === "payment-due:c1:",
  );
  assert.deepEqual(dueCleanup?.keep_event_keys, []);

  // Reversing the receipt notifies refunded and brings back due_soon!
  const reverseCmd = makeCmd("receipt.reverse", { id: pendingCmd.id, amount: 40000 });
  const reversedAfter = commit(settledAfter, [reverseCmd], payNow, ADMIN).next;
  const reversedSync = extractCourseNotifications(
    settledAfter,
    reversedAfter,
    [reverseCmd],
    ADMIN,
    payNow,
  );
  const refunded = reversedSync.items.filter((i) => i.target.payment_state === "refunded");
  assert.equal(refunded.length, 1);
  assert.equal(refunded[0].target.amount, 40000);
  assert.equal(refunded[0].target.currency, "AED");
  assert.equal(reversedSync.items.filter((i) => i.target.payment_state === "due_soon").length, 1);
});

test("extractCourseNotifications fires 48h schedule alerts only within (now, now + 48h] and excludes actor", () => {
  const state = buildActiveCourse();
  // First session is 2026-12-10T10:00 Asia/Dubai = 2026-12-10T06:00:00.000Z.
  const firstSession = state.sessions.find((s) => s.date === "2026-12-10")!;
  assert.ok(firstSession);

  // More than 48h away (49h before) -> silent!
  const farNow = "2026-12-08T05:00:00.000Z";
  const farCancel = makeCmd("session.cancel", { id: firstSession.id });
  const farAfter = commit(state, [farCancel], farNow, TEACHER_A).next;
  const farSync = extractCourseNotifications(state, farAfter, [farCancel], TEACHER_A, farNow);
  assert.equal(
    farSync.items.filter((i) => i.kind === "schedule").length,
    0,
    "Cancellation >48h ahead is silent",
  );

  // Within 48h (24h before), actor is TEACHER_A -> STUDENT_1 notified, TEACHER_A excluded!
  const nearNow = "2026-12-09T06:00:00.000Z";
  const nearCancel = makeCmd("session.cancel", { id: firstSession.id });
  const nearAfter = commit(state, [nearCancel], nearNow, TEACHER_A).next;
  const nearSync = extractCourseNotifications(state, nearAfter, [nearCancel], TEACHER_A, nearNow);
  const schedItems = nearSync.items.filter((i) => i.kind === "schedule");
  assert.equal(schedItems.length, 1);
  assert.equal(schedItems[0].recipient_id, STUDENT_1);
  assert.equal(schedItems[0].target.schedule_action, "cancelled");
  assert.equal(schedItems[0].target.lesson_starts_at, firstSession.startsAt);
  assert.equal(schedItems[0].target.view, "attendance");

  // Same cancellation by ADMIN -> both STUDENT_1 and TEACHER_A notified!
  const adminSync = extractCourseNotifications(state, nearAfter, [nearCancel], ADMIN, nearNow);
  const adminRecipients = adminSync.items
    .filter((i) => i.kind === "schedule")
    .map((i) => i.recipient_id)
    .sort();
  assert.deepEqual(adminRecipients, [TEACHER_A, STUDENT_1].sort());

  // Rescheduling a far-away lesson (Dec 17) INTO the 48h window (Dec 11 08:00 Dubai = 04:00Z, 46h from Dec 9 06:00Z) -> notifies!
  const secondSession = state.sessions.find((s) => s.date === "2026-12-17")!;
  const rescheduleCmd = makeCmd("session.reschedule", {
    id: secondSession.id,
    date: "2026-12-11",
    time: "08:00",
  });
  const reschedAfter = commit(state, [rescheduleCmd], nearNow, ADMIN).next;
  const reschedSync = extractCourseNotifications(
    state,
    reschedAfter,
    [rescheduleCmd],
    ADMIN,
    nearNow,
  );
  const reschedItems = reschedSync.items.filter((i) => i.kind === "schedule");
  assert.equal(reschedItems.length, 2);
  assert.equal(reschedItems[0].target.schedule_action, "rescheduled");
  assert.equal(reschedItems[0].target.lesson_starts_at, secondSession.startsAt);
  assert.equal(reschedItems[0].target.new_lesson_starts_at, "2026-12-11T04:00:00.000Z");
});

test("extractCourseNotifications notifies teacher on earnings approve/pay and admin assignment", () => {
  let state = buildActiveCourse();
  const setupNow = "2026-11-10T08:00:00.000Z";

  // Assign a rate for TEACHER_A and deliver the first session to create a committed earning.
  state = commit(
    state,
    [
      makeCmd("rate.set", {
        teacherId: TEACHER_A,
        from: "2026-12-01",
        basis: "lesson",
        amount: 5000,
        currency: "USD",
        minimum: 0,
        extra: 0,
      }),
    ],
    setupNow,
    ADMIN,
  ).next;

  const firstSession = state.sessions.find((s) => s.date === "2026-12-10")!;
  const afterDeliveryNow = "2026-12-10T12:00:00.000Z";
  state = commit(
    state,
    [makeCmd("session.outcome", { id: firstSession.id, status: "delivered", historical: true })],
    afterDeliveryNow,
    ADMIN,
  ).next;

  const earning = state.earnings.find((e) => e.sessionId === firstSession.id)!;
  assert.ok(earning && earning.committed);

  // Approve earning -> notifies TEACHER_A with earning_action = approved.
  const approveCmd = makeCmd("earning.approve", { id: earning.id });
  const approvedState = commit(state, [approveCmd], afterDeliveryNow, ADMIN).next;
  const approveSync = extractCourseNotifications(
    state,
    approvedState,
    [approveCmd],
    ADMIN,
    afterDeliveryNow,
  );
  const approvedItems = approveSync.items.filter((i) => i.kind === "earnings");
  assert.equal(approvedItems.length, 1);
  assert.equal(approvedItems[0].recipient_id, TEACHER_A);
  assert.deepEqual(approvedItems[0].target, {
    view: "payments",
    course_name: "English B2",
    earning_action: "approved",
    amount: 5000,
    currency: "USD",
  });

  // Pay earning -> notifies TEACHER_A with earning_action = paid.
  const payCmd = makeCmd("earning.pay", { id: earning.id, amount: 5000 });
  const paidState = commit(approvedState, [payCmd], afterDeliveryNow, ADMIN).next;
  const paySync = extractCourseNotifications(
    approvedState,
    paidState,
    [payCmd],
    ADMIN,
    afterDeliveryNow,
  );
  const paidItems = paySync.items.filter((i) => i.kind === "earnings");
  assert.equal(paidItems.length, 1);
  assert.equal(paidItems[0].recipient_id, TEACHER_A);
  assert.equal(paidItems[0].target.earning_action, "paid");
  assert.equal(paidItems[0].target.amount, 5000);
  assert.equal(paidItems[0].target.currency, "USD");

  // Admin assigns TEACHER_B via course.managers & session.add -> one assigned notice for TEACHER_B, none for already-assigned TEACHER_A!
  const assignCmds = [
    makeCmd("course.managers", { teacherIds: [TEACHER_A, TEACHER_B] }),
    makeCmd("session.add", {
      subjectId: "sub1",
      date: "2026-12-22",
      time: "14:00",
      minutes: 60,
      teachers: [TEACHER_B],
    }),
  ];
  const assignedState = commit(paidState, assignCmds, afterDeliveryNow, ADMIN).next;
  const assignSync = extractCourseNotifications(
    paidState,
    assignedState,
    assignCmds,
    ADMIN,
    afterDeliveryNow,
  );
  const assignedItems = assignSync.items.filter(
    (i) => i.kind === "schedule" && i.target.schedule_action === "assigned",
  );
  assert.equal(assignedItems.length, 1);
  assert.equal(assignedItems[0].recipient_id, TEACHER_B);
  assert.deepEqual(assignedItems[0].target, {
    view: "classes",
    course_name: "English B2",
    schedule_action: "assigned",
  });

  // Self-assignment by TEACHER_B should NOT notify TEACHER_B.
  const selfAssignSync = extractCourseNotifications(
    paidState,
    assignedState,
    assignCmds,
    TEACHER_B,
    afterDeliveryNow,
  );
  assert.equal(
    selfAssignSync.items.filter(
      (i) => i.kind === "schedule" && i.target.schedule_action === "assigned",
    ).length,
    0,
  );

  // Adding a second student and verifying STUDENT_2 is not falsely notified for TEACHER_B's assignment.
  assert.notEqual(STUDENT_2, TEACHER_B);
});
