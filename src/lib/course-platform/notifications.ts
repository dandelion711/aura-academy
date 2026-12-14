import { currencyDigits, formatCurrencyAmount } from "./currencies.ts";
import { balances } from "./ledger.ts";
import { addDays, enrolled, inPeriod, localTime } from "./time.ts";
import type { AccountSummary, Command, Course, State } from "./types.ts";

export type CourseNotificationKind = "payment" | "schedule" | "earnings";

export type CourseNotificationItem = {
  recipient_id: string;
  kind: CourseNotificationKind;
  event_key: string;
  title: string;
  body: string;
  target: Record<string, unknown>;
  course_platform_id?: string;
  reactivate?: boolean;
};

export type CourseNotificationResolveRule = {
  recipient_id?: string;
  event_key?: string;
  event_key_prefix?: string;
  keep_event_keys?: string[];
};

export type CourseNotificationSyncPayload = {
  items: CourseNotificationItem[];
  resolve: CourseNotificationResolveRule[];
};

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

function formatIsoDateEn(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function formatMinorAmount(minorAmount: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  const digits = currencyDigits(code);
  return formatCurrencyAmount(minorAmount / 10 ** digits, code, "en-US");
}

function hasActiveEnrollmentOnDate(
  state: State,
  courseId: string,
  studentId: string,
  today: string,
): boolean {
  return state.enrollments.some(
    (e) =>
      e.courseId === courseId &&
      e.studentId === studentId &&
      (!e.until || today < e.until) &&
      !e.pauses.some((p) => inPeriod(today, p)),
  );
}

function isWithin48Hours(iso: string | undefined, nowMs: number): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms > nowMs && ms <= nowMs + FORTY_EIGHT_HOURS_MS;
}

function teachersInCourseBefore(state: State, courseId: string): Set<string> {
  const result = new Set<string>();
  const c = state.courses.find((item) => item.id === courseId);
  if (c?.managerIds) {
    for (const id of c.managerIds) result.add(id);
  }
  for (const plan of state.plans) {
    if (plan.courseId !== courseId) continue;
    for (const id of plan.teachers) result.add(id);
  }
  for (const session of state.sessions) {
    if (session.courseId !== courseId || session.status === "cancelled") continue;
    for (const id of session.teachers) result.add(id);
  }
  return result;
}

function activeStudentsForSessionDates(state: State, courseId: string, dates: string[]): string[] {
  const studentIds = new Set<string>();
  for (const enrollment of state.enrollments) {
    if (enrollment.courseId !== courseId) continue;
    if (dates.some((day) => enrolled(state, enrollment.studentId, courseId, day))) {
      studentIds.add(enrollment.studentId);
    }
  }
  return [...studentIds];
}

/**
 * Computes managed-cohort payment reminders for the specified students (or all students)
 * using obligation due dates (`dueDays`) and emits prefix resolve rules so paid, paused,
 * ended, or archived accounts auto-resolve.
 */
export function computeManagedPaymentRemindersForStudents(
  state: State,
  now: string,
  studentIds?: ReadonlySet<string>,
  precomputedAccounts?: AccountSummary[],
): CourseNotificationSyncPayload {
  if (studentIds && studentIds.size === 0) return { items: [], resolve: [] };
  const items: CourseNotificationItem[] = [];
  const resolve: CourseNotificationResolveRule[] = [];

  const coursesById = new Map<string, Course>(state.courses.map((c) => [c.id, c]));
  const obligationsById = new Map(state.obligations.map((o) => [o.id, o]));
  const accounts = precomputedAccounts ?? balances(state, now);

  // Collect every (courseId, studentId) pair so resolved/archived/paused accounts still get cleanup rules.
  const pairMap = new Map<
    string,
    { courseId: string; studentId: string; unpaidDueDates: string[] }
  >();
  const ensurePair = (courseId: string, studentId: string) => {
    const key = `${courseId}|${studentId}`;
    let entry = pairMap.get(key);
    if (!entry) {
      entry = { courseId, studentId, unpaidDueDates: [] };
      pairMap.set(key, entry);
    }
    return entry;
  };

  for (const enrollment of state.enrollments) {
    if (!studentIds || studentIds.has(enrollment.studentId)) {
      ensurePair(enrollment.courseId, enrollment.studentId);
    }
  }
  for (const obligation of state.obligations) {
    if (!studentIds || studentIds.has(obligation.studentId)) {
      ensurePair(obligation.courseId, obligation.studentId);
    }
  }
  for (const account of accounts) {
    if (studentIds && !studentIds.has(account.studentId)) continue;
    const entry = ensurePair(account.courseId, account.studentId);
    for (const cov of account.coverage) {
      if (cov.remaining <= 0) continue;
      const obligation = obligationsById.get(cov.id);
      if (!obligation || !obligation.active) continue;
      entry.unpaidDueDates.push(obligation.due);
    }
  }

  for (const entry of pairMap.values()) {
    const { courseId, studentId, unpaidDueDates } = entry;
    const c = coursesById.get(courseId);
    const activeDueKeys: string[] = [];
    const activeOverdueKeys: string[] = [];

    if (c && c.status !== "draft" && c.status !== "archived") {
      const local = localTime(now, c.timezone);
      const today = local.slice(0, 10);
      const timeOfDay = local.slice(11);

      if (
        hasActiveEnrollmentOnDate(state, courseId, studentId, today) &&
        unpaidDueDates.length > 0
      ) {
        const sortedDue = [...new Set(unpaidDueDates)].sort();
        const earliestOverdue = sortedDue.find((due) => today > due);

        if (earliestOverdue) {
          const eventKey = `payment-overdue:${c.id}:${earliestOverdue}`;
          activeOverdueKeys.push(eventKey);
          items.push({
            recipient_id: studentId,
            kind: "payment",
            event_key: eventKey,
            title: "Payment overdue",
            body: `${c.name}: payment was due on ${formatIsoDateEn(earliestOverdue)}.`,
            target: {
              view: "billing",
              due_date: earliestOverdue,
              course_name: c.name,
              payment_state: "overdue",
            },
            course_platform_id: c.id,
            reactivate: true,
          });
          resolve.push({
            recipient_id: studentId,
            event_key: `payment-due:${c.id}:${earliestOverdue}`,
          });
        } else {
          const earliestDueSoon = sortedDue.find((due) => {
            const preDueStart = addDays(due, -7);
            if (today < preDueStart || today > due) return false;
            if (today === preDueStart && timeOfDay < "09:00") return false;
            return true;
          });
          if (earliestDueSoon) {
            const eventKey = `payment-due:${c.id}:${earliestDueSoon}`;
            activeDueKeys.push(eventKey);
            items.push({
              recipient_id: studentId,
              kind: "payment",
              event_key: eventKey,
              title: "Payment due soon",
              body: `${c.name}: payment is due on ${formatIsoDateEn(earliestDueSoon)}.`,
              target: {
                view: "billing",
                due_date: earliestDueSoon,
                course_name: c.name,
                payment_state: "due_soon",
              },
              course_platform_id: c.id,
              reactivate: true,
            });
          }
        }
      }
    }

    resolve.push({
      recipient_id: studentId,
      event_key_prefix: `payment-due:${courseId}:`,
      keep_event_keys: activeDueKeys,
    });
    resolve.push({
      recipient_id: studentId,
      event_key_prefix: `payment-overdue:${courseId}:`,
      keep_event_keys: activeOverdueKeys,
    });
  }

  return { items, resolve };
}

/**
 * Computes managed-cohort payment reminders using obligation due dates (`dueDays`)
 * and emits prefix resolve rules so paid, paused, ended, or archived accounts auto-resolve.
 */
export function computeManagedPaymentReminders(
  state: State,
  now: string,
): CourseNotificationSyncPayload {
  return computeManagedPaymentRemindersForStudents(state, now);
}

/**
 * Extracts event-driven notifications from committed course-platform commands
 * and merges managed payment reminder updates/resolutions for the resulting state.
 */
export function extractCourseNotifications(
  before: State,
  after: State,
  commands: Command[],
  actorId: string,
  now: string,
): CourseNotificationSyncPayload {
  const items: CourseNotificationItem[] = [];
  const resolve: CourseNotificationResolveRule[] = [];
  const afterCourses = new Map(after.courses.map((c) => [c.id, c]));
  const nowMs = Date.parse(now);

  // Cache before-teachers per course for assignment detection.
  const beforeTeachersCache = new Map<string, Set<string>>();
  const getBeforeTeachers = (courseId: string) => {
    let set = beforeTeachersCache.get(courseId);
    if (!set) {
      set = teachersInCourseBefore(before, courseId);
      beforeTeachersCache.set(courseId, set);
    }
    return set;
  };
  const notifiedTeacherAssignments = new Set<string>();

  // Aggregate earnings per (teacherId, courseId, earning_action, currency) within a commit batch.
  const earningBuckets = new Map<
    string,
    {
      teacherId: string;
      courseId: string;
      courseName: string;
      action: "approved" | "paid";
      currency: string;
      amount: number;
      firstCmdId: string;
      earningIds: string[];
    }
  >();

  for (const cmd of commands) {
    const d = cmd.data ?? {};
    switch (cmd.type) {
      case "receipt.record":
      case "receipt.status": {
        const eventId = cmd.type === "receipt.record" ? (d.id ?? cmd.id) : d.id;
        const afterEv = after.events.find((e) => e.id === eventId);
        if (!afterEv || afterEv.kind !== "receipt" || afterEv.status !== "settled") break;
        if (cmd.type === "receipt.status") {
          const beforeEv = before.events.find((e) => e.id === eventId);
          if (beforeEv?.status === "settled") break;
        }
        const legTotals = new Map<
          string,
          { studentId: string; courseId: string; currency: string; amount: number }
        >();
        for (const leg of afterEv.legs) {
          if (leg.amount <= 0) continue;
          const currency = leg.currency.trim().toUpperCase();
          const key = `${leg.studentId}|${leg.courseId}|${currency}`;
          const existing = legTotals.get(key);
          if (existing) existing.amount += leg.amount;
          else
            legTotals.set(key, {
              studentId: leg.studentId,
              courseId: leg.courseId,
              currency,
              amount: leg.amount,
            });
        }
        for (const { studentId, courseId, currency, amount } of legTotals.values()) {
          if (studentId === actorId || amount <= 0) continue;
          const c = afterCourses.get(courseId);
          const courseName = c?.name ?? "";
          items.push({
            recipient_id: studentId,
            kind: "payment",
            event_key: `payment-receipt:${afterEv.id}:${courseId}:${studentId}`,
            title: "Payment received",
            body: `${courseName ? `${courseName}: ` : ""}payment of ${formatMinorAmount(amount, currency)} received.`,
            target: {
              view: "billing",
              course_name: courseName,
              payment_state: "received",
              amount,
              currency,
            },
            course_platform_id: courseId,
          });
        }
        break;
      }

      case "receipt.refund":
      case "receipt.reverse": {
        const afterEv = after.events.find((e) => e.id === cmd.id);
        if (!afterEv || afterEv.status !== "settled") break;
        const legTotals = new Map<
          string,
          { studentId: string; courseId: string; currency: string; amount: number }
        >();
        for (const leg of afterEv.legs) {
          const absAmount = Math.abs(leg.amount);
          if (absAmount <= 0) continue;
          const currency = leg.currency.trim().toUpperCase();
          const key = `${leg.studentId}|${leg.courseId}|${currency}`;
          const existing = legTotals.get(key);
          if (existing) existing.amount += absAmount;
          else
            legTotals.set(key, {
              studentId: leg.studentId,
              courseId: leg.courseId,
              currency,
              amount: absAmount,
            });
        }
        for (const { studentId, courseId, currency, amount } of legTotals.values()) {
          if (studentId === actorId || amount <= 0) continue;
          const c = afterCourses.get(courseId);
          const courseName = c?.name ?? "";
          items.push({
            recipient_id: studentId,
            kind: "payment",
            event_key: `payment-refund:${afterEv.id}:${courseId}:${studentId}`,
            title: "Payment refunded",
            body: `${courseName ? `${courseName}: ` : ""}refund of ${formatMinorAmount(amount, currency)} processed.`,
            target: {
              view: "billing",
              course_name: courseName,
              payment_state: "refunded",
              amount,
              currency,
            },
            course_platform_id: courseId,
          });
        }
        break;
      }

      case "session.cancel":
      case "session.cancel_replace":
      case "session.outcome": {
        const orig = before.sessions.find((s) => s.id === d.id);
        if (!orig || orig.status === "cancelled") break;
        if (cmd.type === "session.outcome") {
          const updated = after.sessions.find((s) => s.id === d.id);
          if (updated?.status !== "cancelled") break;
        }
        const c = afterCourses.get(orig.courseId);
        if (!c || c.status !== "active") break;
        const replacement =
          cmd.type === "session.outcome"
            ? undefined
            : after.sessions.find((s) => s.id === `${cmd.id}/replacement`);
        if (
          !isWithin48Hours(orig.startsAt, nowMs) &&
          !isWithin48Hours(replacement?.startsAt, nowMs)
        ) {
          break;
        }
        const dates = replacement?.date ? [orig.date, replacement.date] : [orig.date];
        const recipients = new Set<string>([
          ...activeStudentsForSessionDates(after, c.id, dates),
          ...orig.teachers,
          ...(replacement?.teachers ?? []),
        ]);
        recipients.delete(actorId);
        const target: Record<string, unknown> = {
          view: "attendance",
          course_name: c.name,
          lesson_starts_at: orig.startsAt,
          schedule_action: "cancelled",
        };
        if (replacement?.startsAt) {
          target.new_lesson_starts_at = replacement.startsAt;
        }
        for (const recipientId of recipients) {
          items.push({
            recipient_id: recipientId,
            kind: "schedule",
            event_key: `schedule-change:${cmd.id}:${orig.id}`,
            title: "Lesson cancelled",
            body: `${c.name}: a scheduled lesson has been cancelled.`,
            target,
            course_platform_id: c.id,
          });
        }
        break;
      }

      case "session.reschedule":
      case "session.replace": {
        const orig = before.sessions.find((s) => s.id === d.id);
        const updated =
          cmd.type === "session.reschedule"
            ? after.sessions.find((s) => s.id === d.id)
            : after.sessions.find((s) => s.id === `${cmd.id}/replacement`);
        if (!orig || !updated || orig.startsAt === updated.startsAt) break;
        const c = afterCourses.get(orig.courseId);
        if (!c || c.status !== "active") break;
        if (!isWithin48Hours(orig.startsAt, nowMs) && !isWithin48Hours(updated.startsAt, nowMs)) {
          break;
        }
        const recipients = new Set<string>([
          ...activeStudentsForSessionDates(after, c.id, [orig.date, updated.date]),
          ...orig.teachers,
          ...updated.teachers,
        ]);
        recipients.delete(actorId);
        for (const recipientId of recipients) {
          items.push({
            recipient_id: recipientId,
            kind: "schedule",
            event_key: `schedule-change:${cmd.id}:${orig.id}`,
            title: "Lesson rescheduled",
            body: `${c.name}: a scheduled lesson has been rescheduled.`,
            target: {
              view: "attendance",
              course_name: c.name,
              lesson_starts_at: orig.startsAt,
              new_lesson_starts_at: updated.startsAt,
              schedule_action: "rescheduled",
            },
            course_platform_id: c.id,
          });
        }
        break;
      }

      case "earning.approve": {
        const beforeE = before.earnings.find((e) => e.id === d.id);
        const afterE = after.earnings.find((e) => e.id === d.id);
        if (!afterE || !afterE.approved || beforeE?.approved) break;
        if (afterE.teacherId === actorId) break;
        const netAmount = Math.max(0, afterE.amount + afterE.adjustment);
        const currency = afterE.currency.trim().toUpperCase();
        const c = afterCourses.get(afterE.courseId);
        const key = `${afterE.teacherId}|${afterE.courseId}|approved|${currency}`;
        const bucket = earningBuckets.get(key);
        if (bucket) {
          bucket.amount += netAmount;
          bucket.earningIds.push(afterE.id);
        } else {
          earningBuckets.set(key, {
            teacherId: afterE.teacherId,
            courseId: afterE.courseId,
            courseName: c?.name ?? "",
            action: "approved",
            currency,
            amount: netAmount,
            firstCmdId: cmd.id,
            earningIds: [afterE.id],
          });
        }
        break;
      }

      case "earning.pay": {
        const afterE = after.earnings.find((e) => e.id === d.id);
        const paidAmount = Number(d.amount ?? 0);
        if (!afterE || paidAmount <= 0 || afterE.teacherId === actorId) break;
        const currency = afterE.currency.trim().toUpperCase();
        const c = afterCourses.get(afterE.courseId);
        const key = `${afterE.teacherId}|${afterE.courseId}|paid|${currency}`;
        const bucket = earningBuckets.get(key);
        if (bucket) {
          bucket.amount += paidAmount;
          bucket.earningIds.push(afterE.id);
        } else {
          earningBuckets.set(key, {
            teacherId: afterE.teacherId,
            courseId: afterE.courseId,
            courseName: c?.name ?? "",
            action: "paid",
            currency,
            amount: paidAmount,
            firstCmdId: cmd.id,
            earningIds: [afterE.id],
          });
        }
        break;
      }

      case "plan.set":
      case "session.add":
      case "session.edit":
      case "course.managers": {
        const courseId = cmd.courseId ?? d.courseId;
        if (!courseId) break;
        const c = afterCourses.get(courseId);
        if (!c || c.status !== "active") break;
        const incomingTeachers: string[] =
          cmd.type === "course.managers"
            ? Array.isArray(d.teacherIds)
              ? d.teacherIds
              : []
            : Array.isArray(d.teachers)
              ? d.teachers
              : [];
        if (incomingTeachers.length === 0) break;
        const existingTeachers = getBeforeTeachers(courseId);
        for (const teacherId of incomingTeachers) {
          if (!teacherId || teacherId === actorId) continue;
          if (existingTeachers.has(teacherId)) continue;
          const dedupeKey = `${courseId}|${teacherId}`;
          if (notifiedTeacherAssignments.has(dedupeKey)) continue;
          notifiedTeacherAssignments.add(dedupeKey);
          items.push({
            recipient_id: teacherId,
            kind: "schedule",
            event_key: `teacher-assigned:${courseId}:${cmd.id}:${teacherId}`,
            title: "Assigned to cohort",
            body: `You have been assigned to ${c.name}.`,
            target: {
              view: "classes",
              course_name: c.name,
              schedule_action: "assigned",
            },
            course_platform_id: courseId,
          });
        }
        break;
      }
    }
  }

  for (const bucket of earningBuckets.values()) {
    const isApproved = bucket.action === "approved";
    const eventKey = isApproved
      ? bucket.earningIds.length === 1
        ? `earning-approved:${bucket.earningIds[0]}`
        : `earning-approved:${bucket.firstCmdId}:${bucket.teacherId}:${bucket.courseId}`
      : `earning-paid:${bucket.firstCmdId}:${bucket.teacherId}:${bucket.courseId}`;
    items.push({
      recipient_id: bucket.teacherId,
      kind: "earnings",
      event_key: eventKey,
      title: isApproved ? "Earnings approved" : "Earnings paid",
      body: isApproved
        ? `${bucket.courseName ? `${bucket.courseName}: ` : ""}${formatMinorAmount(bucket.amount, bucket.currency)} in earnings approved.`
        : `${bucket.courseName ? `${bucket.courseName}: ` : ""}${formatMinorAmount(bucket.amount, bucket.currency)} payout recorded.`,
      target: {
        view: "payments",
        course_name: bucket.courseName,
        earning_action: bucket.action,
        amount: bucket.amount,
        currency: bucket.currency,
      },
      course_platform_id: bucket.courseId,
    });
  }

  // Merge managed payment reminders for `after` so payments, pauses, cancellations, and archives
  // immediately create or resolve stale due/overdue alerts.
  const reminders = computeManagedPaymentReminders(after, now);
  const seenItems = new Set(items.map((item) => `${item.recipient_id}|${item.event_key}`));
  for (const item of reminders.items) {
    const key = `${item.recipient_id}|${item.event_key}`;
    if (!seenItems.has(key)) {
      seenItems.add(key);
      items.push(item);
    }
  }
  resolve.push(...reminders.resolve);

  return { items, resolve };
}
