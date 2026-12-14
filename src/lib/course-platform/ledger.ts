import { discountFromPrices } from "../billing.ts";
import { addDays, enrolled, inPeriod, instantFor, localTime } from "./time.ts";
import {
  course,
  requireValue,
  type AccountSummary,
  type Earning,
  type Leg,
  type Obligation,
  type Session,
  type State,
  type Tuition,
} from "./types.ts";

export function resolveTerm(
  s: State,
  session: Pick<Session, "courseId" | "subjectId" | "date">,
  student: string,
) {
  const terms = s.terms.filter(
    (t) =>
      !t.retired &&
      t.courseId === session.courseId &&
      inPeriod(session.date, t) &&
      (!t.studentId || t.studentId === student) &&
      (!t.subjectId || t.subjectId === session.subjectId),
  );
  terms.sort(
    (a, b) =>
      (b.studentId ? 2 : 0) +
      (b.subjectId ? 1 : 0) -
      ((a.studentId ? 2 : 0) + (a.subjectId ? 1 : 0)),
  );
  return terms[0];
}

export function tuitionUnitPrice(t: Tuition) {
  return (
    t.discountedAmount ??
    Math.max(0, Math.round((t.amount * (10000 - t.percentOff)) / 10000) - t.fixedOff)
  );
}

export function cohortTuition(
  s: State,
  courseId: string,
  from: string,
  subjectId: string | null = null,
) {
  return s.terms
    .filter(
      (t) =>
        !t.retired &&
        t.courseId === courseId &&
        !t.studentId &&
        inPeriod(from, t) &&
        (!t.subjectId || t.subjectId === subjectId),
    )
    .sort((a, b) => Number(!!b.subjectId) - Number(!!a.subjectId))[0];
}

export function tuitionDiscount(s: State, t: Tuition) {
  const full = t.studentId ? cohortTuition(s, t.courseId, t.from, t.subjectId) : t;
  return discountFromPrices(full?.amount ?? t.amount, tuitionUnitPrice(t));
}

export function cohortPaymentCurrency(s: State, courseId: string, today: string): string {
  const c = s.courses.find((item) => item.id === courseId);
  const effective = c && c.start > today ? c.start : today;
  const current = cohortTuition(s, courseId, effective);
  // Closed cohorts retain their last default currency for late payments.
  const latest =
    current ??
    s.terms
      .filter(
        (t) =>
          !t.retired &&
          t.courseId === courseId &&
          !t.studentId &&
          !t.subjectId &&
          t.from <= effective,
      )
      .sort((a, b) => b.from.localeCompare(a.from))[0];
  return latest?.currency ?? c?.defaultCurrency ?? "AED";
}

export function tuitionAmount(t: Tuition, minutes: number) {
  if (t.discountedAmount !== undefined)
    return t.basis === "hour"
      ? Math.round((t.discountedAmount * minutes) / 60)
      : t.discountedAmount;
  const base = t.basis === "hour" ? Math.round((t.amount * minutes) / 60) : t.amount;
  return Math.max(0, Math.round((base * (10000 - t.percentOff)) / 10000) - t.fixedOff);
}

export function balances(s: State, now: string): AccountSummary[] {
  const keys = new Set<string>();
  const key = (x: Leg | Obligation) =>
    `${x.courseId}|${x.studentId}|${x.currency.trim().toUpperCase()}`;
  const sessionsById = new Map(s.sessions.map((session) => [session.id, session]));
  const obligationsById = new Map(s.obligations.map((obligation) => [obligation.id, obligation]));
  const obligationGroups = new Map<string, Obligation[]>(),
    totals = new Map<string, number>();
  for (const o of s.obligations) {
    const k = key(o);
    keys.add(k);
    if (o.active) {
      const rows = obligationGroups.get(k) ?? [];
      rows.push(o);
      obligationGroups.set(k, rows);
    }
  }
  for (const e of s.events)
    for (const leg of e.legs) {
      const k = key(leg);
      keys.add(k);
      if (e.status === "settled") totals.set(k, (totals.get(k) ?? 0) + leg.amount);
    }
  // Receipts keep their cohort provenance; coverage consumes one wallet per student/currency.
  const walletKey = (x: { studentId: string; currency: string }) =>
    `${x.studentId}|${x.currency.trim().toUpperCase()}`;
  const walletTotals = new Map<string, number>();
  for (const event of s.events)
    if (event.status === "settled")
      for (const leg of event.legs)
        walletTotals.set(walletKey(leg), (walletTotals.get(walletKey(leg)) ?? 0) + leg.amount);
  const pools = new Map<string, { available: number; debt: number; owner: string }>();
  for (const k of [...keys].sort()) {
    const [courseId, studentId, currency] = k.split("|");
    const wallet = walletKey({ courseId, studentId, currency } as Leg);
    if (!pools.has(wallet)) {
      const received = walletTotals.get(wallet) ?? 0;
      pools.set(wallet, {
        available: Math.max(0, received),
        debt: Math.max(0, -received),
        owner: k,
      });
    } else {
      const pool = pools.get(wallet)!;
      if ((totals.get(k) ?? 0) > (totals.get(pool.owner) ?? 0)) pool.owner = k;
    }
  }
  const allocationDates = new Map(
    s.obligations.map((o) => [
      o.id,
      o.sessionIds
        .map((id) => sessionsById.get(id))
        .filter(
          (session) =>
            session?.studentCharge &&
            (session.status !== "cancelled" || session.exception) &&
            session.attendance?.[o.studentId]?.charge !== false,
        )
        .map((session) => session!.startsAt)
        .filter(Boolean)
        .sort()[0] ?? instantFor(`${o.date}T12:00`, course(s, o.courseId).timezone),
    ]),
  );
  const byAllocationDate = (a: Obligation, b: Obligation) =>
    allocationDates.get(a.id)!.localeCompare(allocationDates.get(b.id)!) ||
    a.id.localeCompare(b.id);
  const paidById = new Map<string, number>();
  for (const obligation of s.obligations.filter((o) => o.active).sort(byAllocationDate)) {
    const pool = pools.get(walletKey(obligation))!;
    const paid = Math.min(pool.available, Math.max(0, obligation.amount + obligation.adjustment));
    paidById.set(obligation.id, paid);
    pool.available -= paid;
  }
  const accounts: AccountSummary[] = [...keys].sort().map((k) => {
    const [courseId, studentId, currency] = k.split("|");
    const received = totals.get(k) ?? 0;
    const pool = pools.get(walletKey({ courseId, studentId, currency } as Leg))!;
    // Attribute residual credit/debt to one row for totals; shared fields are the wallet view.
    const available = pool.owner === k ? pool.available : 0;
    let outstanding = pool.owner === k ? pool.debt : 0,
      dueNow = outstanding,
      paidThrough: string | null = null,
      coverageInterrupted = false,
      nextUnpaid: string | null = null;
    const today = localTime(now, course(s, courseId).timezone).slice(0, 10);
    const coverage = (obligationGroups.get(k) ?? []).sort(byAllocationDate).map((o) => {
      const amount = Math.max(0, o.amount + o.adjustment),
        paid = paidById.get(o.id) ?? 0;
      const remaining = amount - paid;
      outstanding += remaining;
      if (remaining && o.due <= today) dueNow += remaining;
      if (remaining && !nextUnpaid) nextUnpaid = o.date;
      if (remaining) coverageInterrupted = true;
      else if (!coverageInterrupted) {
        const lessonDates = o.sessionIds
          .map((id) => sessionsById.get(id))
          .filter(
            (session) =>
              session?.studentCharge &&
              (session.status !== "cancelled" || session.exception) &&
              session.attendance?.[studentId]?.charge !== false,
          )
          .map((session) => session!.date);
        paidThrough = o.billingPeriod?.until
          ? addDays(o.billingPeriod.until, -1)
          : (lessonDates.sort().at(-1) ?? o.date);
      }
      return { id: o.id, amount, paid, remaining };
    });
    const accountFunds = coverage.reduce((sum, item) => {
      const obligation = obligationsById.get(item.id);
      if (!obligation || item.paid <= 0) return sum;
      const chargeable = obligation.sessionIds
        .map((id) => sessionsById.get(id))
        .filter(
          (session): session is Session =>
            Boolean(session) &&
            session!.attendance?.[studentId]?.charge !== false &&
            (session!.status !== "cancelled" || (session!.exception && session!.studentCharge)),
        );
      if (!chargeable.length) {
        const serviceStillOpen = obligation.billingPeriod?.until
          ? today < obligation.billingPeriod.until
          : obligation.date > today;
        return sum + (serviceStillOpen ? item.paid : 0);
      }
      const undelivered = chargeable.filter((session) => session.status === "planned").length;
      return sum + Math.round((item.paid * undelivered) / chargeable.length);
    }, available);
    return {
      courseId,
      studentId,
      currency,
      received,
      allocated: coverage.reduce((sum, item) => sum + item.paid, 0),
      credit: available,
      accountFunds,
      outstanding,
      dueNow,
      paidThrough,
      nextUnpaid,
      status: dueNow > 0 ? "overdue" : "current",
      coverage,
    };
  });
  const funds = new Map<string, number>();
  for (const account of accounts) {
    const wallet = walletKey(account);
    funds.set(wallet, (funds.get(wallet) ?? 0) + account.accountFunds);
  }
  return accounts.map((account) => ({
    ...account,
    sharedCredit: pools.get(walletKey(account))!.available,
    sharedAccountFunds: funds.get(walletKey(account)) ?? 0,
  }));
}

/** Monthly subscriptions cover calendar participation, independently of physical meetings.
 * A partial participating month has one full fee; proration is an explicit adjustment.
 */
function reconcileMonthlySubscriptions(s: State, now: string) {
  const monthly = s.obligations.filter((o) => o.basis === "month" && !o.retired);
  const existing = new Map(
    monthly.map((o) => [
      `${o.studentId}/${o.courseId}/${o.billingPeriod?.from ?? o.date.slice(0, 7) + "-01"}`,
      o,
    ]),
  );
  const seen = new Set<string>();
  for (const c of s.courses.filter(
    (c) =>
      c.status === "active" &&
      s.terms.some((t) => t.courseId === c.id && t.basis === "month" && !t.retired),
  )) {
    const today = localTime(now, c.timezone).slice(0, 10);
    const horizon = c.end ?? addDays(today, 180);
    const learners = [
      ...new Set(s.enrollments.filter((e) => e.courseId === c.id).map((e) => e.studentId)),
    ];
    // Past periods are retained below; introducing new historical subscription debt
    // requires an explicit opening balance, rather than implicit forecast backfill.
    let month = (c.start > today ? c.start : today).slice(0, 7) + "-01";
    for (; month <= horizon; ) {
      const next = new Date(month + "T12:00:00Z");
      next.setUTCMonth(next.getUTCMonth() + 1);
      const until = next.toISOString().slice(0, 10);
      for (const student of learners) {
        let first: string | undefined;
        let term: Tuition | undefined;
        for (
          let day = month > c.start ? month : c.start;
          day < until && day <= horizon;
          day = addDays(day, 1)
        ) {
          if (!enrolled(s, student, c.id, day)) continue;
          const candidate = resolveTerm(s, { courseId: c.id, date: day, subjectId: "" }, student);
          if (candidate?.basis === "month") {
            first = day;
            term = candidate;
            break;
          }
        }
        if (!first || !term) continue;
        const key = `${student}/${c.id}/${month}`;
        let obligation = existing.get(key);
        if (!obligation) {
          const base = `${student}/${c.id}/month/${month}`;
          const id = s.obligations.some((o) => o.id === base) ? `${base}/${term.id}` : base;
          obligation = {
            id,
            courseId: c.id,
            studentId: student,
            sessionIds: [],
            date: first,
            due: addDays(first, -c.dueDays),
            amount: tuitionAmount(term, 0),
            currency: term.currency,
            committed: false,
            termId: term.id,
            override: null,
            active: true,
            invoice: null,
            adjustment: 0,
            basis: "month",
            billingPeriod: { from: month, until },
          };
          s.obligations.push(obligation);
          existing.set(key, obligation);
        }
        obligation.billingPeriod = { from: month, until };
        obligation.active = true;
        obligation.sessionIds = s.sessions
          .filter(
            (l) =>
              l.courseId === c.id &&
              l.date >= month &&
              l.date < until &&
              enrolled(s, student, c.id, l.date),
          )
          .map((l) => l.id);
        if (!obligation.committed) {
          Object.assign(
            obligation,
            obligation.override ?? { amount: tuitionAmount(term, 0), currency: term.currency },
          );
          obligation.termId = term.id;
          obligation.date = first;
        }
        if (!obligation.invoice) obligation.due = addDays(obligation.date, -c.dueDays);
        if (obligation.date <= today) obligation.committed = true;
        seen.add(obligation.id);
      }
      month = until;
    }
  }
  for (const o of monthly) {
    const c = course(s, o.courseId),
      today = localTime(now, c.timezone).slice(0, 10);
    if (o.active && o.date <= today) o.committed = true;
    if (c.status === "archived" || (o.billingPeriod?.until && o.billingPeriod.until <= today))
      continue;
    // Finishing ends forecasts, while preserving current and agreed subscription charges.
    if (c.status === "finished") {
      if (!o.committed && o.date > today) o.active = false;
      continue;
    }
    if (!seen.has(o.id)) o.active = false;
  }
}

export function ensureSessionObligations(
  s: State,
  l: Session,
  obligationById: Map<string, Obligation>,
  represented: Set<string>,
) {
  if (l.status === "cancelled" || course(s, l.courseId).status === "draft") return;
  for (const student of new Set(
    s.enrollments.filter((e) => e.courseId === l.courseId).map((e) => e.studentId),
  )) {
    if (!enrolled(s, student, l.courseId, l.date) || represented.has(`${student}|${l.id}`))
      continue;
    const t = resolveTerm(s, l, student);
    const linked = l.predecessors.length
      ? s.obligations.find(
          (o) =>
            o.studentId === student &&
            !o.retired &&
            l.predecessors.some((id) => o.sessionIds.includes(id)),
        )
      : undefined;
    if (linked) {
      linked.sessionIds.push(l.id);
      represented.add(`${student}|${l.id}`);
      continue;
    }
    if (!t || t.basis === "month") continue;
    let grouping = l.id;
    if (t.basis === "course") grouping = t.id;
    if (t.basis === "package") {
      const eligible = s.sessions
        .filter(
          (x) =>
            x.courseId === l.courseId &&
            x.status !== "cancelled" &&
            enrolled(s, student, x.courseId, x.date) &&
            resolveTerm(s, x, student)?.id === t.id,
        )
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      grouping = `${t.id}/package/${Math.floor(eligible.findIndex((x) => x.id === l.id) / t.units)}`;
    }
    const id = `${student}/${grouping}${obligationById.get(`${student}/${grouping}`)?.retired ? `/${t.id}` : ""}`;
    const existing = obligationById.get(id);
    if (existing) existing.sessionIds.push(l.id);
    else
      s.obligations.push({
        id,
        courseId: l.courseId,
        studentId: student,
        sessionIds: [l.id],
        date: l.date,
        due: addDays(l.date, -course(s, l.courseId).dueDays),
        amount: tuitionAmount(t, l.minutes),
        currency: t.currency,
        committed: l.status === "delivered",
        termId: t.id,
        override: null,
        active: true,
        invoice: null,
        adjustment: 0,
        basis: t.basis,
      });
    if (!existing) obligationById.set(id, s.obligations.at(-1)!);
    represented.add(`${student}|${l.id}`);
  }
}

export function reconcileObligation(
  s: State,
  o: Obligation,
  sessionById: Map<string, Session>,
  now: string,
) {
  if (o.retired) {
    o.active = false;
    return;
  }
  if (o.basis === "month") return;
  const lessons = o.sessionIds.map((id) => sessionById.get(id)).filter((l): l is Session => !!l);
  const eligible = lessons.filter(
    (l) =>
      l.studentCharge &&
      l.attendance?.[o.studentId]?.charge !== false &&
      (l.status !== "cancelled" || l.exception) &&
      enrolled(s, o.studentId, l.courseId, l.date),
  );
  o.active =
    eligible.length > 0 ||
    (o.committed &&
      lessons.some(
        (l) =>
          l.status === "delivered" &&
          l.studentCharge &&
          l.attendance?.[o.studentId]?.charge !== false,
      ));
  if (!o.committed && eligible.length) {
    const l = eligible.sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0],
      t = resolveTerm(s, l, o.studentId);
    if (t) {
      const originalBasis = o.basis ?? s.terms.find((x) => x.id === o.termId)?.basis;
      requireValue(
        !originalBasis || originalBasis === t.basis,
        "Changing the purchase model requires ending the old agreement and explicitly mapping existing obligations",
      );
      Object.assign(
        o,
        o.override ?? {
          amount: tuitionAmount(
            t,
            l.predecessors.length
              ? lessons.filter((x) => !x.predecessors.length).reduce((n, x) => n + x.minutes, 0)
              : l.minutes,
          ),
          currency: t.currency,
        },
      );
      o.termId = t.id;
    } else if (!o.override) o.active = false;
    o.date = l.date;
    o.due = addDays(l.date, -course(s, o.courseId).dueDays);
  }
  if (eligible.length) {
    o.date = eligible.map((l) => l.date).sort()[0];
    if (!o.invoice) o.due = addDays(o.date, -course(s, o.courseId).dueDays);
  }
  if (
    lessons.some((l) => l.status === "delivered" || (l.status !== "cancelled" && l.startsAt <= now))
  )
    o.committed = true;
}

export function reconcileLessonEarnings(
  s: State,
  l: Session,
  sessionById: Map<string, Session>,
  earningsById: Map<string, Earning>,
) {
  for (const teacher of l.teachers) {
    const rate = s.rates.filter(
      (r) => r.courseId === l.courseId && r.teacherId === teacher && inPeriod(l.date, r),
    )[0];
    if (!rate) continue;
    const id = `${l.id}/${teacher}`,
      old = earningsById.get(id);
    if (old?.committed || old?.agreed) {
      if (l.status === "delivered") old.committed = true;
      continue;
    }
    const amount =
      !l.teacherPay || (l.status === "cancelled" && !l.exception)
        ? 0
        : Math.max(
            rate.minimum,
            rate.basis === "hour"
              ? Math.round(
                  (rate.amount * (l.teacherMinutes?.[teacher] ?? l.actualMinutes ?? l.minutes)) /
                    60,
                )
              : rate.basis === "lesson"
                ? rate.amount
                : Math.round(
                    (s.obligations
                      .filter(
                        (o) =>
                          o.sessionIds.includes(l.id) &&
                          (o.active ||
                            (l.attendancePayFactor !== undefined &&
                              !o.retired &&
                              l.studentCharge &&
                              enrolled(s, o.studentId, l.courseId, l.date) &&
                              l.attendance?.[o.studentId]?.status === "excused")) &&
                          o.currency === rate.currency,
                      )
                      .reduce((a, o) => {
                        const deliveries = o.sessionIds
                          .map((sid) => sessionById.get(sid))
                          .filter((x): x is Session => !!x && x.status !== "cancelled");
                        const minutes = deliveries.reduce((n, x) => n + x.minutes, 0);
                        if (rate.amount === 10000 && minutes) {
                          // Allocate rounding remainders across lessons so a full
                          // tuition share pays every minor unit of each purchase.
                          deliveries.sort(
                            (a, b) =>
                              a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id),
                          );
                          const index = deliveries.findIndex((x) => x.id === l.id);
                          if (index < 0) return a;
                          const before = deliveries
                            .slice(0, index)
                            .reduce((n, x) => n + x.minutes, 0);
                          const total = o.amount + o.adjustment;
                          return (
                            a +
                            Math.round((total * (before + l.minutes)) / minutes) -
                            Math.round((total * before) / minutes)
                          );
                        }
                        return (
                          a + (minutes ? ((o.amount + o.adjustment) * l.minutes) / minutes : 0)
                        );
                      }, 0) *
                      rate.amount) /
                      10000,
                  ),
          ) + rate.extra;
    const entry: Earning = {
      id,
      courseId: l.courseId,
      sessionId: l.id,
      teacherId: teacher,
      amount,
      currency: rate.currency,
      committed: l.status === "delivered",
      approved: false,
      paid: 0,
      adjustment: 0,
      attendanceDeduction: 0,
    };
    if (old) Object.assign(old, entry);
    else {
      s.earnings.push(entry);
      earningsById.set(id, entry);
    }
  }
}

export function reconcileEarningDeductions(e: Earning, lesson: Session) {
  const factor = lesson.attendancePayFactor ?? 1;
  const manualAdjustment =
    e.adjustment + (e.attendanceDeduction ?? 0) + (e.cancellationDeduction ?? 0);
  const deduction = Math.round(Math.max(0, e.amount + manualAdjustment) * (1 - factor));
  const cancellation = lesson.teacherPay ? 0 : Math.max(0, e.amount + manualAdjustment - deduction);
  e.adjustment = manualAdjustment - deduction - cancellation;
  e.attendanceDeduction = deduction;
  e.cancellationDeduction = cancellation;
}

export function reconcile(s: State, now: string) {
  reconcileMonthlySubscriptions(s, now);
  const obligationById = new Map(s.obligations.map((o) => [o.id, o]));
  const sessionById = new Map(s.sessions.map((l) => [l.id, l]));
  const represented = new Set(
    s.obligations
      .filter((o) => !o.retired)
      .flatMap((o) => o.sessionIds.map((id) => `${o.studentId}|${id}`)),
  );
  for (const l of s.sessions.filter(
    (l) => l.status !== "cancelled" && course(s, l.courseId).status !== "draft",
  )) {
    ensureSessionObligations(s, l, obligationById, represented);
  }
  for (const o of s.obligations) {
    reconcileObligation(s, o, sessionById, now);
  }
  const funded = new Set(
    balances(s, now).flatMap((a) => a.coverage.filter((x) => x.paid > 0).map((x) => x.id)),
  );
  for (const o of s.obligations) if (funded.has(o.id)) o.committed = true;
  const earningsById = new Map(s.earnings.map((e) => [e.id, e]));
  for (const l of s.sessions) reconcileLessonEarnings(s, l, sessionById, earningsById);
  // Keep recorded payouts and manual adjustments intact when attendance is corrected.
  // The separate deduction makes repeated reconciliation idempotent and reversible.
  for (const e of s.earnings) {
    const lesson = sessionById.get(e.sessionId);
    requireValue(lesson, "The selected record no longer exists");
    reconcileEarningDeductions(e, lesson);
  }
  for (const e of s.earnings) {
    const lesson = sessionById.get(e.sessionId);
    requireValue(lesson, "The selected record no longer exists");
    if (!e.committed && !e.agreed && !lesson.teachers.includes(e.teacherId)) e.amount = 0;
  }
}

export function unpricedCourses(s: State, studentId?: string): string[] {
  const missing = new Set<string>();
  for (const l of s.sessions.filter(
    (l) => l.status !== "cancelled" && course(s, l.courseId).status === "active",
  ))
    for (const student of new Set(
      s.enrollments
        .filter((e) => e.courseId === l.courseId && (!studentId || e.studentId === studentId))
        .map((e) => e.studentId),
    ))
      if (
        enrolled(s, student, l.courseId, l.date) &&
        !resolveTerm(s, l, student) &&
        !s.obligations.some(
          (o) =>
            o.studentId === student && o.sessionIds.includes(l.id) && (o.committed || o.override),
        )
      )
        missing.add(l.courseId);
  return [...missing];
}
