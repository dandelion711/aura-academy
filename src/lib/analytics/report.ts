import type { State, AccountSummary } from "../course-platform/domain.ts";
import { currencyDigits } from "../course-platform/currencies.ts";
export type Totals = Record<string, number>;
export type FinancialRow = {
  id: string;
  person: string;
  courseId: string;
  date: string;
  currency: string;
  amount: number;
  sessionId?: string;
  settled: number;
  kind: string;
};
export type Rate = { date: string; base: string; quote: string; rate: number };
export type Person = { id: string; name: string };
export type AnalyticsQuery = {
  from: string;
  to: string;
  timezone: string;
  courseId: string;
  tab: "students" | "teachers" | "lessons";
  page: number;
  search: string;
};
export type PersonRow = {
  id: string;
  name: string;
  courses: string[];
  currency: string;
  billed: number;
  received: number;
  funded: number;
  earned: number;
  paid: number;
  unpaid: number;
  payouts: number;
  lessons: number;
};
export function validRange(from: string, to: string) {
  const valid = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  return valid(from) && valid(to) && from <= to;
}
export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Choose a valid month.");
  const [year, m] = month.split("-").map(Number);
  return {
    from: `${month}-01`,
    to: `${month}-${String(new Date(Date.UTC(year, m, 0)).getUTCDate()).padStart(2, "0")}`,
  };
}
export function validateQuery(value: unknown): AnalyticsQuery {
  if (!value || typeof value !== "object") throw new Error("Choose a reporting period.");
  const q = value as Record<string, unknown>;
  if (
    typeof q.from !== "string" ||
    typeof q.to !== "string" ||
    !validRange(q.from, q.to) ||
    Date.parse(q.to) - Date.parse(q.from) > 365 * 86400000
  )
    throw new Error("Choose a valid period of up to one year.");
  const timezone = typeof q.timezone === "string" ? q.timezone : "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
  } catch {
    throw new Error("Choose a valid reporting timezone.");
  }
  if (q.courseId !== undefined && (typeof q.courseId !== "string" || q.courseId.length > 200))
    throw new Error("Choose a valid cohort.");
  if (!["students", "teachers", "lessons"].includes(String(q.tab)))
    throw new Error("Choose a valid report.");
  if (!Number.isInteger(q.page) || Number(q.page) < 1 || Number(q.page) > 100000)
    throw new Error("Choose a valid page.");
  return {
    from: q.from,
    to: q.to,
    timezone,
    courseId: String(q.courseId ?? ""),
    tab: q.tab as AnalyticsQuery["tab"],
    page: Number(q.page),
    search: typeof q.search === "string" ? q.search.trim().slice(0, 120) : "",
  };
}
export function sum(
  rows: FinancialRow[],
  value: (r: FinancialRow) => number = (r) => r.amount,
): Totals {
  const out: Totals = {};
  for (const row of rows) out[row.currency] = (out[row.currency] ?? 0) + value(row);
  return out;
}
function dayFormatter(timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (at: string) => {
    if (!Number.isFinite(Date.parse(at))) return "";
    const parts = formatter.formatToParts(new Date(at));
    return ["year", "month", "day"]
      .map((type) => parts.find((p) => p.type === type)?.value)
      .join("-");
  };
}
export function aggregate(
  state: State,
  accounts: AccountSummary[],
  from: string,
  to: string,
  courseId = "",
  timezone = "UTC",
  now = new Date().toISOString(),
) {
  if (!validRange(from, to)) throw new Error("Choose a valid reporting period.");
  const within = (date: string) => date >= from && date <= to;
  const scope = (id: string) => !courseId || id === courseId;
  const day = dayFormatter(timezone);
  const sessions = new Map(state.sessions.map((s) => [s.id, s]));
  const termsById = new Map(state.terms.map((t) => [t.id, t]));
  const earningsById = new Map(state.earnings.map((e) => [e.id, e]));
  const receipts: FinancialRow[] = state.events
    .filter(
      (e) => e.status === "settled" && within(e.date) && !["opening", "transfer"].includes(e.kind),
    )
    .flatMap((e) =>
      e.legs.flatMap((l, i) =>
        scope(l.courseId)
          ? [
              {
                id: `${e.id}/${i}`,
                person: l.studentId,
                courseId: l.courseId,
                date: e.date,
                currency: l.currency,
                amount: l.amount,
                settled: l.amount,
                kind: e.kind,
              },
            ]
          : [],
      ),
    );
  const coverage = new Map(accounts.flatMap((a) => a.coverage.map((c) => [c.id, c.paid] as const)));
  const eligibleCharges = state.obligations.filter(
    (o) => o.active && o.committed && !o.retired && scope(o.courseId),
  );
  const nonLessonBilling = sum(
    eligibleCharges
      .filter(
        (o) =>
          within(o.date) &&
          ["month", "package", "course"].includes(
            o.basis ?? termsById.get(o.termId)?.basis ?? "lesson",
          ),
      )
      .map((o) => ({
        id: o.id,
        person: o.studentId,
        courseId: o.courseId,
        date: o.date,
        currency: o.currency,
        amount: Math.max(0, o.amount + o.adjustment),
        settled: 0,
        kind: "purchase",
      })),
  );
  const projectedCharges: FinancialRow[] = state.obligations.flatMap((o) => {
    if (!o.active || o.retired || !scope(o.courseId)) return [];
    const basis = o.basis ?? termsById.get(o.termId)?.basis ?? "lesson";
    if (!["lesson", "hour"].includes(basis)) return [];
    // Replacement chains share an obligation. Attribute it once to its surviving lesson.
    const candidates = [...new Set(o.sessionIds)]
      .map((id) => sessions.get(id))
      .filter(
        (s) =>
          s &&
          s.status !== "cancelled" &&
          s.studentCharge &&
          s.attendance?.[o.studentId]?.charge !== false,
      );
    const ordered = candidates.sort(
      (a, b) =>
        Number(b!.status === "delivered") - Number(a!.status === "delivered") ||
        a!.startsAt.localeCompare(b!.startsAt),
    );
    const lesson = ordered[0];
    if (!lesson || !within(lesson.date)) return [];
    return [
      {
        id: o.id,
        person: o.studentId,
        courseId: o.courseId,
        sessionId: lesson.id,
        date: lesson.date,
        startsAt: lesson.startsAt,
        timezone: lesson.timezone,
        currency: o.currency,
        amount: Math.max(0, o.amount + o.adjustment),
        settled: coverage.get(o.id) ?? 0,
        kind: "tuition",
      },
    ];
  });
  const committedIds = new Set(eligibleCharges.map((o) => o.id));
  const charges = projectedCharges.filter(
    (r) => committedIds.has(r.id) && sessions.get(r.sessionId!)?.status === "delivered",
  );
  const earnings: FinancialRow[] = state.earnings
    .filter(
      (e) =>
        e.committed &&
        scope(e.courseId) &&
        sessions.get(e.sessionId)?.status === "delivered" &&
        within(sessions.get(e.sessionId)?.date ?? ""),
    )
    .map((e) => ({
      id: e.id,
      sessionId: e.sessionId,
      person: e.teacherId,
      courseId: e.courseId,
      date: sessions.get(e.sessionId)!.date,
      currency: e.currency,
      amount: e.amount + e.adjustment,
      settled: e.paid - (e.recovered ?? 0),
      kind: e.approved ? "approved" : "unapproved",
    }));
  // Paid-to-date belongs to a lesson; audit commands supply the payment recording date.
  const payouts: FinancialRow[] = [];
  let unmatchedPayouts = 0;
  const seen = new Set<string>();
  for (const entry of state.audit) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    if (!["earning.pay", "earning.advance", "earning.recover"].includes(entry.command.type))
      continue;
    const date = day(entry.at);
    if (!within(date) || (courseId && entry.command.courseId !== courseId)) continue;
    const earning = earningsById.get(entry.command.data.id);
    const amount = Number(entry.command.data.amount);
    if (!earning || !Number.isSafeInteger(amount) || amount <= 0) {
      unmatchedPayouts++;
      continue;
    }
    payouts.push({
      id: entry.id,
      person: earning.teacherId,
      courseId: earning.courseId,
      date,
      currency: earning.currency,
      amount: amount * (entry.command.type === "earning.recover" ? -1 : 1),
      settled: 0,
      kind: entry.command.type,
    });
  }
  const lessons = state.sessions.filter((s) => scope(s.courseId) && within(s.date));
  const delivered = lessons.filter((s) => s.status === "delivered");
  const enrollments = new Map<string, State["enrollments"]>();
  for (const e of state.enrollments) {
    if (!enrollments.has(e.courseId)) enrollments.set(e.courseId, []);
    enrollments.get(e.courseId)!.push(e);
  }
  let marked = 0,
    attended = 0,
    absent = 0,
    excused = 0,
    opportunities = 0;
  const attending = new Set<string>(),
    teaching = new Map<string, number>();
  const inPeriod = (date: string, period: { from: string; until: string | null }) =>
    date >= period.from && (!period.until || date < period.until);
  for (const session of delivered) {
    const eligible = new Set(
      (enrollments.get(session.courseId) ?? [])
        .filter(
          (e) => inPeriod(session.date, e) && !e.pauses.some((p) => inPeriod(session.date, p)),
        )
        .map((e) => e.studentId),
    );
    opportunities += eligible.size;
    for (const student of eligible) {
      const mark = session.attendance?.[student];
      if (!mark) continue;
      marked++;
      if (mark.status === "present" || mark.status === "late") {
        attended++;
        attending.add(student);
      }
      if (mark.status === "absent") absent++;
      if (mark.status === "excused") excused++;
    }
    for (const teacher of session.teachers)
      teaching.set(
        teacher,
        (teaching.get(teacher) ?? 0) +
          (session.teacherMinutes?.[teacher] ?? session.actualMinutes ?? session.minutes),
      );
  }
  const overdue: Totals = {},
    prepaid: Totals = {};
  const wallets = new Map<string, { shared?: number; allocated: number; currency: string }>();
  for (const account of accounts.filter((a) => scope(a.courseId))) {
    overdue[account.currency] = (overdue[account.currency] ?? 0) + account.dueNow;
    const key = `${account.studentId}/${account.currency}`;
    const wallet = wallets.get(key) ?? { allocated: 0, currency: account.currency };
    wallet.allocated += account.accountFunds;
    if (account.sharedAccountFunds !== undefined) wallet.shared = account.sharedAccountFunds;
    wallets.set(key, wallet);
  }
  for (const wallet of wallets.values())
    prepaid[wallet.currency] =
      (prepaid[wallet.currency] ?? 0) + (wallet.shared ?? wallet.allocated);
  return {
    receipts,
    charges,
    earnings,
    payouts,
    cash: sum(receipts),
    grossReceipts: sum(receipts.filter((r) => r.kind === "receipt")),
    returned: sum(
      receipts.filter((r) => r.kind !== "receipt"),
      (r) => -r.amount,
    ),
    billed: sum(charges),
    billingProjection: sum(projectedCharges),
    nonLessonBilling,
    cost: sum(earnings),
    paidInPeriod: sum(payouts),
    unpaid: sum(earnings, (r) => Math.max(0, r.amount - r.settled)),
    paidTowardEarnings: sum(earnings, (r) => r.settled),
    unapproved: sum(earnings.filter((r) => r.kind === "unapproved")),
    unfunded: sum(charges, (r) => Math.max(0, r.amount - r.settled)),
    overdue,
    prepaid,
    delivered: delivered.length,
    cancelled: lessons.filter((s) => s.status === "cancelled").length,
    awaiting: lessons.filter(
      (s) =>
        s.status === "planned" && Date.parse(s.startsAt) + s.minutes * 60000 <= Date.parse(now),
    ).length,
    minutes: delivered.reduce((n, s) => n + (s.actualMinutes ?? s.minutes), 0),
    estimatedDurations: delivered.filter((s) => s.actualMinutes === null).length,
    marked,
    attended,
    absent,
    excused,
    opportunities,
    attending: attending.size,
    teaching: [...teaching].map(([id, minutes]) => ({ id, minutes })),
    enrollmentStarts: state.enrollments.filter((e) => scope(e.courseId) && within(e.from)).length,
    changes: state.audit.filter(
      (a) => within(day(a.at)) && (!courseId || a.command.courseId === courseId),
    ).length,
    unmatchedPayouts,
  };
}
export function buildReport(
  state: State,
  accounts: AccountSummary[],
  people: Person[],
  query: AnalyticsQuery,
  now: string,
) {
  const { receipts, charges, earnings, payouts, teaching, ...summary } = aggregate(
    state,
    accounts,
    query.from,
    query.to,
    query.courseId,
    query.timezone,
    now,
  );
  const names = new Map(people.map((p) => [p.id, p.name])),
    courseNames = new Map(state.courses.map((c) => [c.id, c.name]));
  const groups = new Map<string, PersonRow>();
  const group = (r: FinancialRow) => {
    const key = `${r.person}/${r.currency}`;
    if (!groups.has(key))
      groups.set(key, {
        id: r.person,
        name: names.get(r.person) ?? "Former account",
        currency: r.currency,
        courses: [],
        billed: 0,
        received: 0,
        funded: 0,
        earned: 0,
        paid: 0,
        unpaid: 0,
        payouts: 0,
        lessons: 0,
      });
    const row = groups.get(key)!;
    const course = courseNames.get(r.courseId) ?? "Former cohort";
    if (!row.courses.includes(course)) row.courses.push(course);
    return row;
  };
  if (query.tab !== "teachers") {
    for (const item of charges) {
      const row = group(item);
      row.billed += item.amount;
      row.funded += item.settled;
      row.unpaid += Math.max(0, item.amount - item.settled);
    }
    for (const item of receipts) group(item).received += item.amount;
  } else {
    for (const item of earnings) {
      const row = group(item);
      row.earned += item.amount;
      row.paid += item.settled;
      row.unpaid += Math.max(0, item.amount - item.settled);
      row.lessons++;
    }
    for (const item of payouts) group(item).payouts += item.amount;
  }
  const search = query.search.toLocaleLowerCase();
  const rows = [...groups.values()]
    .filter((r) =>
      `${r.name} ${r.courses.join(" ")} ${r.currency}`.toLocaleLowerCase().includes(search),
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.currency.localeCompare(b.currency));
  const pageSize = 25,
    pages = Math.max(1, Math.ceil(rows.length / pageSize)),
    page = Math.min(query.page, pages);
  const daily = new Map<
    string,
    { date: string; cash: Totals; billed: Totals; cost: Totals; payouts: Totals }
  >();
  for (let at = Date.parse(query.from); at <= Date.parse(query.to); at += 86400000) {
    const date = new Date(at).toISOString().slice(0, 10);
    daily.set(date, { date, cash: {}, billed: {}, cost: {}, payouts: {} });
  }
  for (const [key, records] of [
    ["cash", receipts],
    ["billed", charges],
    ["cost", earnings],
    ["payouts", payouts],
  ] as const)
    for (const row of records) {
      const bucket = daily.get(row.date)![key];
      bucket[row.currency] = (bucket[row.currency] ?? 0) + row.amount;
    }
  const lessonSessions = new Map(state.sessions.map((s) => [s.id, s]));
  const lessonCourses = new Map(state.courses.map((c) => [c.id, c]));
  const lessonGroups = new Map<
    string,
    {
      id: string;
      date: string;
      startsAt: string;
      timezone: string;
      cohort: string;
      subject: string;
      currency: string;
      billed: number;
      funded: number;
      earned: number;
    }
  >();
  for (const [kind, records] of [
    ["billed", charges],
    ["earned", earnings],
  ] as const)
    for (const record of records) {
      const lesson = lessonSessions.get(record.sessionId!)!;
      const key = `${lesson.id}/${record.currency}`;
      const row = lessonGroups.get(key) ?? {
        id: key,
        date: lesson.date,
        startsAt: lesson.startsAt,
        timezone: lesson.timezone,
        cohort: courseNames.get(lesson.courseId) ?? "Former cohort",
        subject:
          lessonCourses.get(lesson.courseId)?.subjects.find((s) => s.id === lesson.subjectId)
            ?.name ?? "Lesson",
        currency: record.currency,
        billed: 0,
        funded: 0,
        earned: 0,
      };
      row[kind] += record.amount;
      if (kind === "billed") row.funded += record.settled;
      lessonGroups.set(key, row);
    }
  const lessonRows = [...lessonGroups.values()]
    .filter((r) =>
      `${r.date} ${r.cohort} ${r.subject} ${r.currency}`.toLocaleLowerCase().includes(search),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.cohort.localeCompare(b.cohort) ||
        a.id.localeCompare(b.id),
    );
  const lessonPages = Math.max(1, Math.ceil(lessonRows.length / pageSize)),
    lessonPage = Math.min(query.page, lessonPages);
  return {
    query,
    generatedAt: now,
    revision: state.revision,
    summary,
    currencies: [
      ...new Set(
        [...receipts, ...charges, ...earnings, ...payouts]
          .map((r) => r.currency)
          .concat(
            Object.keys(summary.overdue),
            Object.keys(summary.prepaid),
            Object.keys(summary.billingProjection),
          ),
      ),
    ].sort(),
    daily: [...daily.values()],
    lessonRows: lessonRows.slice((lessonPage - 1) * pageSize, lessonPage * pageSize),
    lessonTotalRows: lessonRows.length,
    lessonPages,
    lessonPage,
    cohorts: state.courses
      .map((c) => ({ id: c.id, name: c.name, status: c.status }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    workload: teaching
      .map((t) => ({ ...t, name: names.get(t.id) ?? "Former account" }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 12),
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    totalRows: rows.length,
    page,
    pages,
    pageSize,
    counts: {
      students: new Set([...receipts, ...charges].map((r) => r.person)).size,
      teachers: new Set([...earnings, ...payouts].map((r) => r.person)).size,
    },
  };
}
export type AnalyticsReport = ReturnType<typeof buildReport>;
/** Rates quote source units per target unit; convert minor units before summing. */
export function converted(totals: Totals, target: string, rates: Rate[]): number | null {
  let total = 0;
  for (const [currency, minor] of Object.entries(totals)) {
    if (!minor) continue;
    const rate =
      currency === target ? 1 : rates.find((r) => r.base === target && r.quote === currency)?.rate;
    if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
    total += minor / 10 ** currencyDigits(currency) / rate;
  }
  return Number.isFinite(total) ? total : null;
}
export function csvCell(value: string | number) {
  let s = String(value);
  if (/^\s*[=+@\-\t\r]/.test(s) && typeof value !== "number") s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}
