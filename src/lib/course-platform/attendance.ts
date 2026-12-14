import type { CoursePortalSnapshot } from "./api.ts";
import { applySessionAttendance } from "./domain.ts";
import {
  balances,
  ensureSessionObligations,
  reconcileEarningDeductions,
  reconcileLessonEarnings,
  reconcileObligation,
} from "./ledger.ts";
import {
  computeManagedPaymentRemindersForStudents,
  type CourseNotificationSyncPayload,
} from "./notifications.ts";
import { assertTeacherCommand } from "./teacher-access.ts";
import { visibleTeacherStudentBilling, type TeacherStudentBilling } from "./teacher-billing.ts";
import { enrolled, localTime, normalizeCohortTimezones } from "./time.ts";
import {
  byId,
  canonical,
  course,
  requireValue,
  type AccountSummary,
  type Command,
  type Earning,
  type Obligation,
  type Session,
  type State,
} from "./types.ts";

export type AttendanceDelta = {
  revision: number;
  lesson: Session;
  obligations: Obligation[];
  earnings: Earning[];
  balances: AccountSummary[];
  studentBilling: TeacherStudentBilling[];
  affectedStudentIds: string[];
  replayed?: boolean;
};

export type AttendanceExecutionResult = {
  nextRevision: number;
  lesson: Session;
  changedObligations: Obligation[];
  changedEarnings: Earning[];
  newAudit: State["audit"];
  notifications: CourseNotificationSyncPayload;
  delta: AttendanceDelta;
  replayed: boolean;
};

function reconcileAttendanceLesson(s: State, lesson: Session, now: string): AccountSummary[] {
  const sessionById = new Map(s.sessions.map((item) => [item.id, item]));
  const obligationById = new Map(s.obligations.map((o) => [o.id, o]));
  const represented = new Set(
    s.obligations
      .filter((o) => !o.retired)
      .flatMap((o) => o.sessionIds.map((id) => `${o.studentId}|${id}`)),
  );
  ensureSessionObligations(s, lesson, obligationById, represented);
  for (const o of s.obligations) {
    if (o.courseId !== lesson.courseId || !o.sessionIds.includes(lesson.id)) continue;
    if (o.basis === "month") {
      if (!o.retired && o.active) {
        const today = localTime(now, course(s, o.courseId).timezone).slice(0, 10);
        if (o.date <= today) o.committed = true;
      }
      continue;
    }
    reconcileObligation(s, o, sessionById, now);
  }
  const afterBalances = balances(s, now);
  const funded = new Set(
    afterBalances.flatMap((a) => a.coverage.filter((x) => x.paid > 0).map((x) => x.id)),
  );
  for (const o of s.obligations) {
    if (funded.has(o.id)) {
      o.committed = true;
    }
  }
  const earningsById = new Map(s.earnings.map((e) => [e.id, e]));
  reconcileLessonEarnings(s, lesson, sessionById, earningsById);
  for (const e of s.earnings) {
    if (e.sessionId !== lesson.id) continue;
    reconcileEarningDeductions(e, lesson);
    if (!e.committed && !e.agreed && !lesson.teachers.includes(e.teacherId)) e.amount = 0;
  }
  return afterBalances;
}

function buildRoleFilteredDelta(
  s: State,
  lesson: Session,
  changedObligations: Obligation[],
  changedEarnings: Earning[],
  afterBalances: AccountSummary[],
  actor: { id: string; role: string },
  now: string,
  affectedStudentIds: string[],
  replayed: boolean,
): AttendanceDelta {
  const affectedSet = new Set(affectedStudentIds);
  if (actor.role === "admin") {
    return {
      revision: s.revision,
      lesson,
      obligations: changedObligations,
      earnings: changedEarnings,
      balances: afterBalances.filter((a) => affectedSet.has(a.studentId)),
      studentBilling: [],
      affectedStudentIds,
      ...(replayed ? { replayed: true } : {}),
    };
  }
  return {
    revision: s.revision,
    lesson: { ...lesson, reason: "" },
    obligations: [],
    earnings: changedEarnings.filter((e) => e.teacherId === actor.id),
    balances: [],
    studentBilling: visibleTeacherStudentBilling(s, actor.id, actor.role, now).filter((a) =>
      affectedSet.has(a.studentId),
    ),
    affectedStudentIds,
    ...(replayed ? { replayed: true } : {}),
  };
}

/**
 * Executes a batch of `session.attendance` commands for a single lesson on a scoped
 * database slice, returning minimal diffs and conditional payment-reminder sync payloads
 * with identical financial, payroll, audit, and permission semantics to `execute()`.
 */
export function executeAttendance(
  scopedState: State,
  commands: Command[],
  actor: { id: string; role: string; active: boolean },
  now: string,
): AttendanceExecutionResult {
  requireValue(
    actor.active && ["admin", "teacher"].includes(actor.role),
    "Active administrator or teacher access required",
  );
  requireValue(
    Array.isArray(commands) && commands.length > 0 && commands.length <= 250,
    "Submit 1–250 operations",
  );
  requireValue(
    new Set(commands.map((c) => c.id)).size === commands.length,
    "Duplicate command request identity",
  );
  const firstLessonId = commands[0]?.data?.id;
  const firstCourseId = commands[0]?.courseId;
  requireValue(
    commands.every(
      (c) =>
        c.type === "session.attendance" &&
        typeof c.data?.id === "string" &&
        c.data.id === firstLessonId &&
        typeof c.courseId === "string" &&
        c.courseId === firstCourseId,
    ),
    "Submit attendance updates for one lesson at a time",
  );

  const existing = commands.map((c) => scopedState.audit.find((a) => a.id === c.id));
  if (existing.every(Boolean)) {
    requireValue(
      actor.role === "admin" || existing.every((a) => a!.actor === actor.id),
      "This request belongs to another account",
    );
    requireValue(
      existing.every((a, i) => canonical(a!.command) === canonical(commands[i])),
      "Request ID was already used for a different change",
    );
    const s = normalizeCohortTimezones(structuredClone(scopedState), now);
    const lesson = byId(s.sessions, firstLessonId);
    const affectedStudentIds = [...new Set(commands.map((c) => String(c.data.studentId)))];
    const currentBalances = balances(s, now);
    return {
      nextRevision: s.revision,
      lesson,
      changedObligations: [],
      changedEarnings: [],
      newAudit: [],
      notifications: { items: [], resolve: [] },
      delta: buildRoleFilteredDelta(
        s,
        lesson,
        [],
        [],
        currentBalances,
        actor,
        now,
        affectedStudentIds,
        true,
      ),
      replayed: true,
    };
  }
  requireValue(
    existing.every((a) => !a),
    "A batch cannot mix previously applied and new requests",
  );

  const s = normalizeCohortTimezones(structuredClone(scopedState), now);
  const lesson = byId(s.sessions, firstLessonId);
  const beforeLessonStatus = lesson.status;
  const beforeObligations = new Map(s.obligations.map((o) => [o.id, JSON.stringify(o)]));
  const beforeEarnings = new Map(s.earnings.map((e) => [e.id, JSON.stringify(e)]));
  const participatingStudents = [
    ...new Set(
      s.enrollments
        .filter(
          (e) =>
            e.courseId === lesson.courseId &&
            enrolled(s, e.studentId, lesson.courseId, lesson.date),
        )
        .map((e) => e.studentId),
    ),
  ];

  reconcileAttendanceLesson(s, lesson, now);

  const chargeChangedStudentIds = new Set<string>();
  const newAudit: State["audit"] = [];
  for (const command of commands) {
    if (actor.role === "teacher") assertTeacherCommand(s, command, actor.id, now);
    const studentId = String(command.data.studentId ?? "");
    const prevCharge = lesson.attendance?.[studentId]?.charge !== false;
    applySessionAttendance(s, command, now);
    const nextCharge = lesson.attendance?.[studentId]?.charge !== false;
    if (prevCharge !== nextCharge) chargeChangedStudentIds.add(studentId);
    newAudit.push({
      id: command.id,
      actor: actor.id,
      at: now,
      command: structuredClone(command),
    });
  }

  const targetCourse = course(s, lesson.courseId);
  requireValue(
    !(
      targetCourse.status === "finished" &&
      lesson.status === "planned" &&
      Date.parse(lesson.startsAt) >= Date.parse(now)
    ),
    "Reopen this finished cohort before adding students or scheduling lessons",
  );

  const afterBalances = reconcileAttendanceLesson(s, lesson, now);

  if (scopedState.closedThrough) {
    const next = new Map(s.obligations.map((o) => [o.id, o]));
    for (const old of scopedState.obligations.filter((o) => o.date <= scopedState.closedThrough!)) {
      const current = next.get(old.id);
      requireValue(
        current &&
          current.amount === old.amount &&
          current.currency === old.currency &&
          current.active === old.active &&
          current.date === old.date,
        "This financial period is closed. Post a current adjustment instead",
      );
    }
  }

  s.revision = scopedState.revision + 1;

  const changedObligations = s.obligations.filter(
    (o) => beforeObligations.get(o.id) !== JSON.stringify(o),
  );
  const changedEarnings = s.earnings.filter(
    (e) => e.sessionId === lesson.id && beforeEarnings.get(e.id) !== JSON.stringify(e),
  );

  const notifications =
    chargeChangedStudentIds.size === 0
      ? { items: [], resolve: [] }
      : computeManagedPaymentRemindersForStudents(s, now, chargeChangedStudentIds, afterBalances);

  const markedStudents = new Set(commands.map((c) => String(c.data.studentId)));
  const affectedStudentIds =
    beforeLessonStatus !== lesson.status
      ? [...new Set([...participatingStudents, ...markedStudents])]
      : [...markedStudents];

  const delta = buildRoleFilteredDelta(
    s,
    lesson,
    changedObligations,
    changedEarnings,
    afterBalances,
    actor,
    now,
    affectedStudentIds,
    false,
  );

  return {
    nextRevision: s.revision,
    lesson,
    changedObligations,
    changedEarnings,
    newAudit,
    notifications,
    delta,
    replayed: false,
  };
}

function mergeById<T extends { id: string }>(existing: T[], updates: T[]): T[] {
  if (!updates.length) return existing;
  const byIdMap = new Map(updates.map((item) => [item.id, item]));
  const replaced = existing.map((item) => byIdMap.get(item.id) ?? item);
  const existingIds = new Set(existing.map((item) => item.id));
  const added = updates.filter((item) => !existingIds.has(item.id));
  return added.length ? [...replaced, ...added] : replaced;
}

function accountSortKey(item: { courseId: string; studentId: string; currency: string }) {
  return `${item.courseId}|${item.studentId}|${item.currency}`;
}

export function patchAttendanceSnapshot(
  snapshot: CoursePortalSnapshot,
  delta: AttendanceDelta,
): CoursePortalSnapshot {
  if (snapshot.state.revision > delta.revision) return snapshot;
  const deferred = new Set(snapshot.deferredCourseIds ?? []);
  const affected = new Set(delta.affectedStudentIds);
  const nextBalances = [
    ...snapshot.balances.filter((account) => !affected.has(account.studentId)),
    ...delta.balances.filter((account) => !deferred.has(account.courseId)),
  ].sort((a, b) => accountSortKey(a).localeCompare(accountSortKey(b)));
  const nextStudentBilling = snapshot.studentBilling
    ? [
        ...snapshot.studentBilling.filter((account) => !affected.has(account.studentId)),
        ...delta.studentBilling.filter((account) => !deferred.has(account.courseId)),
      ].sort((a, b) => accountSortKey(a).localeCompare(accountSortKey(b)))
    : undefined;
  return {
    ...snapshot,
    state: {
      ...snapshot.state,
      revision: delta.revision,
      sessions: snapshot.state.sessions.map((item) =>
        item.id === delta.lesson.id ? delta.lesson : item,
      ),
      obligations: mergeById(snapshot.state.obligations, delta.obligations),
      earnings: mergeById(snapshot.state.earnings, delta.earnings),
    },
    balances: nextBalances,
    ...(nextStudentBilling !== undefined ? { studentBilling: nextStudentBilling } : {}),
  };
}
