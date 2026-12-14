import assert from "node:assert/strict";
import test from "node:test";
import { filterCourseState, visibleCourseBalances } from "./access.ts";
import type { CoursePortalSnapshot } from "./api.ts";
import { executeAttendance, patchAttendanceSnapshot } from "./attendance.ts";
import { execute, emptyState } from "./domain.ts";
import { extractCourseNotifications } from "./notifications.ts";
import { visibleTeacherStudentBilling } from "./teacher-billing.ts";
import { enrolled } from "./time.ts";
import type { Command, State } from "./types.ts";

const admin = { id: "00000000-0000-4000-8000-000000000001", role: "admin", active: true };
const teacher = { id: "00000000-0000-4000-8000-000000000002", role: "teacher", active: true };
const otherTeacher = { id: "00000000-0000-4000-8000-000000000003", role: "teacher", active: true };
const s1 = "00000000-0000-4000-8000-000000000011";
const s2 = "00000000-0000-4000-8000-000000000012";
const now = "2026-10-10T10:00:00.000Z";

let seq = 0;
function cmd(type: string, data: Record<string, unknown>, courseId?: string): Command {
  return {
    id: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
    type,
    ...(courseId ? { courseId } : {}),
    reason: "Test operation",
    data,
  };
}

function buildAttendanceSlice(
  full: State,
  lessonId: string,
  studentIds: string[],
  commandIds: string[],
): State {
  const session = full.sessions.find((s) => s.id === lessonId);
  const audit = full.audit.filter((a) => commandIds.includes(a.id));
  if (!session) {
    return {
      ...emptyState(),
      revision: full.revision,
      closedThrough: full.closedThrough,
      audit,
    };
  }
  const actualCourseId = session.courseId;
  const participating = [
    ...new Set(
      full.enrollments
        .filter(
          (e) =>
            e.courseId === actualCourseId &&
            enrolled(full, e.studentId, actualCourseId, session.date),
        )
        .map((e) => e.studentId),
    ),
  ];
  const completing =
    session.status === "planned" &&
    participating.length > 0 &&
    participating.every((sid) => Boolean(session.attendance?.[sid]) || studentIds.includes(sid));
  const walletStudents = new Set(completing ? [...studentIds, ...participating] : studentIds);
  const hasShareRate = full.rates.some((r) => r.courseId === actualCourseId && r.basis === "share");
  const obligations = full.obligations.filter(
    (o) =>
      walletStudents.has(o.studentId) ||
      (hasShareRate && o.courseId === actualCourseId && o.sessionIds.includes(lessonId)),
  );
  const events = full.events.filter((ev) =>
    ev.legs.some((leg) => walletStudents.has(leg.studentId)),
  );
  const relatedCourseIds = new Set<string>([
    actualCourseId,
    ...obligations.map((o) => o.courseId),
    ...events.flatMap((ev) => ev.legs.map((leg) => leg.courseId)),
  ]);
  const hasPackageTerm = full.terms.some(
    (t) => t.courseId === actualCourseId && t.basis === "package" && !t.retired,
  );
  const relatedSessionIds = new Set<string>([
    lessonId,
    ...obligations.flatMap((o) => o.sessionIds),
  ]);
  const needsAllCourseSessions =
    hasPackageTerm &&
    participating.some(
      (pid) =>
        !obligations.some(
          (o) => !o.retired && o.studentId === pid && o.sessionIds.includes(lessonId),
        ),
    );
  return {
    ...emptyState(),
    revision: full.revision,
    closedThrough: full.closedThrough,
    courses: full.courses.filter((c) => relatedCourseIds.has(c.id)),
    plans: full.plans.filter((p) => relatedCourseIds.has(p.courseId)),
    sessions: full.sessions.filter(
      (s) =>
        relatedSessionIds.has(s.id) || (needsAllCourseSessions && s.courseId === actualCourseId),
    ),
    enrollments: full.enrollments.filter(
      (e) => e.courseId === actualCourseId || walletStudents.has(e.studentId),
    ),
    terms: full.terms.filter((t) => t.courseId === actualCourseId),
    obligations,
    events,
    rates: full.rates.filter((r) => r.courseId === actualCourseId),
    earnings: full.earnings.filter((e) => e.sessionId === lessonId),
    audit,
  };
}

function applyBothAndAssertEquivalent(
  fullState: State,
  commands: Command[],
  actor: { id: string; role: string; active: boolean },
  timestamp = now,
): State {
  const expectedState = execute(fullState, commands, actor, timestamp, fullState.revision);
  const expectedNotif = extractCourseNotifications(
    fullState,
    expectedState,
    commands,
    actor.id,
    timestamp,
  );

  const lessonId = String(commands[0].data.id);
  const studentIds = [...new Set(commands.map((c) => String(c.data.studentId)))];
  const slice = buildAttendanceSlice(
    fullState,
    lessonId,
    studentIds,
    commands.map((c) => c.id),
  );
  const fast = executeAttendance(slice, commands, actor, timestamp);

  assert.equal(fast.nextRevision, expectedState.revision);
  const expectedLesson = expectedState.sessions.find((s) => s.id === lessonId)!;
  assert.deepEqual(fast.lesson, expectedLesson);

  // Applying fast's diffs to fullState must yield the exact same session, obligations, earnings, and audit.
  const mergedObligations = new Map(fullState.obligations.map((o) => [o.id, o]));
  for (const o of fast.changedObligations) mergedObligations.set(o.id, o);
  const expectedObligations = new Map(expectedState.obligations.map((o) => [o.id, o]));
  assert.deepEqual(mergedObligations, expectedObligations);

  const mergedEarnings = new Map(fullState.earnings.map((e) => [e.id, e]));
  for (const e of fast.changedEarnings) mergedEarnings.set(e.id, e);
  const expectedEarnings = new Map(expectedState.earnings.map((e) => [e.id, e]));
  assert.deepEqual(mergedEarnings, expectedEarnings);

  if (actor.role === "admin") {
    const affected = new Set(fast.delta.affectedStudentIds);
    assert.deepEqual(
      fast.delta.balances,
      visibleCourseBalances(expectedState, actor.id, "admin", timestamp).filter((b) =>
        affected.has(b.studentId),
      ),
    );
  } else {
    const affected = new Set(fast.delta.affectedStudentIds);
    assert.deepEqual(
      fast.delta.studentBilling,
      visibleTeacherStudentBilling(expectedState, actor.id, "teacher", timestamp).filter((b) =>
        affected.has(b.studentId),
      ),
    );
  }

  // Payment reminders for students whose charge changed match extractCourseNotifications.
  const beforeLesson = fullState.sessions.find((s) => s.id === lessonId)!;
  const chargeChangedStudents = new Set(
    commands
      .filter((c) => {
        const sid = String(c.data.studentId);
        const prev = beforeLesson.attendance?.[sid]?.charge !== false;
        const next = (c.data.charge ?? c.data.status !== "excused") !== false;
        return prev !== next;
      })
      .map((c) => String(c.data.studentId)),
  );
  assert.deepEqual(
    fast.notifications.items,
    expectedNotif.items.filter((i) => chargeChangedStudents.has(i.recipient_id)),
  );
  assert.deepEqual(
    fast.notifications.resolve,
    expectedNotif.resolve.filter(
      (r) => r.recipient_id && chargeChangedStudents.has(r.recipient_id),
    ),
  );

  return expectedState;
}

function baseFixture(): State {
  const setup: Command[] = [
    cmd("course.create", {
      id: "c1",
      name: "Cohort One",
      start: "2026-10-01",
      end: "2026-10-31",
      dueDays: 3,
      subjects: [{ id: "math", name: "Math" }],
    }),
    cmd(
      "plan.set",
      {
        subjectId: "math",
        from: "2026-10-01",
        days: [1, 4],
        time: "12:00",
        minutes: 60,
        teachers: [teacher.id],
      },
      "c1",
    ),
    cmd("enrollment.set", { studentId: s1, from: "2026-10-01" }, "c1"),
    cmd("enrollment.set", { studentId: s2, from: "2026-10-01" }, "c1"),
    cmd("tuition.set", { from: "2026-10-01", amount: 10000, currency: "AED" }, "c1"),
    cmd(
      "rate.set",
      { teacherId: teacher.id, from: "2026-10-01", amount: 10000, basis: "share", currency: "AED" },
      "c1",
    ),
    cmd("course.status", { status: "active" }, "c1"),
    cmd(
      "receipt.record",
      {
        studentId: s1,
        amount: 25000,
        currency: "AED",
        date: "2026-09-20",
        reference: "PAY-1",
        status: "settled",
      },
      "c1",
    ),
    // Second cohort sharing s1's wallet
    cmd("course.create", {
      id: "c2",
      name: "Cohort Two",
      start: "2026-10-01",
      end: "2026-10-31",
      dueDays: 3,
      subjects: [{ id: "eng", name: "English" }],
    }),
    cmd(
      "plan.set",
      {
        subjectId: "eng",
        from: "2026-10-01",
        days: [2],
        time: "14:00",
        minutes: 60,
        teachers: [teacher.id],
      },
      "c2",
    ),
    cmd("enrollment.set", { studentId: s1, from: "2026-10-01" }, "c2"),
    cmd(
      "tuition.set",
      { from: "2026-10-01", amount: 10000, currency: "AED", basis: "package", units: 2 },
      "c2",
    ),
    cmd(
      "rate.set",
      { teacherId: teacher.id, from: "2026-10-01", amount: 5000, basis: "hour", currency: "AED" },
      "c2",
    ),
    cmd("course.status", { status: "active" }, "c2"),
  ];
  const initial = execute(emptyState(), setup, admin, "2026-09-20T00:00:00.000Z", 0);
  // Advance and reconcile past-started commitments up to `now` (as happens during normal operations).
  return execute(initial, [cmd("renew", {}, "c1")], admin, now, initial.revision);
}

test("executeAttendance matches full execute() across present, excused, toggle, and completion", () => {
  let state = baseFixture();
  const c1Future = state.sessions.find((s) => s.courseId === "c1" && s.startsAt > now)!;
  const c1Past = state.sessions.find((s) => s.courseId === "c1" && s.startsAt < now)!;

  // 1. Mark s1 present (no charge change, lesson stays planned)
  state = applyBothAndAssertEquivalent(
    state,
    [cmd("session.attendance", { id: c1Future.id, studentId: s1, status: "present" }, "c1")],
    teacher,
  );

  // 2. Mark s2 excused -> flips lesson planned -> delivered, updates attendancePayFactor + share earnings + payment reminders
  state = applyBothAndAssertEquivalent(
    state,
    [cmd("session.attendance", { id: c1Future.id, studentId: s2, status: "excused" }, "c1")],
    teacher,
  );

  // 3. Toggle s2 excused -> late on delivered lesson (reactivates obligation, restores pay factor)
  state = applyBothAndAssertEquivalent(
    state,
    [
      cmd(
        "session.attendance",
        { id: c1Future.id, studentId: s2, status: "late", historical: true },
        "c1",
      ),
    ],
    admin,
  );

  // 4. Mark past lesson for s1 excused -> frees shared wallet credit to c2 package!
  state = applyBothAndAssertEquivalent(
    state,
    [
      cmd(
        "session.attendance",
        { id: c1Past.id, studentId: s1, status: "excused", historical: true },
        "c1",
      ),
    ],
    teacher,
  );

  // 4b. Marking the remaining past c1 lessons excused frees enough credit to newly commit a later uncommitted obligation!
  const remainingPastC1 = state.sessions.filter(
    (s) => s.courseId === "c1" && s.id !== c1Past.id && s.startsAt < now,
  );
  const laterUncommitted = state.obligations.find(
    (o) => o.courseId === "c1" && o.studentId === s1 && o.date === "2026-10-15",
  )!;
  assert.equal(laterUncommitted.committed, false);
  for (const pastSess of remainingPastC1) {
    state = applyBothAndAssertEquivalent(
      state,
      [
        cmd(
          "session.attendance",
          { id: pastSess.id, studentId: s1, status: "excused", historical: true },
          "c1",
        ),
      ],
      teacher,
    );
  }
  const laterCommitted = state.obligations.find((o) => o.id === laterUncommitted.id)!;
  assert.equal(laterCommitted.committed, true);

  // 5. Mark package cohort lesson in c2
  const c2Future = state.sessions.find((s) => s.courseId === "c2" && s.startsAt > now)!;
  state = applyBothAndAssertEquivalent(
    state,
    [
      cmd(
        "session.attendance",
        { id: c2Future.id, studentId: s1, status: "present", historical: true },
        "c2",
      ),
    ],
    teacher,
  );
});

test("executeAttendance handles payExcusedStudents, finished cohorts, idempotent replay, and guards", () => {
  let state = baseFixture();
  state = execute(
    state,
    [cmd("course.edit", { payExcusedStudents: true }, "c1")],
    admin,
    now,
    state.revision,
  );
  const pastLessons = state.sessions.filter((s) => s.courseId === "c1" && s.startsAt < now);
  const pastLesson = pastLessons[0]!;
  const futureLessons = state.sessions.filter((s) => s.courseId === "c1" && s.startsAt >= now);
  state = execute(
    state,
    [
      ...pastLessons.map((l) =>
        cmd("session.outcome", { id: l.id, status: "delivered", historical: true }, "c1"),
      ),
      ...futureLessons.map((l) => cmd("session.cancel", { id: l.id }, "c1")),
      cmd("course.status", { status: "finished" }, "c1"),
    ],
    admin,
    now,
    state.revision,
  );

  const markBoth = [
    cmd(
      "session.attendance",
      { id: pastLesson.id, studentId: s1, status: "excused", historical: true },
      "c1",
    ),
    cmd(
      "session.attendance",
      { id: pastLesson.id, studentId: s2, status: "present", historical: true },
      "c1",
    ),
  ];
  state = applyBothAndAssertEquivalent(state, markBoth, teacher);
  assert.equal(state.sessions.find((s) => s.id === pastLesson.id)!.attendancePayFactor, 1);

  // Idempotent replay
  const replaySlice = buildAttendanceSlice(
    state,
    pastLesson.id,
    [s1, s2],
    markBoth.map((c) => c.id),
  );
  const replayed = executeAttendance(replaySlice, markBoth, teacher, now);
  assert.equal(replayed.replayed, true);
  assert.equal(replayed.nextRevision, state.revision);
  assert.equal(replayed.delta.replayed, true);

  // Unassigned teacher rejected
  assert.throws(
    () =>
      executeAttendance(
        buildAttendanceSlice(state, pastLesson.id, [s1], ["unauth-cmd"]),
        [
          cmd(
            "session.attendance",
            { id: pastLesson.id, studentId: s1, status: "present", historical: true },
            "c1",
          ),
        ],
        otherTeacher,
        now,
      ),
    /Active administrator access required/,
  );

  // Cancelled lesson rejected (cancel one lesson in active c2 so it remains in sessions)
  const c2Lesson = state.sessions.find((s) => s.courseId === "c2" && s.startsAt > now)!;
  const withCancelled = execute(
    state,
    [cmd("session.cancel", { id: c2Lesson.id }, "c2")],
    admin,
    now,
    state.revision,
  );
  assert.throws(
    () =>
      executeAttendance(
        buildAttendanceSlice(withCancelled, c2Lesson.id, [s1], ["cancel-cmd"]),
        [
          cmd(
            "session.attendance",
            { id: c2Lesson.id, studentId: s1, status: "present", historical: true },
            "c2",
          ),
        ],
        admin,
        now,
      ),
    /Restore the cancelled lesson/,
  );

  // Closed financial period rejected
  const closed = execute(
    state,
    [cmd("period.close", { date: "2026-10-31" })],
    admin,
    now,
    state.revision,
  );
  assert.throws(
    () =>
      executeAttendance(
        buildAttendanceSlice(closed, pastLesson.id, [s1], ["closed-cmd"]),
        [
          cmd(
            "session.attendance",
            { id: pastLesson.id, studentId: s1, status: "present", historical: true },
            "c1",
          ),
        ],
        admin,
        now,
      ),
    /This period is closed/,
  );
});

test("patchAttendanceSnapshot updates snapshot incrementally while preserving deferredCourseIds", () => {
  const full = baseFixture();
  const c1Future = full.sessions.find((s) => s.courseId === "c1" && s.startsAt > now)!;
  const snapshot: CoursePortalSnapshot = {
    state: filterCourseState(full, admin.id, "admin"),
    balances: visibleCourseBalances(full, admin.id, "admin", now).filter(
      (b) => b.courseId !== "c2",
    ),
    deferredCourseIds: ["c2"],
    now,
    identities: {},
  };
  const commands = [
    cmd("session.attendance", { id: c1Future.id, studentId: s1, status: "excused" }, "c1"),
  ];
  const slice = buildAttendanceSlice(
    full,
    c1Future.id,
    [s1],
    commands.map((c) => c.id),
  );
  const outcome = executeAttendance(slice, commands, admin, now);
  const patched = patchAttendanceSnapshot(snapshot, outcome.delta);

  assert.equal(patched.state.revision, outcome.nextRevision);
  assert.equal(
    patched.state.sessions.find((s) => s.id === c1Future.id)?.attendance?.[s1]?.status,
    "excused",
  );
  assert.ok(patched.balances.every((b) => b.courseId !== "c2"));
  assert.ok(patched.balances.some((b) => b.courseId === "c1" && b.studentId === s2));
});
