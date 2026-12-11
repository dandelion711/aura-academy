import { test } from "node:test";
import assert from "node:assert/strict";
import { tuitionCoverageRecords } from "../tuition-coverage.ts";
import {
  emptyState,
  execute,
  preview,
  balances,
  instantFor,
  instantForRecurring,
  issues,
  addDays,
  normalizeCohortTimezones,
  localTime,
  type State,
  type Command,
} from "./domain.ts";
const now = "2026-09-01T00:00:00.000Z";
const actor = { id: "admin", role: "admin", active: true };
let sequence = 0;
const cmd = (type: string, data: Record<string, unknown> = {}, courseId = "c"): Command => ({
  id: `request-${++sequence}`,
  type,
  courseId,
  reason: "Acceptance test",
  data,
});
const run = (
  s: State,
  type: string,
  data: Record<string, unknown> = {},
  courseId = "c",
  at = now,
) => execute(s, [cmd(type, data, courseId)], actor, at, s.revision);
function fixture() {
  let s = execute(
    emptyState(),
    [
      {
        ...cmd("course.create", {
          id: "c",
          name: "Test cohort",
          start: "2026-09-07",
          end: "2026-09-28",
          timezone: "UTC",
          subjects: [
            { id: "math", name: "Mathematics" },
            { id: "english", name: "English" },
          ],
        }),
        courseId: undefined,
      },
    ],
    actor,
    now,
    0,
  );
  s = run(s, "plan.set", {
    series: "weekly",
    subjectId: "math",
    from: "2026-09-07",
    days: [1],
    time: "12:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  s = run(s, "enrollment.set", { id: "enrollment", studentId: "student", from: "2026-09-07" });
  s = run(s, "tuition.set", { from: "2026-09-07", amount: 10000, currency: "AED" });
  s = run(s, "rate.set", {
    teacherId: "teacher",
    from: "2026-09-07",
    amount: 5000,
    currency: "AED",
  });
  return run(s, "course.status", { status: "active" });
}
const active = (s: State) => s.sessions.filter((l) => l.status !== "cancelled");
const total = (s: State) =>
  s.obligations.filter((o) => o.active).reduce((n, o) => n + o.amount + o.adjustment, 0);
const pay = (s: State, amount = 10000, currency = "AED") =>
  run(s, "receipt.record", {
    id: `receipt-${++sequence}`,
    studentId: "student",
    amount,
    currency,
    date: "2026-09-01",
    reference: `bank-${sequence}`,
  });
const plan = (s: State, data: Record<string, unknown>) =>
  run(s, "plan.set", {
    series: "weekly",
    subjectId: "math",
    from: "2026-09-14",
    days: [1],
    time: "12:00",
    minutes: 60,
    teachers: ["teacher"],
    ...data,
  });
const tuition = (s: State, data: Record<string, unknown>) =>
  run(s, "tuition.set", { from: "2026-09-14", amount: 20000, currency: "AED", ...data });
const move = (s: State, data: Record<string, unknown> = {}) =>
  run(s, "session.edit", { id: s.sessions[0].id, date: "2026-09-09", time: "12:00", ...data });
const cancel = (s: State, data: Record<string, unknown> = {}) =>
  run(s, "session.outcome", {
    id: s.sessions[0].id,
    status: "cancelled",
    studentCharge: false,
    teacherPay: false,
    ...data,
  });
const account = (s: State, currency = "AED") =>
  balances(s, now).find(
    (x) => x.studentId === "student" && x.courseId === "c" && x.currency === currency,
  )!;
const cases: [string, string, (s: State) => void][] = [
  [
    "A01",
    "Delay start",
    (s) => {
      s = run(s, "course.edit", { start: "2026-09-14" });
      assert.equal(active(s).length, 3);
      assert.equal(s.enrollments[0].from, "2026-09-14");
      assert.equal(s.plans[0].from, "2026-09-14");
      assert.equal(s.plans[0].anchor, "2026-09-14");
      assert.equal(s.terms[0].from, "2026-09-14");
      assert.equal(s.rates[0].from, "2026-09-14");
    },
  ],
  [
    "A02",
    "Earlier start reviews and creates past scheduled lessons without inventing delivery",
    (s) => {
      assert.throws(() => run(s, "course.edit", { start: "2026-08-01" }), /historical correction/i);
      s = run(s, "course.edit", { start: "2026-08-01", historical: true });
      const past = s.sessions.filter((l) => l.startsAt < now);
      assert.ok(past.length > 0);
      assert.ok(past.every((l) => l.status === "planned"));
      assert.equal(s.enrollments[0].from, "2026-08-01");
      assert.equal(s.terms[0].from, "2026-08-01");
      assert.equal(s.rates[0].from, "2026-08-01");
    },
  ],
  [
    "A03",
    "Extend end",
    (s) => {
      s = run(s, "course.edit", { end: "2026-10-05" });
      assert.equal(active(s).length, 5);
      assert.equal(total(s), 50000);
    },
  ],
  [
    "A04",
    "Shorten prepaid course releases credit",
    (s) => {
      s = pay(s, 40000);
      s = run(s, "course.edit", { end: "2026-09-14" });
      assert.equal(account(s).credit, 20000);
      assert.equal(s.events.length, 1);
      assert.equal(s.obligations.length, 4);
    },
  ],
  [
    "A05",
    "Target sessions and teaching minutes",
    (s) => {
      s = run(s, "course.edit", { end: null, endRule: "sessions", target: 20 });
      assert.equal(active(s).length, 20);
      s = run(s, "course.edit", { endRule: "minutes", target: 1800 });
      assert.equal(
        active(s).reduce((n, l) => n + l.minutes, 0),
        1800,
      );
    },
  ],
  [
    "A06",
    "Midweek boundary uses actual dates",
    (s) => {
      s = plan(s, { from: "2026-09-16", days: [5] });
      assert.deepEqual(
        active(s)
          .map((l) => l.date)
          .sort(),
        ["2026-09-07", "2026-09-14", "2026-09-18", "2026-09-25"],
      );
    },
  ],
  [
    "A07",
    "Individual lessons cannot override the cohort timezone",
    (s) => {
      const l = s.sessions[0];
      assert.throws(
        () => move(s, { date: l.date, timezone: "Asia/Dubai", preserveInstant: true }),
        /cohort timezone/,
      );
      assert.throws(() => move(s, { date: l.date, timezone: "Asia/Dubai" }), /cohort timezone/);
      assert.throws(() => plan(s, { timezone: "Asia/Dubai" }), /cohort timezone/);
      assert.throws(
        () => run(s, "session.add", { date: l.date, time: "16:00", timezone: "Asia/Dubai" }),
        /cohort timezone/,
      );
      const moved = move(s, { date: l.date, time: "16:00", timezone: "UTC" });
      assert.equal(moved.sessions[0].startsAt, "2026-09-07T16:00:00.000Z");
    },
  ],
  [
    "A08",
    "DST gap and repeat require valid resolution",
    () => {
      assert.throws(() => instantFor("2026-03-08T02:30", "America/New_York"), /does not exist/);
      assert.throws(() => instantFor("2026-11-01T01:30", "America/New_York"), /twice/);
      assert.equal(
        instantFor("2026-11-01T01:30", "America/New_York", -240),
        "2026-11-01T05:30:00.000Z",
      );
    },
  ],
  [
    "A09",
    "Leap dates and midnight",
    () => {
      assert.equal(addDays("2028-02-28", 1), "2028-02-29");
      assert.equal(addDays("2028-12-31", 1), "2029-01-01");
      assert.equal(instantFor("2028-02-29T00:00", "Asia/Dubai"), "2028-02-28T20:00:00.000Z");
    },
  ],
  [
    "A10",
    "Open horizon grows without duplicate identities",
    (s) => {
      s = run(s, "course.edit", { end: null });
      const first = s.sessions.length;
      s = run(s, "renew", {}, "c", "2026-10-01T00:00:00.000Z");
      assert.ok(s.sessions.length > first);
      assert.equal(new Set(s.sessions.map((l) => l.id)).size, s.sessions.length);
    },
  ],
  [
    "B01",
    "Add weekly day",
    (s) => {
      s = plan(s, { days: [1, 3] });
      assert.equal(active(s).length, 6);
    },
  ],
  [
    "B02",
    "Remove teaching day retains cancelled records",
    (s) => {
      s = plan(s, { days: [3] });
      assert.equal(active(s).length, 3);
      assert.ok(s.sessions.some((l) => l.status === "cancelled"));
    },
  ],
  [
    "B03",
    "Holiday ends exactly",
    (s) => {
      s = plan(s, { temporary: true, paused: true, until: "2026-09-21" });
      assert.deepEqual(
        active(s).map((l) => l.date),
        ["2026-09-07", "2026-09-21", "2026-09-28"],
      );
    },
  ],
  [
    "B04",
    "Temporary plan survives permanent change",
    (s) => {
      s = plan(s, { temporary: true, until: "2026-09-21", time: "14:00" });
      s = plan(s, { time: "16:00" });
      assert.ok(
        active(s)
          .find((l) => l.date === "2026-09-14")!
          .startsAt.includes("14:00"),
      );
      assert.ok(
        active(s)
          .find((l) => l.date === "2026-09-21")!
          .startsAt.includes("16:00"),
      );
    },
  ],
  [
    "B05",
    "Indefinite pause and explicit resume",
    (s) => {
      s = plan(s, { paused: true });
      s = plan(s, { from: "2026-09-28", paused: false });
      assert.deepEqual(
        active(s).map((l) => l.date),
        ["2026-09-07", "2026-09-28"],
      );
    },
  ],
  [
    "B06",
    "Alternating anchored weeks",
    (s) => {
      s = plan(s, { from: "2026-09-07", every: 2, anchor: "2026-09-07" });
      assert.deepEqual(
        active(s).map((l) => l.date),
        ["2026-09-07", "2026-09-21"],
      );
      s = plan(s, { from: "2026-09-21", every: 1 });
      assert.equal(active(s).length, 3);
    },
  ],
  [
    "B07",
    "Lesson exception survives plan update",
    (s) => {
      s = move(s);
      s = plan(s, { from: "2026-09-07", time: "16:00" });
      assert.equal(s.sessions[0].date, "2026-09-09");
      assert.ok(s.sessions[0].startsAt.includes("12:00"));
    },
  ],
  [
    "B08",
    "Out-of-bounds exception remains visible for resolution",
    (s) => {
      s = move(s, { date: "2026-10-01" });
      s = run(s, "course.edit", { end: "2026-09-21" });
      assert.ok(issues(s, now).some((x) => x.includes("outside")));
    },
  ],
  [
    "B09",
    "New versus new conflicts detected",
    (s) => {
      s = run(s, "session.add", {
        subjectId: "math",
        date: "2026-09-08",
        time: "10:00",
        minutes: 60,
        teachers: ["teacher"],
      });
      s = run(s, "session.add", {
        subjectId: "english",
        date: "2026-09-08",
        time: "10:30",
        minutes: 60,
        teachers: ["teacher"],
      });
      assert.ok(issues(s, now).some((x) => x.includes("overlapping")));
    },
  ],
  [
    "B10",
    "Extra lesson survives renewal",
    (s) => {
      s = run(s, "session.add", {
        id: "extra",
        subjectId: "math",
        date: "2026-09-08",
        time: "10:00",
        minutes: 60,
        teachers: ["teacher"],
      });
      s = run(s, "renew");
      assert.ok(active(s).some((l) => l.id === "extra"));
      assert.equal(total(s), 50000);
    },
  ],
  [
    "C01",
    "Rename retains financial identity",
    (s) => {
      s = pay(s);
      const old = structuredClone(s.obligations);
      s = run(s, "course.edit", { name: "New name" });
      assert.deepEqual(s.obligations, old);
    },
  ],
  [
    "C02",
    "Archive and reopen retains receipts",
    (s) => {
      s = pay(s);
      s = run(s, "course.status", { status: "archived" });
      s = run(s, "course.status", { status: "active" });
      assert.equal(s.events.length, 1);
      assert.equal(active(s).length, 4);
    },
  ],
  [
    "C03",
    "Clone copies configuration only",
    (s) => {
      s = pay(s);
      s = run(s, "course.clone", { id: "copy", name: "Copy", start: "2026-10-05" });
      assert.equal(s.courses[1].status, "draft");
      assert.equal(s.enrollments.filter((e) => e.courseId === "copy").length, 0);
      assert.ok(s.plans.some((p) => p.courseId === "copy"));
    },
  ],
  [
    "C04",
    "Subject retirement is dated",
    (s) => {
      s = run(s, "course.subject", { id: "math", remove: true, from: "2026-09-21" });
      assert.equal(active(s).length, 2);
      assert.equal(s.courses[0].subjects.length, 2);
    },
  ],
  [
    "C05",
    "Subject move retains prepaid tuition",
    (s) => {
      s = pay(s);
      s = tuition(s, { from: "2026-09-07", subjectId: "english", amount: 30000 });
      s = move(s, { subjectId: "english" });
      assert.equal(s.obligations[0].amount, 10000);
    },
  ],
  [
    "C06",
    "Cohort split has explicit membership mapping",
    (s) => {
      s = run(s, "course.reorganize", {
        from: "2026-09-14",
        targets: [{ id: "split", name: "Split", students: ["student"] }],
      });
      assert.ok(s.enrollments.some((e) => e.courseId === "split" && e.studentId === "student"));
      assert.equal(active(s).filter((l) => l.courseId === "c").length, 1);
    },
  ],
  [
    "C07",
    "Cohort merge deduplicates participation",
    (s) => {
      s = run(s, "course.clone", { id: "other", name: "Other", start: "2026-09-07" });
      s = run(s, "enrollment.set", { studentId: "student", from: "2026-09-07" }, "other");
      s = run(s, "course.merge", {
        from: "2026-09-14",
        sourceIds: ["c", "other"],
        id: "merged",
        name: "Merged",
      });
      assert.equal(s.enrollments.filter((e) => e.courseId === "merged").length, 1);
    },
  ],
  [
    "C08",
    "Split preserves single purchase",
    (s) => {
      s = pay(s);
      s = run(s, "session.split", {
        id: s.sessions[0].id,
        parts: [
          { date: "2026-09-08", time: "12:00", minutes: 30 },
          { date: "2026-09-09", time: "12:00", minutes: 30 },
        ],
      });
      assert.equal(total(s), 40000);
      assert.equal(s.obligations[0].sessionIds.length, 3);
    },
  ],
  [
    "C09",
    "Merge fulfills both purchases",
    (s) => {
      s = run(s, "session.merge", {
        ids: s.sessions.slice(0, 2).map((l) => l.id),
        date: "2026-09-08",
        time: "12:00",
      });
      assert.equal(total(s), 40000);
      assert.equal(active(s).find((l) => l.predecessors.length === 2)!.minutes, 120);
    },
  ],
  [
    "C10",
    "Resource capacity and buffers",
    (s) => {
      s = run(s, "resource.set", { id: "room", name: "Room", capacity: 1, bufferMinutes: 30 });
      s = plan(s, { resourceId: "room" });
      s = run(s, "enrollment.set", { studentId: "second", from: "2026-09-07" });
      assert.ok(issues(s, now).some((x) => x.includes("capacity")));
    },
  ],
  ["D01", "Whole course enrollment", (s) => assert.equal(s.obligations.length, 4)],
  [
    "D02",
    "Late join excludes earlier lessons",
    (s) => {
      s = run(s, "enrollment.set", { id: "enrollment", studentId: "student", from: "2026-09-21" });
      assert.equal(total(s), 20000);
    },
  ],
  [
    "D03",
    "Withdrawal has exclusive endpoint",
    (s) => {
      s = run(s, "enrollment.set", {
        id: "enrollment",
        studentId: "student",
        from: "2026-09-07",
        until: "2026-09-21",
      });
      assert.equal(total(s), 20000);
    },
  ],
  [
    "D04",
    "Repeated pauses retain periods",
    (s) => {
      s = run(s, "enrollment.pause", { id: "enrollment", from: "2026-09-14", until: "2026-09-21" });
      s = run(s, "enrollment.pause", { id: "enrollment", from: "2026-09-28" });
      assert.equal(total(s), 20000);
      assert.equal(s.enrollments[0].pauses.length, 2);
    },
  ],
  [
    "D05",
    "Enrollment correction retains settled records",
    (s) => {
      s = pay(s, 40000);
      s = run(s, "enrollment.set", { id: "enrollment", studentId: "student", from: "2026-09-21" });
      assert.equal(s.obligations.length, 4);
      assert.equal(account(s).credit, 20000);
    },
  ],
  [
    "D06",
    "Transfer participation and credit atomically",
    (s) => {
      s = pay(s, 50000);
      s = run(s, "course.clone", { id: "other", name: "Other", start: "2026-09-07" });
      s = run(s, "enrollment.transfer", {
        studentId: "student",
        from: "2026-09-14",
        toCourseId: "other",
        amount: 40000,
        currency: "AED",
      });
      assert.equal(account(s).credit, 0);
      assert.equal(
        s.events.at(-1)!.legs.reduce((n, l) => n + l.amount, 0),
        0,
      );
    },
  ],
  [
    "D07",
    "Overlapping enrollment rejected",
    (s) =>
      assert.throws(
        () => run(s, "enrollment.set", { studentId: "student", from: "2026-09-14" }),
        /overlapping/,
      ),
  ],
  [
    "D08",
    "Move across enrollment boundary releases charge",
    (s) => {
      s = pay(s);
      s = run(s, "enrollment.set", {
        id: "enrollment",
        studentId: "student",
        from: "2026-09-07",
        until: "2026-09-09",
      });
      s = move(s);
      assert.equal(account(s).credit, 10000);
    },
  ],
  [
    "D09",
    "One excusal does not excuse classmates",
    (s) => {
      s = run(s, "enrollment.set", { studentId: "second", from: "2026-09-07" });
      s = run(s, "session.attendance", {
        id: s.sessions[0].id,
        studentId: "student",
        status: "excused",
      });
      assert.equal(total(s), 70000);
      assert.equal(s.obligations.find((o) => o.studentId === "second")!.active, true);
    },
  ],
  [
    "D10",
    "Inactive caller rejected without financial mutation",
    (s) => {
      const old = structuredClone(s);
      assert.throws(
        () => execute(s, [cmd("renew")], { ...actor, active: false }, now, s.revision),
        /administrator/,
      );
      assert.deepEqual(s, old);
    },
  ],
  [
    "E01",
    "Default future price protects history",
    (s) => {
      s = tuition(s, {});
      assert.equal(total(s), 70000);
      assert.equal(s.obligations[0].amount, 10000);
    },
  ],
  [
    "E02",
    "Individual override removal reveals default",
    (s) => {
      s = tuition(s, { studentId: "student", amount: 5000 });
      const id = s.terms.find((t) => t.studentId)!.id;
      s = run(s, "tuition.remove", { id });
      assert.equal(total(s), 40000);
    },
  ],
  [
    "E03",
    "Next N scope survives move and renewal",
    (s) => {
      s = run(s, "tuition.scope", {
        studentId: "student",
        from: "2026-09-14",
        count: 2,
        amount: 8000,
        currency: "GBP",
      });
      const ids = s.obligations.filter((o) => o.currency === "GBP").map((o) => o.id);
      s = move(s, { id: s.sessions[1].id, date: "2026-09-16" });
      s = run(s, "renew");
      assert.deepEqual(
        s.obligations.filter((o) => o.currency === "GBP").map((o) => o.id),
        ids,
      );
    },
  ],
  [
    "E04",
    "Temporary price reverts",
    (s) => {
      s = tuition(s, { until: "2026-09-21", amount: 5000 });
      assert.deepEqual(
        s.obligations.map((o) => o.amount),
        [10000, 5000, 10000, 10000],
      );
    },
  ],
  [
    "E05",
    "Funded purchase crosses currency boundary unchanged",
    (s) => {
      s = pay(s);
      s = tuition(s, { currency: "GBP" });
      s = move(s, { date: "2026-09-16" });
      assert.equal(s.obligations[0].currency, "AED");
      assert.equal(s.obligations[0].amount, 10000);
    },
  ],
  [
    "E06",
    "Dated price edits recalculate partially funded purchases",
    (s) => {
      s = pay(s, 1);
      s = tuition(s, { from: "2026-09-07" });
      assert.equal(s.obligations[0].amount, 20000);
      assert.equal(account(s).coverage[0].remaining, 19999);
    },
  ],
  [
    "E07",
    "Zero differs from missing terms",
    (s) => {
      s = tuition(s, { from: "2026-09-07", amount: 0 });
      assert.equal(total(s), 0);
      assert.ok(!issues(s, now).some((x) => x.includes("tuition")));
      s = run(s, "tuition.remove", { id: s.terms.find((t) => !t.retired)!.id });
      assert.ok(issues(s, now).some((x) => x.includes("tuition")));
    },
  ],
  [
    "E08",
    "Student-subject specificity",
    (s) => {
      s = tuition(s, { from: "2026-09-07", subjectId: "math", amount: 8000 });
      s = tuition(s, { from: "2026-09-07", studentId: "student", amount: 7000 });
      s = tuition(s, { from: "2026-09-07", studentId: "student", subjectId: "math", amount: 6000 });
      assert.equal(total(s), 24000);
    },
  ],
  [
    "E09",
    "Explicit conversion supports each purchase basis",
    (s) => {
      assert.throws(() => tuition(s, { from: "2026-09-07", basis: "course" }), /purchase model/);
      for (const [basis, expected] of [
        ["hour", 40000],
        ["course", 10000],
        ["package", 20000],
        ["month", 10000],
      ] as const) {
        const next = run(s, "tuition.convert", {
          from: "2026-09-07",
          ids: s.obligations.map((o) => o.id),
          basis,
          units: 2,
          amount: 10000,
          currency: "AED",
        });
        assert.equal(total(next), expected);
        assert.equal(next.obligations.filter((o) => o.retired).length, 4);
      }
    },
  ],
  [
    "E10",
    "Exact student prices preserve minor units",
    (s) => {
      s = tuition(s, {
        from: "2026-09-07",
        studentId: "student",
        amount: 10000,
        discountedAmount: 8651,
      });
      assert.equal(s.obligations[0].amount, 8651);
    },
  ],
  [
    "F01",
    "Partial receipts sum exactly",
    (s) => {
      s = pay(pay(s, 3333), 6667);
      assert.equal(account(s).coverage[0].remaining, 0);
      assert.equal(account(s).allocated, 10000);
      assert.equal(account(s).paidThrough, "2026-09-07");
      assert.equal(account(s).accountFunds, 10000);
      s = run(
        s,
        "session.outcome",
        { id: s.sessions[0].id, status: "delivered", historical: true },
        "c",
        "2026-09-07T23:00:00.000Z",
      );
      assert.equal(account(s).accountFunds, 0);
    },
  ],
  [
    "F02",
    "Overpayment remains credit",
    (s) => {
      s = pay(s, 50000);
      assert.equal(account(s).credit, 10000);
      assert.equal(account(s).paidThrough, "2026-09-28");
      assert.equal(account(s).accountFunds, 50000);
    },
  ],
  [
    "F03",
    "Old currency remains payable",
    (s) => {
      s = tuition(s, { currency: "GBP" });
      s = pay(s, 10000);
      assert.equal(account(s).outstanding, 0);
      assert.equal(account(s, "GBP").outstanding, 60000);
    },
  ],
  [
    "F04",
    "Refund conserves balance and links source",
    (s) => {
      s = pay(s, 50000);
      s = run(s, "receipt.refund", { id: s.events[0].id, amount: 10000 });
      assert.equal(account(s).credit, 0);
      assert.equal(s.events[1].source, s.events[0].id);
    },
  ],
  [
    "F05",
    "Reverse and replace receipt retains original",
    (s) => {
      s = pay(s);
      const original = structuredClone(s.events[0]);
      s = run(s, "receipt.reverse", { id: original.id });
      s = pay(s, 12000);
      assert.deepEqual(s.events[0], original);
      assert.equal(account(s).received, 12000);
    },
  ],
  [
    "F06",
    "Pending and failed payments never fund tuition",
    (s) => {
      s = run(s, "receipt.record", {
        id: "pending",
        studentId: "student",
        amount: 10000,
        currency: "AED",
        date: "2026-09-01",
        status: "pending",
      });
      assert.equal(account(s).allocated, 0);
      s = run(s, "receipt.status", { id: "pending", status: "failed" });
      assert.equal(account(s).allocated, 0);
      s = run(s, "receipt.status", { id: "pending", status: "settled" });
      assert.equal(account(s).allocated, 10000);
    },
  ],
  [
    "F07",
    "Chargeback restores debt without erasing delivery",
    (s) => {
      s = pay(s);
      s = run(s, "session.outcome", { id: s.sessions[0].id, status: "delivered" });
      s = run(s, "receipt.chargeback", { id: s.events[0].id, amount: 10000 });
      assert.equal(s.sessions[0].status, "delivered");
      assert.equal(account(s).outstanding, 40000);
    },
  ],
  [
    "F08",
    "Receipt retries and request misuse",
    (s) => {
      const c = cmd("receipt.record", {
        studentId: "student",
        amount: 10000,
        currency: "AED",
        date: "2026-09-01",
      });
      s = execute(s, [c], actor, now, s.revision);
      const again = execute(s, [c], actor, now, 0);
      assert.equal(again.events.length, 1);
      assert.throws(
        () => execute(s, [{ ...c, data: { ...c.data, amount: 20000 } }], actor, now, s.revision),
        /different change/,
      );
    },
  ],
  [
    "F09",
    "One receipt across cohorts",
    (s) => {
      s = run(s, "course.clone", { id: "other", name: "Other", start: "2026-09-07" });
      s = run(s, "enrollment.set", { studentId: "student", from: "2026-09-07" }, "other");
      s = run(s, "receipt.record", {
        amount: 15000,
        currency: "AED",
        date: "2026-09-01",
        legs: [
          { studentId: "student", courseId: "c", amount: 10000, currency: "AED" },
          { studentId: "student", courseId: "other", amount: 5000, currency: "AED" },
        ],
      });
      assert.equal(s.events.length, 1);
      assert.equal(
        s.events[0].legs.reduce((n, l) => n + l.amount, 0),
        15000,
      );
    },
  ],
  [
    "F10",
    "Shared payer allocations cannot over-reverse",
    (s) => {
      s = run(s, "enrollment.set", { studentId: "second", from: "2026-09-07" });
      s = run(s, "receipt.record", {
        id: "shared",
        amount: 20000,
        currency: "AED",
        date: "2026-09-01",
        payer: "Parent",
        legs: [
          { studentId: "student", courseId: "c", amount: 10000, currency: "AED" },
          { studentId: "second", courseId: "c", amount: 10000, currency: "AED" },
        ],
      });
      const legs = [{ studentId: "student", courseId: "c", amount: 6000, currency: "AED" }];
      s = run(s, "receipt.reverse", { id: "shared", amount: 6000, legs });
      assert.throws(
        () => run(s, "receipt.reverse", { id: "shared", amount: 6000, legs }),
        /allocation/,
      );
    },
  ],
  [
    "G01",
    "Free cancellation retains lesson history",
    (s) => {
      s = cancel(s);
      assert.equal(s.sessions.length, 4);
      assert.equal(total(s), 30000);
    },
  ],
  [
    "G02",
    "Prepaid makeup carries original purchase",
    (s) => {
      s = pay(s);
      s = run(s, "session.replace", { id: s.sessions[0].id, date: "2026-10-01", time: "12:00" });
      assert.equal(s.obligations[0].sessionIds.length, 2);
      assert.equal(total(s), 40000);
    },
  ],
  [
    "G03",
    "Student cancellation can keep teacher payable",
    (s) => {
      s = cancel(s, { teacherPay: true });
      assert.equal(s.earnings[0].amount, 5000);
      assert.equal(total(s), 30000);
    },
  ],
  [
    "G04",
    "Teacher cancellation can waive both charges",
    (s) => {
      s = cancel(s);
      assert.equal(s.earnings[0].amount, 0);
      assert.equal(total(s), 30000);
    },
  ],
  [
    "G05",
    "Restoration after refund creates debt",
    (s) => {
      s = pay(s, 40000);
      s = cancel(s);
      s = run(s, "receipt.refund", { id: s.events[0].id, amount: 10000 });
      s = run(s, "session.outcome", { id: s.sessions[0].id, status: "planned" });
      assert.equal(account(s).outstanding, 10000);
    },
  ],
  [
    "G06",
    "Makeup does not extend ordinary series",
    (s) => {
      s = run(s, "session.replace", { id: s.sessions[0].id, date: "2026-10-01", time: "12:00" });
      assert.equal(s.courses[0].end, "2026-09-28");
      assert.equal(active(s).length, 4);
    },
  ],
  [
    "G07",
    "Replacement chain cannot double fulfill",
    (s) => {
      const original = s.sessions[0].id;
      s = run(s, "session.replace", { id: original, date: "2026-09-08", time: "12:00" });
      s = run(s, "session.replace", {
        id: s.sessions.at(-1)!.id,
        date: "2026-09-09",
        time: "12:00",
      });
      s = run(s, "session.outcome", { id: s.sessions.at(-1)!.id, status: "delivered" });
      assert.throws(
        () => run(s, "session.outcome", { id: original, status: "planned" }),
        /already been delivered/,
      );
    },
  ],
  [
    "G08",
    "Course shortening cannot erase a future teacher advance",
    (s) => {
      s = run(s, "earning.advance", { id: s.earnings[3].id, amount: 5000 });
      assert.equal(s.earnings[3].committed, false);
      s = run(s, "course.edit", { end: "2026-09-14" });
      assert.equal(s.earnings[3].paid, 5000);
      assert.equal(s.earnings[3].amount, 5000);
      assert.ok(issues(s, now).some((x) => x.includes("paid teacher")));
      s = run(s, "earning.adjust", { id: s.earnings[3].id, amount: -5000 });
      s = run(s, "earning.recover", { id: s.earnings[3].id, amount: 5000 });
      assert.equal(s.earnings[3].recovered, 5000);
    },
  ],
  [
    "G09",
    "Historical correction needs explicit mode",
    (s) => {
      assert.throws(
        () =>
          run(
            s,
            "session.outcome",
            { id: s.sessions[0].id, status: "delivered" },
            "c",
            "2026-10-01T00:00:00.000Z",
          ),
        /historical/,
      );
      s = run(
        s,
        "session.outcome",
        { id: s.sessions[0].id, status: "delivered", historical: true },
        "c",
        "2026-10-01T00:00:00.000Z",
      );
      assert.equal(s.audit.at(-1)!.command.data.historical, true);
    },
  ],
  [
    "G10",
    "Actual duration drives hourly teacher earnings",
    (s) => {
      s = run(s, "session.outcome", {
        id: s.sessions[0].id,
        status: "delivered",
        actualMinutes: 30,
      });
      assert.equal(s.sessions[0].minutes, 60);
      assert.equal(s.earnings[0].amount, 2500);
    },
  ],
  [
    "H01",
    "Dated permanent replacement",
    (s) => {
      s = plan(s, { teachers: ["substitute"] });
      assert.deepEqual(s.sessions[0].teachers, ["teacher"]);
      assert.deepEqual(s.sessions[1].teachers, ["substitute"]);
    },
  ],
  [
    "H02",
    "Substitute does not pay outgoing teacher",
    (s) => {
      s = run(s, "rate.set", {
        teacherId: "substitute",
        from: "2026-09-07",
        amount: 6000,
        currency: "AED",
      });
      s = move(s, { teachers: ["substitute"] });
      assert.equal(
        s.earnings.find((e) => e.sessionId === s.sessions[0].id && e.teacherId === "teacher")!
          .amount,
        0,
      );
    },
  ],
  [
    "H03",
    "Co-teacher participation duration",
    (s) => {
      s = run(s, "rate.set", {
        teacherId: "second",
        from: "2026-09-07",
        amount: 6000,
        currency: "AED",
      });
      s = move(s, { teachers: ["teacher", "second"], teacherMinutes: { second: 30 } });
      assert.equal(s.earnings.find((e) => e.teacherId === "second")!.amount, 3000);
    },
  ],
  [
    "H04",
    "Future teacher rate",
    (s) => {
      s = run(s, "rate.set", {
        teacherId: "teacher",
        from: "2026-09-14",
        amount: 6000,
        currency: "AED",
      });
      assert.deepEqual(
        s.earnings.map((e) => e.amount),
        [5000, 6000, 6000, 6000],
      );
    },
  ],
  [
    "H05",
    "Historical teacher correction is an adjustment",
    (s) => {
      s = run(s, "session.outcome", { id: s.sessions[0].id, status: "delivered" });
      s = run(s, "earning.adjust", { id: s.earnings[0].id, amount: 1000 });
      assert.equal(s.earnings[0].amount, 5000);
      assert.equal(s.earnings[0].adjustment, 1000);
    },
  ],
  [
    "H06",
    "Paid quantity frozen on duration edit",
    (s) => {
      s = run(s, "session.outcome", { id: s.sessions[0].id, status: "delivered" });
      s = run(s, "earning.approve", { id: s.earnings[0].id });
      s = run(s, "earning.pay", { id: s.earnings[0].id, amount: 5000 });
      s = move(s, { minutes: 90 });
      assert.equal(s.earnings[0].amount, 5000);
      assert.equal(s.earnings[0].paid, 5000);
    },
  ],
  [
    "H07",
    "Uncovered future teacher flagged",
    (s) => {
      s = plan(s, { teachers: [] });
      assert.ok(issues(s, now).some((x) => x.includes("no teacher")));
      assert.equal(s.earnings[1].amount, 0);
    },
  ],
  [
    "H08",
    "Cancellation after payout retains settlement",
    (s) => {
      s = run(s, "session.outcome", { id: s.sessions[0].id, status: "delivered" });
      s = run(s, "earning.approve", { id: s.earnings[0].id });
      s = run(s, "earning.pay", { id: s.earnings[0].id, amount: 5000 });
      s = cancel(s);
      assert.equal(s.earnings[0].paid, 5000);
      assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, 0);
      assert.equal(s.earnings[0].paid - s.earnings[0].amount - s.earnings[0].adjustment, 5000);
    },
  ],
  [
    "H09",
    "Teacher currency independent",
    (s) => {
      s = run(s, "rate.set", {
        teacherId: "teacher",
        from: "2026-09-07",
        amount: 5000,
        currency: "USD",
      });
      assert.equal(s.earnings[0].currency, "USD");
      assert.equal(s.obligations[0].currency, "AED");
    },
  ],
  [
    "H10",
    "Fee minimum travel and revenue share",
    (s) => {
      s = run(s, "rate.set", {
        teacherId: "teacher",
        from: "2026-09-07",
        amount: 2000,
        currency: "AED",
        basis: "share",
        minimum: 3000,
        extra: 500,
      });
      assert.equal(s.earnings[0].amount, 3500);
      s = cancel(s);
      assert.equal(s.earnings[0].amount, 0);
    },
  ],
  [
    "I01",
    "Historical correction remains audited",
    (s) => {
      s = run(s, "tuition.set", {
        from: "2026-08-01",
        historical: true,
        amount: 20000,
        currency: "AED",
      });
      assert.ok(s.audit.at(-1)!.command.reason);
    },
  ],
  [
    "I02",
    "Explicit dated tuition edits update invoiced charges",
    (s) => {
      s = run(s, "obligation.invoice", { ids: [s.obligations[0].id], reference: "INV-1" });
      s = tuition(s, { from: "2026-09-07" });
      assert.equal(s.obligations[0].amount, 20000);
    },
  ],
  [
    "I03",
    "Archive retains account balances",
    (s) => {
      s = pay(s, 50000);
      s = run(s, "course.status", { status: "archived" });
      assert.equal(account(s).credit, 10000);
    },
  ],
  [
    "I04",
    "Closed service period cannot be rewritten",
    (s) => {
      s = run(s, "period.close", { date: "2026-09-14" });
      assert.throws(() => move(s, { historical: true }), /closed/);
    },
  ],
  [
    "I05",
    "Compensating edits retain prior audit events",
    (s) => {
      const original = s.sessions[0].date;
      s = move(s);
      const previous = structuredClone(s.audit);
      s = move(s, { date: original });
      assert.deepEqual(s.audit.slice(0, -1), previous);
    },
  ],
  [
    "I06",
    "Preview never mutates live state",
    (s) => {
      const before = structuredClone(s);
      preview(s, [cmd("course.edit", { end: "2026-10-05" })], actor, now);
      assert.deepEqual(s, before);
    },
  ],
  [
    "I07",
    "Batch publish commits once",
    (s) => {
      const initial = s.revision;
      s = execute(
        s,
        [
          cmd("course.edit", { name: "Edited" }),
          cmd("tuition.set", { from: "2026-09-14", amount: 11000, currency: "AED" }),
        ],
        actor,
        now,
        s.revision,
      );
      assert.equal(s.revision, initial + 1);
    },
  ],
  [
    "I08",
    "Audit includes actor request reason and time",
    (s) => {
      const a = s.audit[0];
      assert.equal(a.actor, "admin");
      assert.equal(a.at, now);
      assert.equal(a.id, a.command.id);
      assert.ok(a.command.reason);
    },
  ],
  [
    "I09",
    "Unknown operation cannot delete history",
    (s) => {
      const before = structuredClone(s);
      assert.throws(() => run(s, "account.delete", { id: "student" }), /Unknown/);
      assert.deepEqual(s, before);
    },
  ],
  [
    "I10",
    "Opening balance has provenance distinct from receipts",
    (s) => {
      s = run(s, "balance.opening", {
        studentId: "student",
        amount: 50000,
        currency: "AED",
        provenance: "Opening trial balance",
      });
      assert.equal(s.events[0].kind, "opening");
      assert.equal(account(s).credit, 10000);
    },
  ],
  [
    "J01",
    "Stale revision rejected",
    (s) => assert.throws(() => execute(s, [cmd("renew")], actor, now, s.revision - 1), /changed/),
  ],
  [
    "J02",
    "Receipt invalidates financial preview revision",
    (s) => {
      const revision = s.revision;
      s = pay(s);
      assert.throws(
        () => execute(s, [cmd("course.edit", { end: "2026-10-05" })], actor, now, revision),
        /changed/,
      );
    },
  ],
  [
    "J03",
    "Lesson starting invalidates an unreviewed edit",
    (s) =>
      assert.throws(
        () =>
          run(
            s,
            "session.edit",
            { id: s.sessions[0].id, time: "14:00" },
            "c",
            "2026-09-07T12:01:00.000Z",
          ),
        /started/,
      ),
  ],
  [
    "J04",
    "Network retry returns same revision",
    (s) => {
      const c = cmd("course.edit", { name: "Edited" });
      s = execute(s, [c], actor, now, s.revision);
      assert.equal(execute(s, [c], actor, now, 0).revision, s.revision);
    },
  ],
  [
    "J05",
    "Failure leaves entire input unchanged",
    (s) => {
      const before = structuredClone(s);
      assert.throws(() =>
        execute(
          s,
          [
            cmd("course.edit", { name: "Unsaved" }),
            cmd("tuition.set", { from: "2026-09-07", amount: -1, currency: "AED" }),
          ],
          actor,
          now,
          s.revision,
        ),
      );
      assert.deepEqual(s, before);
    },
  ],
  [
    "J06",
    "Renewal replay is idempotent",
    (s) => {
      const ids = s.sessions.map((l) => l.id);
      s = run(run(s, "renew"), "renew");
      assert.deepEqual(
        s.sessions.map((l) => l.id),
        ids,
      );
      assert.equal(total(s), 40000);
    },
  ],
  [
    "J07",
    "Bulk edits have a bounded command limit",
    (s) =>
      assert.throws(
        () =>
          execute(
            s,
            Array.from({ length: 251 }, () => cmd("renew")),
            actor,
            now,
            s.revision,
          ),
        /250/,
      ),
  ],
  [
    "J08",
    "Course edits stay silent and retire legacy pending notices",
    (s) => {
      s.outbox.push({
        id: "legacy-course-update",
        courseId: "c",
        revision: s.revision,
        status: "pending",
        attempts: 0,
        studentIds: ["student"],
        teacherIds: ["teacher"],
      });
      const count = s.outbox.length;
      s = run(s, "course.edit", { name: "Latest" });
      assert.equal(s.outbox.length, count);
      assert.ok(s.outbox.every((x) => x.status !== "pending"));
      assert.equal(s.outbox.find((x) => x.id === "legacy-course-update")?.status, "superseded");
    },
  ],
  [
    "J09",
    "Failed preview preserves draft commands",
    (s) => {
      const commands = [cmd("tuition.set", { from: "2026-09-07", amount: -1, currency: "AED" })];
      const before = structuredClone(commands);
      assert.throws(() => preview(s, commands, actor, now));
      assert.deepEqual(commands, before);
    },
  ],
  [
    "J10",
    "Invalid date currency money and role rejected",
    (s) => {
      for (const data of [
        { from: "2026-99-01", amount: 1, currency: "AED" },
        { from: "2026-09-07", amount: -1, currency: "AED" },
        { from: "2026-09-07", amount: 1, currency: "ZZZ" },
      ])
        assert.throws(() => tuition(s, data));
      assert.throws(() =>
        execute(s, [cmd("renew")], { ...actor, role: "student" }, now, s.revision),
      );
    },
  ],
];

test("start-date edits align opening rules while preserving dated revisions, late joins and explicit anchors", () => {
  let s = fixture();
  s = plan(s, { from: "2026-09-21", time: "14:00", anchor: "2026-09-08", every: 2 });
  s = tuition(s, { from: "2026-09-21", amount: 20000 });
  s = run(s, "rate.set", {
    teacherId: "teacher",
    from: "2026-09-21",
    amount: 7500,
    currency: "AED",
  });
  s = run(s, "enrollment.set", { studentId: "late", from: "2026-09-21" });
  const later = structuredClone({
    plan: s.plans.find((p) => p.from === "2026-09-21"),
    term: s.terms.find((t) => t.from === "2026-09-21"),
    rate: s.rates.find((r) => r.from === "2026-09-21"),
    enrollment: s.enrollments.find((e) => e.studentId === "late"),
  });
  const originalSessions = structuredClone(s.sessions);
  s = run(s, "course.edit", { start: "2026-08-24", historical: true });
  for (const rows of [s.plans, s.terms, s.rates, s.enrollments])
    assert.ok(rows.some((r) => r.from === "2026-08-24"));
  assert.deepEqual(
    s.plans.find((p) => p.id === later.plan!.id),
    { ...later.plan, followsCourseStart: false, anchorFollowsCourseStart: false },
  );
  assert.deepEqual(
    s.terms.find((t) => t.id === later.term!.id),
    { ...later.term, followsCourseStart: false },
  );
  assert.deepEqual(
    s.rates.find((r) => r.id === later.rate!.id),
    { ...later.rate, followsCourseStart: false },
  );
  assert.deepEqual(
    s.enrollments.find((e) => e.id === later.enrollment!.id),
    { ...later.enrollment, followsCourseStart: false },
  );
  for (const old of originalSessions) assert.ok(s.sessions.some((l) => l.id === old.id));
  const added = s.sessions.find((l) => l.date === "2026-08-24")!;
  assert.equal(added.status, "planned");
  assert.ok(s.obligations.some((o) => o.sessionIds.includes(added.id) && o.amount === 10000));
  assert.ok(s.earnings.some((e) => e.sessionId === added.id && e.amount === 5000));
});

test("start-date corrections protect closed periods, delivered records and settled receipts", () => {
  let s = pay(fixture());
  const id = s.sessions[0].id;
  s = run(s, "session.outcome", { id, status: "delivered" });
  const delivered = structuredClone(s.sessions.find((l) => l.id === id));
  const events = structuredClone(s.events);
  const at = "2026-09-10T00:00:00.000Z";
  assert.throws(
    () => run(s, "course.edit", { start: "2026-09-14" }, "c", at),
    /historical correction/i,
  );
  const corrected = run(s, "course.edit", { start: "2026-09-14", historical: true }, "c", at);
  assert.deepEqual(
    corrected.sessions.find((l) => l.id === id),
    delivered,
  );
  assert.deepEqual(corrected.events, events);
  const closed = run(s, "period.close", { date: "2026-09-07" });
  const original = structuredClone(closed);
  assert.throws(
    () => run(closed, "course.edit", { start: "2026-08-24", historical: true }),
    /period is closed/i,
  );
  assert.deepEqual(closed, original);
});
test("moving the beginning across an ended version and back preserves rule history without overlap", () => {
  let s = fixture();
  s = plan(s, { from: "2026-09-21", time: "14:00" });
  s = tuition(s, { from: "2026-09-21", amount: 20000 });
  s = run(s, "enrollment.set", { studentId: "late", from: "2026-09-21" });
  s = run(s, "course.edit", { start: "2026-09-22" });
  assert.ok(s.plans.some((p) => p.from === "2026-09-07" && p.until === "2026-09-21"));
  s = run(s, "course.edit", { start: "2026-08-24", historical: true });
  assert.ok(s.plans.some((p) => p.from === "2026-08-24" && p.until === "2026-09-21"));
  assert.ok(s.plans.some((p) => p.from === "2026-09-21" && p.until === null));
  assert.ok(s.terms.some((t) => t.from === "2026-09-21" && t.amount === 20000));
  assert.equal(s.enrollments.find((e) => e.studentId === "late")!.from, "2026-09-21");
  assert.equal(s.sessions.filter((l) => l.date === "2026-08-24").length, 1);
});
assert.equal(cases.length, 100);
for (const [id, name, check] of cases) test(`${id}: ${name}`, () => check(fixture()));

test("Closed historical changes cannot fabricate unrelated past cohorts", () => {
  let s = fixture();
  s = run(s, "course.clone", { id: "other", name: "Other", start: "2026-08-03" });
  s = run(s, "tuition.set", {
    from: "2026-08-01",
    historical: true,
    amount: 20000,
    currency: "AED",
  });
  assert.equal(s.sessions.filter((l) => l.courseId === "other" && l.startsAt < now).length, 0);
});
test("Revenue-share split allocates the purchase once", () => {
  let s = fixture();
  s = run(s, "rate.set", {
    teacherId: "teacher",
    from: "2026-09-07",
    amount: 2000,
    currency: "AED",
    basis: "share",
  });
  s = run(s, "session.split", {
    id: s.sessions[0].id,
    parts: [
      { date: "2026-09-08", time: "12:00", minutes: 30 },
      { date: "2026-09-09", time: "12:00", minutes: 30 },
    ],
  });
  assert.equal(
    s.earnings.reduce((n, e) => n + e.amount, 0),
    8000,
  );
});
test("Full-pay policy excuses the student without reducing delivered teacher earnings", () => {
  let s = run(fixture(), "course.edit", { payExcusedStudents: true });
  s = run(s, "session.outcome", { id: s.sessions[0].id, status: "delivered" });
  s = run(s, "session.attendance", {
    id: s.sessions[0].id,
    studentId: "student",
    status: "excused",
  });
  assert.equal(total(s), 30000);
  assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, 5000);
});
test("Target course extends after cancellation", () => {
  let s = fixture();
  s = run(s, "course.edit", { end: null, endRule: "sessions", target: 4 });
  s = cancel(s);
  assert.equal(active(s).length, 4);
  assert.equal(active(s).at(-1)!.date, "2026-10-05");
});

test("Cohort timezone changes preserve instants or wall time explicitly", () => {
  const base = fixture(),
    ids = base.sessions.map((l) => l.id);
  let kept = run(base, "course.timezone", {
    from: "2026-09-14",
    timezone: "Asia/Dubai",
    preserveInstant: true,
  });
  assert.equal(kept.sessions[1].startsAt, base.sessions[1].startsAt);
  assert.equal(kept.sessions[1].timezone, "Asia/Dubai");
  kept = run(kept, "renew");
  assert.deepEqual(
    kept.sessions.map((l) => l.id),
    ids,
  );
  const shifted = run(base, "course.timezone", {
    from: "2026-09-14",
    timezone: "Asia/Dubai",
    preserveInstant: false,
  });
  assert.equal(shifted.sessions[0].startsAt, base.sessions[0].startsAt);
  assert.equal(shifted.sessions[1].startsAt, "2026-09-14T08:00:00.000Z");
});
test("Timezone date-boundary changes keep recurrence identities across renewal", () => {
  let s = plan(fixture(), { from: "2026-09-07", time: "00:30" });
  const ids = s.sessions.map((l) => l.id);
  s = run(s, "course.timezone", {
    from: "2026-09-14",
    timezone: "America/Los_Angeles",
    preserveInstant: true,
  });
  assert.equal(s.sessions[1].date, "2026-09-13");
  s = run(s, "renew");
  assert.deepEqual(
    s.sessions.map((l) => l.id),
    ids,
  );
});
test("Cohort reorganization preserves future joining dates and pauses", () => {
  let s = fixture();
  s = run(s, "enrollment.pause", { id: "enrollment", from: "2026-09-21", until: "2026-09-28" });
  s = run(s, "enrollment.set", { studentId: "later", from: "2026-09-21" });
  s = run(s, "course.reorganize", {
    from: "2026-09-14",
    targets: [{ id: "next", name: "Next", students: ["student", "later"] }],
  });
  assert.equal(
    s.enrollments.find((e) => e.courseId === "next" && e.studentId === "later")!.from,
    "2026-09-21",
  );
  assert.deepEqual(
    s.enrollments.find((e) => e.courseId === "next" && e.studentId === "student")!.pauses,
    [{ from: "2026-09-21", until: "2026-09-28" }],
  );
});
test("Retired tuition remains available as historical provenance", () => {
  let s = fixture();
  const id = s.terms[0].id;
  s = pay(s);
  s = tuition(s, { from: "2026-09-07", amount: 20000 });
  assert.ok(s.terms.find((t) => t.id === id)?.retired);
  assert.notEqual(s.obligations[0].termId, id);
  assert.equal(s.obligations[0].amount, 20000);
});
test("Explicit agreement conversion credits funded purchases without changing their original money", () => {
  let s = pay(fixture(), 40000);
  const old = s.obligations.map((o) => ({ id: o.id, amount: o.amount, currency: o.currency }));
  s = run(s, "tuition.convert", {
    from: "2026-09-07",
    ids: old.map((o) => o.id),
    basis: "course",
    units: 1,
    amount: 30000,
    currency: "AED",
    releaseCommitments: true,
  });
  assert.equal(total(s), 30000);
  assert.equal(account(s).credit, 10000);
  for (const o of old) {
    const after = s.obligations.find((x) => x.id === o.id)!;
    assert.equal(after.amount, o.amount);
    assert.equal(after.currency, o.currency);
    assert.equal(after.adjustment, -o.amount);
  }
});

test("Teachers cannot use attendance to override the charging policy", () => {
  const s = fixture();
  const change = cmd("session.attendance", {
    id: s.sessions[0].id,
    studentId: "student",
    status: "present",
    charge: false,
  });
  assert.throws(
    () => execute(s, [change], { id: "teacher", role: "teacher", active: true }, now, s.revision),
    /administrator/,
  );
});
test("Closed attendance cannot be rewritten through historical correction", () => {
  let s = fixture();
  s = run(s, "period.close", { date: "2026-09-07" });
  assert.throws(
    () =>
      run(s, "session.attendance", {
        id: s.sessions[0].id,
        studentId: "student",
        status: "excused",
        historical: true,
      }),
    /closed/,
  );
});

function subscription(s = fixture()) {
  return run(s, "tuition.convert", {
    from: "2026-09-07",
    ids: s.obligations.filter((o) => o.active).map((o) => o.id),
    basis: "month",
    amount: 10000,
    currency: "AED",
  });
}
test("Monthly subscription bills without any teaching sessions", () => {
  let s = subscription();
  s = run(s, "plan.remove", { id: s.plans[0].id });
  assert.equal(s.sessions.filter((l) => l.status !== "cancelled").length, 0);
  assert.equal(total(s), 10000);
  assert.deepEqual(s.obligations.find((o) => o.active)!.billingPeriod, {
    from: "2026-09-01",
    until: "2026-10-01",
  });
  s = pay(s);
  assert.equal(account(s).paidThrough, "2026-09-30");
  assert.equal(account(s).accountFunds, 10000);
});
test("Monthly subscriptions continue through months without teaching", () => {
  let s = subscription();
  s = run(s, "plan.remove", { id: s.plans[0].id });
  s = run(s, "course.edit", { end: "2026-11-30" });
  assert.equal(s.obligations.filter((o) => o.active).length, 3);
  assert.equal(total(s), 30000);
});
test("Cancelling physical meetings does not silently cancel a subscription", () => {
  let s = subscription();
  for (const l of s.sessions)
    s = run(s, "session.outcome", {
      id: l.id,
      status: "cancelled",
      studentCharge: false,
      teacherPay: false,
    });
  assert.equal(total(s), 10000);
});
test("A full participation pause releases a prepaid monthly subscription", () => {
  let s = pay(subscription(), 10000);
  s = run(s, "enrollment.pause", { id: "enrollment", from: "2026-09-07", until: "2026-10-01" });
  assert.equal(total(s), 0);
  assert.equal(account(s).credit, 10000);
  assert.equal(s.events[0].amount, 10000);
});
test("Partial participation month has one full fee with explicit proration", () => {
  let s = subscription();
  s = run(s, "enrollment.pause", { id: "enrollment", from: "2026-09-14", until: "2026-09-21" });
  assert.equal(total(s), 10000);
  s = run(s, "obligation.adjust", { id: s.obligations.find((o) => o.active)!.id, amount: -2500 });
  assert.equal(total(s), 7500);
});
test("Moving lessons across months does not duplicate monthly fees", () => {
  let s = run(subscription(), "course.edit", { end: "2026-10-31" });
  const id = s.obligations.find((o) => o.active)!.id;
  s = run(s, "session.edit", { id: s.sessions[0].id, date: "2026-10-06", time: "12:00" });
  assert.equal(total(s), 20000);
  assert.ok(s.obligations.find((o) => o.id === id && o.active));
});
test("Monthly currency changes retain funded original currency", () => {
  let s = run(pay(subscription(), 10000), "course.edit", { end: "2026-10-31" });
  s = tuition(s, { from: "2026-10-01", basis: "month", currency: "USD", amount: 12000 });
  assert.equal(
    s.obligations.find((o) => o.active && o.date.startsWith("2026-09"))!.currency,
    "AED",
  );
  assert.equal(
    s.obligations.find((o) => o.active && o.date.startsWith("2026-10"))!.currency,
    "USD",
  );
});
test("Midmonth price changes apply at the next subscription period", () => {
  let s = run(subscription(), "course.edit", { end: "2026-10-31" });
  s = tuition(s, { from: "2026-09-14", basis: "month", amount: 20000 });
  assert.equal(s.obligations.find((o) => o.active && o.date.startsWith("2026-09"))!.amount, 10000);
  assert.equal(s.obligations.find((o) => o.active && o.date.startsWith("2026-10"))!.amount, 20000);
});
test("Future joining dates start the fee on that participation date", () => {
  let s = run(subscription(), "course.edit", { end: "2026-10-31" });
  s = run(s, "enrollment.set", { id: "enrollment", studentId: "student", from: "2026-10-15" });
  assert.equal(total(s), 10000);
  assert.equal(s.obligations.find((o) => o.active)!.date, "2026-10-15");
});
test("Midmonth subscription conversion requires an explicit boundary", () => {
  const s = subscription();
  assert.throws(
    () =>
      run(s, "tuition.convert", {
        from: "2026-09-14",
        ids: [],
        basis: "lesson",
        amount: 10000,
        currency: "AED",
      }),
    /month boundary/,
  );
});
test("Subscription can convert at the next calendar-month boundary", () => {
  let s = run(subscription(), "course.edit", { end: "2026-10-31" });
  s = run(s, "tuition.convert", {
    from: "2026-10-01",
    ids: s.obligations.filter((o) => o.active && o.date >= "2026-10-01").map((o) => o.id),
    basis: "lesson",
    amount: 10000,
    currency: "AED",
  });
  assert.equal(total(s), 50000);
  assert.equal(s.obligations.filter((o) => o.active && o.basis === "month").length, 1);
});
test("Completed monthly periods remain in financial history after renewal", () => {
  let s = subscription();
  s = run(s, "renew", {}, "c", "2026-10-01T00:00:00.000Z");
  assert.equal(total(s), 10000);
});

test("Started subscription periods become agreed without physical delivery", () => {
  let s = subscription();
  s = run(s, "renew", {}, "c", "2026-10-01T00:00:00.000Z");
  assert.ok(s.obligations.find((o) => o.active)!.committed);
});
test("Removing subscription terms cannot erase a closed period", () => {
  let s = subscription();
  s = run(s, "period.close", { date: "2026-09-30" });
  const t = s.terms.find((t) => t.basis === "month" && !t.retired)!;
  assert.throws(() => run(s, "tuition.remove", { id: t.id }), /closed/);
});

test("Teacher records late attendance through the engine without changing the charging policy", () => {
  const state = fixture();
  const lesson = active(state)[0];
  const teacher = { id: "teacher", role: "teacher", active: true };
  const command = cmd("session.attendance", {
    id: lesson.id,
    studentId: "student",
    status: "late",
  });
  const next = execute(state, [command], teacher, now, state.revision);
  assert.deepEqual(next.sessions.find((l) => l.id === lesson.id)?.attendance?.student, {
    status: "late",
    charge: true,
  });
  assert.throws(
    () =>
      execute(
        state,
        [{ ...command, data: { ...command.data, charge: false } }],
        teacher,
        now,
        state.revision,
      ),
    /administrator/,
  );
  assert.throws(
    () => execute(state, [command], { ...teacher, id: "stranger" }, now, state.revision),
    /administrator/,
  );
});
test("Teacher cancellation creates one reviewed replacement and retains the funded purchase", () => {
  const state = pay(fixture());
  const lesson = active(state)[0];
  const teacher = { id: "teacher", role: "teacher", active: true };
  const command = cmd("session.cancel_replace", { id: lesson.id });
  const before = structuredClone(state);
  const review = preview(state, [command], teacher, now);
  assert.deepEqual(state, before);
  const next = execute(state, [command], teacher, now, state.revision);
  const replacement = next.sessions.find((l) => l.predecessors.includes(lesson.id))!;
  assert.equal(replacement.date, "2026-10-05");
  assert.equal(next.sessions.find((l) => l.id === lesson.id)?.status, "cancelled");
  assert.equal(next.sessions.find((l) => l.id === lesson.id)?.reason, command.reason);
  assert.equal(next.courses[0].end, state.courses[0].end);
  const purchase = next.obligations.find((o) => o.sessionIds.includes(lesson.id))!;
  assert.ok(purchase.sessionIds.includes(replacement.id));
  assert.equal(purchase.amount, 10000);
  assert.equal(balances(next, now)[0].received, 10000);
  assert.ok(review.lessons.some((l) => l.after.id === replacement.id));
  assert.deepEqual(execute(next, [command], teacher, now, next.revision), next);
  assert.throws(
    () =>
      execute(
        state,
        [{ ...command, data: { id: lesson.id, payOriginalTeacher: true } }],
        teacher,
        now,
        state.revision,
      ),
    /administrator/,
  );
  assert.throws(
    () => execute(state, [command], { ...teacher, id: "stranger" }, now, state.revision),
    /administrator/,
  );
  assert.throws(
    () => execute(state, [command], teacher, "2026-09-08T00:00:00.000Z", state.revision),
    /historical|upcoming/,
  );
});
test("Teachers can cancel past planned and delivered lessons while preserving their history", () => {
  const teacher = { id: "teacher", role: "teacher", active: true };
  const at = "2026-10-10T00:00:00.000Z";
  for (const delivered of [false, true]) {
    let state = pay(fixture());
    const lessonId = active(state)[0].id;
    if (delivered)
      state = execute(
        state,
        [
          cmd("session.attendance", {
            id: lessonId,
            studentId: "student",
            status: "present",
            historical: true,
          }),
        ],
        teacher,
        "2026-09-08T00:00:00.000Z",
        state.revision,
      );
    const lesson = state.sessions.find((item) => item.id === lessonId)!;
    const before = structuredClone(state);
    const command = cmd("session.cancel_replace", { id: lesson.id, historical: true });
    const review = preview(state, [command], teacher, at);
    assert.deepEqual(state, before, "Review does not mutate saved history");
    const next = execute(state, [command], teacher, at, state.revision);
    const cancelled = next.sessions.find((item) => item.id === lesson.id)!;
    const replacements = next.sessions.filter((item) => item.predecessors.includes(lesson.id));
    assert.equal(cancelled.status, "cancelled");
    assert.deepEqual(cancelled.attendance, lesson.attendance);
    assert.equal(replacements.length, 1);
    assert.equal(replacements[0].date, "2026-10-12");
    assert.equal(replacements[0].status, "planned");
    assert.equal(replacements[0].attendance, undefined);
    assert.ok(replacements[0].startsAt > at);
    assert.ok(
      next.obligations
        .find((item) => item.sessionIds.includes(lesson.id))
        ?.sessionIds.includes(replacements[0].id),
    );
    assert.deepEqual(next.events, state.events, "Payment history is preserved");
    const earning = next.earnings.find((item) => item.sessionId === lesson.id)!;
    assert.equal(earning.amount + earning.adjustment, 0, "Cancelled lesson has no teacher pay");
    assert.equal(earning.paid, state.earnings.find((item) => item.sessionId === lesson.id)!.paid);
    assert.ok(review.lessons.some((item) => item.after.id === replacements[0].id));
    assert.deepEqual(execute(next, [command], teacher, at, next.revision), next);
    assert.throws(
      () =>
        execute(next, [{ ...command, id: "duplicate-cancellation" }], teacher, at, next.revision),
      /has not been cancelled/,
    );
    assert.throws(
      () => execute(state, [command], { ...teacher, id: "stranger" }, at, state.revision),
      /administrator/,
    );
    assert.throws(
      () => execute(state, [command], { ...teacher, role: "student" }, at, state.revision),
      /administrator/,
    );
    assert.throws(
      () =>
        execute({ ...state, closedThrough: lesson.date }, [command], teacher, at, state.revision),
      /period is closed/,
    );
  }
});

test("Cancellation removes committed pay, preserves payouts for recovery, and is reversible", () => {
  for (const paid of [false, true]) {
    let s = fixture();
    const id = s.sessions[0].id;
    s = run(s, "session.outcome", { id, status: "delivered" });
    const earningId = s.earnings.find((e) => e.sessionId === id)!.id;
    s = run(s, "earning.adjust", { id: earningId, amount: 250 });
    s = run(s, "earning.approve", { id: earningId });
    if (paid) s = run(s, "earning.pay", { id: earningId, amount: 5250 });
    s = cancel(s);
    const earning = s.earnings.find((e) => e.id === earningId)!;
    assert.equal(earning.amount + earning.adjustment, 0);
    assert.equal(earning.paid, paid ? 5250 : 0);
    assert.equal(total(s), 30000);
    assert.throws(() => run(s, "earning.pay", { id: earningId, amount: 1 }), /Payout exceeds/);
    const refreshed = run(s, "course.edit", { name: "Refreshed" });
    assert.deepEqual(
      refreshed.earnings.find((e) => e.id === earningId),
      earning,
    );
    if (paid) {
      s = run(s, "earning.recover", { id: earningId, amount: 5250 });
      assert.equal(s.earnings.find((e) => e.id === earningId)!.recovered, 5250);
    }
    s = run(s, "session.outcome", { id, status: "delivered" });
    assert.equal(
      s.earnings.find((e) => e.id === earningId)!.amount +
        s.earnings.find((e) => e.id === earningId)!.adjustment,
      5250,
    );
  }
});

test("Cancelled replacements do not receive funding priority or appear billed in the calendar", () => {
  let s = pay(fixture());
  const id = s.sessions[0].id;
  s = run(s, "session.outcome", { id, status: "delivered" });
  s = execute(
    s,
    [cmd("session.cancel_replace", { id, historical: true })],
    { id: "teacher", role: "teacher", active: true },
    "2026-10-10T00:00:00.000Z",
    s.revision,
  );
  const a = account(s);
  const purchase = s.obligations.find((o) => o.sessionIds.includes(id))!;
  assert.equal(a.coverage.find((row) => row.id === purchase.id)!.paid, 0);
  assert.equal(a.coverage[0].paid, 10000, "Fund the next actual chargeable lesson first");
  const snapshot = { state: s, balances: [a], now, identities: {} };
  const records = tuitionCoverageRecords(snapshot, a, "UTC");
  assert.ok(records.every((r) => r.date !== "2026-09-07"));
  assert.equal(records.filter((r) => r.obligationId === purchase.id).length, 1);
  assert.equal(records.find((r) => r.obligationId === purchase.id)!.date, "2026-10-12");
  s = cancel(pay(fixture()));
  const staleAccount = {
    ...account(s),
    coverage: [{ id: purchase.id, amount: 10000, paid: 10000, remaining: 0 }],
  };
  assert.deepEqual(tuitionCoverageRecords({ ...snapshot, state: s }, staleAccount, "UTC"), []);
});
test("Teachers can replace lessons in open-ended cohorts without closing or duplicating the timetable", () => {
  let state = run(pay(fixture()), "course.edit", { end: null });
  const teacher = { id: "teacher", role: "teacher", active: true };
  const lesson = active(state)[0];
  const last = active(state).reduce(
    (date, item) => (item.date > date ? item.date : date),
    lesson.date,
  );
  const command = cmd("session.cancel_replace", { id: lesson.id });
  const before = structuredClone(state);
  const review = preview(state, [command], teacher, now);
  assert.deepEqual(state, before);
  state = execute(state, [command], teacher, now, state.revision);
  const replacement = state.sessions.find((item) => item.predecessors.includes(lesson.id))!;
  assert.equal(state.courses[0].end, null);
  assert.equal(state.sessions.find((item) => item.id === lesson.id)?.status, "cancelled");
  assert.ok(replacement.date > last);
  assert.equal(replacement.series, "weekly");
  assert.ok(review.lessons.some((item) => item.after.id === replacement.id));
  assert.ok(
    state.obligations
      .find((item) => item.sessionIds.includes(lesson.id))
      ?.sessionIds.includes(replacement.id),
  );
  state = run(state, "renew", {}, "c", "2026-09-15T00:00:00.000Z");
  assert.equal(state.courses[0].end, null);
  assert.equal(
    active(state).filter((item) => item.startsAt === replacement.startsAt).length,
    1,
    "Rolling generation reserves the replacement's existing slot",
  );
  assert.equal(state.sessions.find((item) => item.id === replacement.id)?.status, "planned");
  assert.deepEqual(state.events, before.events);
});
test("An open-ended cohort with only past records finds a replacement after today", () => {
  const state = fixture();
  const lesson = state.sessions[0];
  state.courses[0].end = null;
  const at = "2030-09-01T00:00:00.000Z";
  const review = preview(
    state,
    [cmd("session.cancel_replace", { id: lesson.id, historical: true })],
    { id: "teacher", role: "teacher", active: true },
    at,
  );
  const replacement = review.next.sessions.find((item) => item.predecessors.includes(lesson.id))!;
  assert.ok(replacement.startsAt > at);
  assert.equal(review.next.courses[0].end, null);
});
test("Automatic replacement skips conflicts and temporary pauses", () => {
  let state = fixture();
  state = run(state, "session.add", {
    id: "conflict",
    date: "2026-10-05",
    time: "12:00",
    subjectId: "english",
    minutes: 60,
    teachers: ["teacher"],
  });
  state = run(state, "plan.set", {
    series: "weekly",
    subjectId: "math",
    from: "2026-10-12",
    until: "2026-10-19",
    temporary: true,
    paused: true,
    days: [1],
    time: "12:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  const lesson = active(state).find((l) => l.date === "2026-09-07")!;
  const next = execute(
    state,
    [cmd("session.cancel_replace", { id: lesson.id })],
    { id: "teacher", role: "teacher", active: true },
    now,
    state.revision,
  );
  assert.equal(next.sessions.find((l) => l.predecessors.includes(lesson.id))?.date, "2026-10-19");
});
test("A replacement cannot silently lose an enrolled learner or use an expired teacher rate", () => {
  for (const change of ["enrollment", "rate"]) {
    const state = fixture();
    if (change === "enrollment") state.enrollments[0].until = "2026-09-29";
    else state.rates[0].until = "2026-09-29";
    const before = structuredClone(state);
    assert.throws(
      () =>
        execute(
          state,
          [cmd("session.cancel_replace", { id: active(state)[0].id })],
          { id: "teacher", role: "teacher", active: true },
          now,
          state.revision,
        ),
      /No replacement/,
    );
    assert.deepEqual(state, before);
  }
});

test("Teachers can cancel and replace lessons when no pay rate is configured", () => {
  const state = pay(fixture());
  state.rates = [];
  state.earnings = [];
  const lesson = active(state)[0];
  const command = cmd("session.cancel_replace", { id: lesson.id });
  const teacher = { id: "teacher", role: "teacher", active: true };
  const review = preview(state, [command], teacher, now);
  const next = execute(state, [command], teacher, now, state.revision);
  const replacement = next.sessions.find((item) => item.predecessors.includes(lesson.id))!;
  assert.equal(replacement.date, "2026-10-05");
  assert.equal(next.sessions.find((item) => item.id === lesson.id)?.status, "cancelled");
  assert.ok(review.lessons.some((item) => item.after.id === replacement.id));
  assert.ok(
    next.obligations
      .find((item) => item.sessionIds.includes(lesson.id))
      ?.sessionIds.includes(replacement.id),
  );
  assert.equal(next.earnings.length, 0);
  assert.deepEqual(execute(next, [command], teacher, now, next.revision), next);
});

test("Automatic replacement picks the earliest slot across subject series", () => {
  let state = fixture();
  state = run(state, "plan.set", {
    series: "morning",
    subjectId: "math",
    from: "2026-09-07",
    days: [1],
    time: "08:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  const next = execute(
    state,
    [cmd("session.cancel_replace", { id: active(state)[0].id })],
    { id: "teacher", role: "teacher", active: true },
    now,
    state.revision,
  );
  assert.equal(
    next.sessions.find((l) => l.predecessors.length > 0)?.startsAt,
    "2026-10-05T08:00:00.000Z",
  );
});
test("Replacement retains the display date after a timezone change preserving instants", () => {
  let state = fixture();
  state = run(state, "course.timezone", {
    from: "2026-09-07",
    timezone: "Pacific/Kiritimati",
    preserveInstant: true,
  });
  const next = execute(
    state,
    [cmd("session.cancel_replace", { id: active(state)[0].id })],
    { id: "teacher", role: "teacher", active: true },
    now,
    state.revision,
  );
  const replacement = next.sessions.find((l) => l.predecessors.length > 0)!;
  assert.equal(replacement.startsAt, "2026-10-05T12:00:00.000Z");
  assert.equal(replacement.date, "2026-10-06");
  assert.equal(replacement.timezone, "Pacific/Kiritimati");
});

test("Teacher attendance completes only the full roster and prorates excusals", () => {
  let s = fixture();
  s = run(s, "enrollment.set", { studentId: "second", from: "2026-09-07" });
  const id = s.sessions[0].id;
  const mark = (studentId: string, status: string) => {
    s = execute(
      s,
      [cmd("session.attendance", { id, studentId, status })],
      { id: "teacher", role: "teacher", active: true },
      now,
      s.revision,
    );
  };
  mark("student", "present");
  assert.equal(s.sessions[0].status, "planned");
  mark("second", "excused");
  assert.equal(s.sessions[0].status, "delivered");
  let e = s.earnings.find((e) => e.sessionId === id)!;
  assert.equal(e.amount + e.adjustment, 2500);
  assert.equal(e.committed, true);
  assert.equal(
    s.obligations.find((o) => o.studentId === "second" && o.sessionIds.includes(id))!.active,
    false,
  );
  mark("second", "excused");
  e = s.earnings.find((e) => e.sessionId === id)!;
  assert.equal(e.amount + e.adjustment, 2500);
  mark("second", "present");
  e = s.earnings.find((e) => e.sessionId === id)!;
  assert.equal(e.amount + e.adjustment, 5000);
});

test("All excused earns zero; full-pay policy is selectable", () => {
  for (const keepPay of [false, true]) {
    let s = fixture();
    s = run(s, "course.edit", { payExcusedStudents: keepPay });
    s = run(s, "session.attendance", {
      id: s.sessions[0].id,
      studentId: "student",
      status: "excused",
    });
    assert.equal(s.sessions[0].status, "delivered");
    assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, keepPay ? 5000 : 0);
    assert.equal(total(s), 30000);
  }
});

test("Attendance completion ignores paused and not-yet-enrolled students", () => {
  let s = fixture();
  s = run(s, "enrollment.set", { studentId: "later", from: "2026-09-14" });
  s.enrollments.push({
    id: "paused",
    courseId: "c",
    studentId: "paused",
    from: "2026-09-07",
    until: null,
    pauses: [{ from: "2026-09-07", until: "2026-09-08" }],
  });
  s = run(s, "session.attendance", { id: s.sessions[0].id, studentId: "student", status: "late" });
  assert.equal(s.sessions[0].status, "delivered");
  assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, 5000);
});

test("Excusal preserves paid history and exposes recovery; cancelled lessons stay cancelled", () => {
  let s = fixture();
  const id = s.sessions[0].id;
  s = run(s, "session.outcome", { id, status: "delivered" });
  s = run(s, "earning.approve", { id: s.earnings[0].id });
  s = run(s, "earning.pay", { id: s.earnings[0].id, amount: 5000 });
  s = run(s, "session.attendance", { id, studentId: "student", status: "excused" });
  assert.equal(s.earnings[0].paid, 5000);
  assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, 0);
  s = cancel(fixture());
  assert.throws(
    () =>
      run(s, "session.attendance", {
        id: s.sessions[0].id,
        studentId: "student",
        status: "present",
      }),
    /cancelled lesson/,
  );
});

test("Percentage compensation applies the excused proportion exactly once", () => {
  let s = fixture();
  s = run(s, "enrollment.set", { studentId: "second", from: "2026-09-07" });
  s = run(s, "rate.set", {
    teacherId: "teacher",
    from: "2026-09-07",
    basis: "share",
    amount: 5000,
    currency: "AED",
  });
  const id = s.sessions[0].id;
  s = run(s, "session.attendance", { id, studentId: "student", status: "excused" });
  s = run(s, "session.attendance", { id, studentId: "second", status: "present" });
  assert.equal(s.earnings[0].amount + s.earnings[0].adjustment, 5000);
});

function twoCourseWallet() {
  let s = fixture();
  s = run(s, "course.clone", { id: "other", name: "Next cohort", start: "2026-10-05" });
  s = run(s, "enrollment.set", { studentId: "student", from: "2026-10-05" }, "other");
  return run(s, "course.status", { status: "active" }, "other");
}

test("A receipt pays across courses once, retaining original receipt provenance", () => {
  const s = pay(twoCourseWallet(), 50000);
  const rows = balances(s, now);
  assert.equal(rows.find((a) => a.courseId === "c")!.allocated, 40000);
  assert.equal(rows.find((a) => a.courseId === "other")!.allocated, 10000);
  assert.equal(
    rows.reduce((sum, a) => sum + a.allocated + a.credit, 0),
    50000,
  );
  assert.ok(rows.every((a) => a.sharedCredit === 0 && a.sharedAccountFunds === 50000));
  assert.equal(s.events[0].legs[0].courseId, "c");
  assert.equal(s.events.length, 1);
});

test("Cancelled tuition releases funds to the next cohort without a transfer", () => {
  let s = pay(twoCourseWallet(), 40000);
  s = cancel(s);
  assert.equal(balances(s, now).find((a) => a.courseId === "other")!.allocated, 10000);
  assert.equal(s.events.length, 1);
});

test("Wallet allocation is deterministic, separates students and currencies, and skips pending money", () => {
  let s = pay(twoCourseWallet(), 50000);
  s = pay(s, 9000, "USD");
  s = run(s, "receipt.record", {
    studentId: "student",
    amount: 100000,
    currency: "AED",
    date: "2026-09-01",
    status: "pending",
  });
  const before = balances(s, now);
  const shuffled = structuredClone(s);
  shuffled.obligations.reverse();
  shuffled.events.reverse();
  assert.deepEqual(balances(shuffled, now), before);
  assert.equal(before.find((a) => a.currency === "USD")!.sharedCredit, 9000);
  assert.equal(
    before.filter((a) => a.currency === "AED").reduce((n, a) => n + a.allocated, 0),
    50000,
  );
  const other = structuredClone(s.events[0]);
  other.id = "other-student";
  other.legs = other.legs.map((leg) => ({ ...leg, studentId: "other-student" }));
  shuffled.events.push(other);
  assert.deepEqual(
    balances(shuffled, now).filter((a) => a.studentId === "student"),
    before,
  );
});

test("Refunds cannot spend shared funds already allocated in another cohort", () => {
  const s = pay(twoCourseWallet(), 50000);
  assert.throws(
    () => run(s, "receipt.refund", { id: s.events[0].id, amount: 10000 }),
    /allocated money/,
  );
});

test("A refund with multiple cohort legs checks their combined withdrawal", () => {
  const s = twoCourseWallet();
  // Keep 10000 unallocated after funding both courses; each requested leg alone would pass.
  const paid = run(s, "receipt.record", {
    studentId: "student",
    amount: 90000,
    currency: "AED",
    date: "2026-09-01",
    legs: [
      { studentId: "student", courseId: "c", amount: 45000, currency: "AED" },
      { studentId: "student", courseId: "other", amount: 45000, currency: "AED" },
    ],
  });
  assert.throws(
    () =>
      run(paid, "receipt.refund", {
        id: paid.events[0].id,
        amount: 12000,
        legs: [
          { studentId: "student", courseId: "c", amount: 6000, currency: "AED" },
          { studentId: "student", courseId: "other", amount: 6000, currency: "AED" },
        ],
      }),
    /allocated money/,
  );
});

test("Moving enrollment needs no chain or manual credit event and preserves charges", () => {
  let s = pay(fixture(), 50000);
  s = run(s, "course.clone", { id: "other", name: "Next cohort", start: "2026-09-14" });
  s = run(s, "course.status", { status: "active" }, "other");
  s = run(s, "enrollment.transfer", {
    studentId: "student",
    from: "2026-09-14",
    toCourseId: "other",
    amount: 0,
    currency: "AED",
  });
  const accounts = balances(s, now);
  assert.equal(s.events.length, 1);
  assert.equal(
    accounts.reduce((n, a) => n + a.allocated + a.credit, 0),
    50000,
  );
  assert.equal(accounts.find((a) => a.courseId === "other")!.allocated, 40000);
});

test("Visible accounts use the complete wallet without exposing a hidden course", async () => {
  const { visibleCourseBalances } = await import("./access.ts");
  const s = pay(twoCourseWallet(), 50000);
  s.courses.push({ ...s.courses[0], id: "hidden", status: "draft" });
  s.events.push({
    ...s.events[0],
    id: "hidden-payment",
    amount: 15000,
    legs: [{ studentId: "student", courseId: "hidden", amount: 15000, currency: "AED" }],
  });
  const rows = visibleCourseBalances(s, "student", "student", now);
  assert.equal(
    rows.some((a) => a.courseId === "hidden"),
    false,
  );
  assert.equal(rows.find((a) => a.courseId === "other")!.allocated, 25000);
  assert.ok(rows.every((a) => a.sharedAccountFunds === 65000));
  assert.deepEqual(visibleCourseBalances(s, "teacher", "teacher", now), []);
});

test("Shared allocation follows lesson instants across course timezones", () => {
  const s = pay(twoCourseWallet(), 10000);
  const other = s.obligations.find((o) => o.courseId === "other")!;
  const otherSession = s.sessions.find((l) => other.sessionIds.includes(l.id))!;
  other.date = "2026-09-07";
  otherSession.startsAt = "2026-09-06T23:00:00.000Z";
  assert.equal(balances(s, now).find((a) => a.courseId === "other")!.allocated, 10000);
  assert.equal(account(s).allocated, 0);
});

test("A midmonth move preserves each course fee; chaining must not silently waive tuition", () => {
  let s = pay(subscription(), 40000);
  s = run(s, "course.clone", { id: "other", name: "Next monthly cohort", start: "2026-09-14" });
  s = run(s, "course.status", { status: "active" }, "other");
  s = run(s, "enrollment.transfer", {
    studentId: "student",
    from: "2026-09-14",
    toCourseId: "other",
    amount: 0,
    currency: "AED",
  });
  const september = s.obligations.filter(
    (o) => o.active && o.basis === "month" && o.billingPeriod?.from === "2026-09-01",
  );
  assert.equal(september.length, 2);
  assert.equal(
    september.reduce((sum, o) => sum + o.amount + o.adjustment, 0),
    20000,
  );
  assert.equal(
    balances(s, now).reduce((sum, a) => sum + a.allocated + a.credit, 0),
    40000,
  );
});

test("Legacy timetable and lesson zones become the cohort zone without moving bookings or money", () => {
  const state = fixture();
  state.courses[0].timezone = "Asia/Shanghai";
  state.plans[0].timezone = "Asia/Dubai";
  state.plans[0].time = "16:00";
  state.plans[0].displayTimezone = "Asia/Shanghai";
  state.sessions.forEach((l) => {
    l.timezone = "Asia/Dubai";
  });
  const booked = state.sessions.map((l) => [l.id, l.startsAt]);
  const money = structuredClone([state.obligations, state.events, state.earnings]);
  normalizeCohortTimezones(state, now);
  assert.equal(state.plans[0].time, "20:00");
  assert.equal(state.plans[0].timezone, "Asia/Shanghai");
  assert.equal(state.plans[0].displayTimezone, undefined);
  assert.ok(state.sessions.every((l) => l.timezone === "Asia/Shanghai"));
  assert.deepEqual(
    state.sessions.map((l) => [l.id, l.startsAt]),
    booked,
  );
  assert.deepEqual([state.obligations, state.events, state.earnings], money);
  const renewed = run(state, "renew");
  assert.deepEqual(
    renewed.sessions.map((l) => [l.id, l.startsAt]),
    booked,
  );
});

test("Timezone conversion keeps bookings outside the converted calendar boundary", () => {
  const state = fixture();
  const booked = active(state).map((l) => [l.id, l.startsAt]);
  const converted = run(state, "course.timezone", {
    from: "2026-09-07",
    timezone: "Pacific/Kiritimati",
    preserveInstant: true,
  });
  assert.deepEqual(
    active(converted).map((l) => [l.id, l.startsAt]),
    booked,
  );
  assert.equal(active(converted).at(-1)!.date, "2026-09-29");
  assert.equal(active(converted).at(-1)!.exception, true);
  assert.deepEqual(
    active(run(converted, "renew")).map((l) => [l.id, l.startsAt]),
    booked,
  );
});

test("Converted DST bookings remain explicit exceptions in the one cohort timezone", () => {
  const state = fixture();
  state.courses[0].timezone = "America/New_York";
  state.courses[0].start = "2026-10-26";
  state.courses[0].end = "2026-11-09";
  state.plans[0] = {
    ...state.plans[0],
    timezone: "America/New_York",
    from: "2026-10-26",
    anchor: "2026-10-26",
  };
  state.sessions = state.sessions.slice(0, 3).map((l, i) => {
    const date = addDays("2026-10-26", i * 7);
    return {
      ...l,
      id: `weekly/${date}`,
      date,
      anchorDate: date,
      timezone: "America/New_York",
      startsAt: instantFor(`${date}T12:00`, "America/New_York"),
    };
  });
  state.obligations = [];
  state.earnings = [];
  state.courses[0].timezone = "Asia/Shanghai";
  const booked = state.sessions.map((l) => [l.id, l.startsAt]);
  normalizeCohortTimezones(state, now);
  assert.equal(state.plans[0].time, "00:00");
  assert.deepEqual(
    state.sessions.map((l) => [l.id, l.startsAt]),
    booked,
  );
  assert.ok(
    state.sessions
      .slice(1)
      .every(
        (l) =>
          l.exception &&
          l.timezone === "Asia/Shanghai" &&
          localTime(l.startsAt, l.timezone).endsWith("T01:00"),
      ),
  );
  assert.deepEqual(
    active(run(state, "renew")).map((l) => [l.id, l.startsAt]),
    booked,
  );
});

test("Biweekly conversion across Sunday midnight retains the recurrence week", () => {
  const state = fixture();
  state.courses[0].timezone = "Pacific/Kiritimati";
  state.courses[0].start = "2026-09-07";
  state.courses[0].end = "2026-10-05";
  state.plans[0] = {
    ...state.plans[0],
    timezone: "UTC",
    days: [0],
    every: 2,
    anchor: "2026-09-07",
  };
  state.sessions = ["2026-09-13", "2026-09-27"].map((date, i) => ({
    ...state.sessions[i],
    id: `weekly/${date}`,
    date,
    anchorDate: date,
    timezone: "UTC",
    startsAt: instantFor(`${date}T12:00`, "UTC"),
  }));
  state.obligations = [];
  state.earnings = [];
  const booked = state.sessions.map((l) => [l.id, l.startsAt]);
  normalizeCohortTimezones(state, now);
  assert.deepEqual(state.plans[0].days, [1]);
  assert.equal(state.plans[0].anchor, "2026-09-14");
  assert.deepEqual(
    active(run(state, "renew")).map((l) => [l.id, l.startsAt]),
    booked,
  );
});

test("A mixed biweekly rule cannot silently change weekday cadence across midnight", () => {
  const state = fixture();
  state.plans[0].days = [1, 0];
  state.plans[0].every = 2;
  assert.throws(
    () =>
      run(state, "course.timezone", {
        from: "2026-09-07",
        timezone: "Pacific/Kiritimati",
        preserveInstant: true,
      }),
    /separate weekday rules/,
  );
});

test("student prices reject percentage inputs, excess prices and currency/model mismatches", () => {
  const s = fixture();
  const before = structuredClone(s);
  for (const field of ["percentOff", "discountPercent", "fixedOff"]) {
    for (const value of [0, 1000])
      assert.throws(
        () => tuition(s, { from: "2026-09-07", [field]: value }),
        /discounted student price/,
      );
  }
  for (const discountedAmount of [-1, 10001, 8999.5, NaN])
    assert.throws(() => tuition(s, { from: "2026-09-07", studentId: "student", discountedAmount }));
  assert.throws(
    () =>
      tuition(s, {
        from: "2026-09-07",
        studentId: "student",
        discountedAmount: 9000,
        currency: "USD",
      }),
    /cohort currency/,
  );
  assert.throws(
    () =>
      tuition(s, {
        from: "2026-09-07",
        studentId: "student",
        discountedAmount: 9000,
        basis: "hour",
      }),
    /purchase model/,
  );
  assert.deepEqual(s, before);
});

test("cohort discounts replace legacy personal prices and include inheriting and future students", () => {
  let s = fixture();
  s.terms.push({
    ...s.terms[0],
    id: "legacy",
    studentId: "student",
    amount: 8000,
    percentOff: 1250,
  });
  s = run(s, "enrollment.set", { studentId: "inheriting", from: "2026-09-07" });
  s = tuition(s, { from: "2026-09-14", amount: 9000, discountedAmount: 8000 });
  for (const studentId of ["student", "inheriting"]) {
    const charges = s.obligations.filter((o) => o.active && o.studentId === studentId);
    assert.equal(
      charges.find((o) => o.date === "2026-09-07")?.amount,
      studentId === "student" ? 7000 : 10000,
    );
    assert.ok(charges.filter((o) => o.date >= "2026-09-14").every((o) => o.amount === 8000));
  }
  s = run(s, "enrollment.set", { studentId: "new", from: "2026-09-21" });
  assert.ok(
    s.obligations.filter((o) => o.active && o.studentId === "new").every((o) => o.amount === 8000),
  );
});

test("a bounded subject discount preserves other subjects, other cohorts and later personal prices", () => {
  let s = fixture();
  s = run(s, "plan.set", {
    series: "english",
    subjectId: "english",
    from: "2026-09-07",
    days: [2],
    time: "12:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  s = tuition(s, { from: "2026-09-07", studentId: "student", discountedAmount: 7000 });
  s.courses.push({ ...s.courses[0], id: "other", name: "Other cohort" });
  s.plans.push({ ...s.plans[0], id: "other-plan", series: "other-plan", courseId: "other" });
  s.enrollments.push({ ...s.enrollments[0], id: "other-enrollment", courseId: "other" });
  s.terms.push({ ...s.terms[0], id: "other-tuition", courseId: "other" });
  s = run(s, "renew");
  const otherBefore = s.obligations.filter((o) => o.courseId === "other");
  s = tuition(s, {
    from: "2026-09-14",
    until: "2026-09-21",
    subjectId: "math",
    amount: 9000,
    discountedAmount: 8000,
  });
  const charges = s.obligations.filter((o) => o.active && o.courseId === "c");
  assert.equal(charges.find((o) => o.date === "2026-09-14")?.amount, 8000);
  assert.ok(charges.filter((o) => o.date !== "2026-09-14").every((o) => o.amount === 7000));
  assert.deepEqual(
    s.obligations.filter((o) => o.courseId === "other"),
    otherBefore,
  );
});

test("whole-cohort discounts replace subject overrides including funded purchases", () => {
  let s = fixture();
  s = tuition(s, {
    from: "2026-09-07",
    studentId: "student",
    subjectId: "math",
    discountedAmount: 7000,
  });
  s = pay(s, 7000);
  const funded = structuredClone(s.obligations.find((o) => o.active && o.committed)!);
  s = tuition(s, { from: "2026-09-07", amount: 9000, discountedAmount: 8000 });
  assert.equal(s.obligations.find((o) => o.id === funded.id)!.amount, 8000);
  assert.equal(account(s).coverage.find((o) => o.id === funded.id)!.remaining, 1000);
  assert.ok(s.obligations.filter((o) => o.active && !o.committed).every((o) => o.amount === 8000));
});

test("cohort discounts validate amounts, allow free tuition and preserve overrides when omitted", () => {
  let s = fixture();
  s = tuition(s, { from: "2026-09-07", studentId: "student", discountedAmount: 7000 });
  for (const discountedAmount of [-1, 9001, 8999.5, NaN])
    assert.throws(() => tuition(s, { amount: 9000, discountedAmount }));
  s = tuition(s, { from: "2026-09-07", amount: 9000 });
  assert.ok(s.obligations.filter((o) => o.active).every((o) => o.amount === 7000));
  s = tuition(s, { from: "2026-09-14", amount: 9000, discountedAmount: 0 });
  assert.ok(
    s.obligations.filter((o) => o.active && o.date >= "2026-09-14").every((o) => o.amount === 0),
  );
});

test("cohort discounted unit prices work with every purchase model", () => {
  for (const basis of ["lesson", "hour", "course", "package", "month"] as const) {
    let s = fixture();
    s.obligations = [];
    s.terms[0].basis = basis;
    s.terms[0].units = basis === "package" ? 2 : 1;
    s = tuition(s, {
      from: "2026-09-07",
      amount: 9000,
      discountedAmount: 8000,
      basis,
      units: s.terms[0].units,
    });
    const charges = s.obligations.filter((o) => o.active);
    assert.ok(charges.length > 0, basis);
    assert.ok(
      charges.every((o) => o.amount === 8000),
      basis,
    );
  }
});

test("cohort discounts cannot silently convert a personal purchase model", () => {
  let s = fixture();
  s.obligations = [];
  s.terms.push({ ...s.terms[0], id: "hourly-student", studentId: "student", basis: "hour" });
  s = run(s, "renew");
  const before = structuredClone(s);
  assert.throws(() => tuition(s, { amount: 9000, discountedAmount: 8000 }), /explicit conversion/);
  assert.deepEqual(s, before);
});

test("hourly student charges use the exact unit price before duration proration", async () => {
  const { tuitionDiscount } = await import("./domain.ts");
  let s = fixture();
  s.terms[0].basis = "hour";
  for (const obligation of s.obligations) obligation.basis = "hour";
  s = tuition(s, {
    from: "2026-09-07",
    studentId: "student",
    discountedAmount: 8960,
    basis: "hour",
  });
  s = plan(s, { from: "2026-09-07", minutes: 90 });
  assert.equal(tuitionDiscount(s, s.terms.find((t) => t.studentId === "student")!), 10);
  assert.equal(
    s.obligations[0].amount,
    13440,
    "billing does not reconstruct 90 from the rounded 10% label",
  );
});

test("legacy percentage agreements remain billable but cannot be specified in new commands", () => {
  const s = fixture();
  s.terms[0].percentOff = 1250;
  s.terms[0].fixedOff = 100;
  const reloaded = run(s, "course.edit", { level: "B1" });
  assert.equal(reloaded.obligations[0].amount, 8650);
  assert.equal(reloaded.terms[0].percentOff, 1250);
});

test("Teacher cancellation replaces exactly one lesson and preserves course targets", () => {
  for (const endRule of ["date", "sessions", "minutes"] as const) {
    let state = fixture();
    if (endRule !== "date")
      state = run(state, "course.edit", {
        end: null,
        endRule,
        target: endRule === "minutes" ? 240 : 4,
      });
    const lesson = active(state)[0];
    const teacher = { id: "teacher", role: "teacher", active: true };
    const command = cmd("session.cancel", { id: lesson.id });
    const before = structuredClone(state);
    const review = preview(state, [command], teacher, now);
    assert.deepEqual(state, before, "Preview does not mutate the register");
    const next = execute(state, [command], teacher, now, state.revision);
    const cancelled = next.sessions.find((item) => item.id === lesson.id)!;
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.studentCharge, false);
    assert.equal(cancelled.teacherPay, false);
    assert.equal(active(next).length, active(state).length);
    assert.equal(next.sessions.filter((item) => item.predecessors.includes(lesson.id)).length, 1);
    assert.equal(
      active(next).reduce((sum, item) => sum + item.minutes, 0),
      240,
    );
    assert.equal(review.lessons.length, 2);
    const refreshed = run(next, "renew", {});
    assert.deepEqual(
      refreshed.sessions,
      next.sessions,
      "Refresh does not duplicate the replacement",
    );
    assert.deepEqual(execute(next, [command], teacher, now, next.revision), next);
  }
});

test("Teacher date changes keep lesson identity, attendance, duration and other dates", () => {
  const state = pay(fixture());
  const lesson = active(state)[0];
  lesson.attendance = { student: { status: "late", charge: true } };
  const teacher = { id: "teacher", role: "teacher", active: true };
  const command = cmd("session.reschedule", { id: lesson.id, date: "2026-09-08", time: "15:30" });
  const review = preview(state, [command], teacher, now);
  const next = execute(state, [command], teacher, now, state.revision);
  const moved = next.sessions.find((item) => item.id === lesson.id)!;
  assert.equal(moved.startsAt, "2026-09-08T15:30:00.000Z");
  assert.equal(moved.minutes, lesson.minutes);
  assert.deepEqual(moved.teachers, lesson.teachers);
  assert.deepEqual(moved.attendance, lesson.attendance);
  assert.equal(moved.status, lesson.status);
  assert.deepEqual(
    next.sessions.filter((item) => item.id !== lesson.id),
    state.sessions.filter((item) => item.id !== lesson.id),
  );
  assert.deepEqual(next.events, state.events);
  assert.ok(next.obligations.some((item) => item.sessionIds.includes(lesson.id)));
  assert.equal(review.lessons.length, 1);
  assert.equal(review.lessons[0].before?.startsAt, lesson.startsAt);
  assert.deepEqual(run(next, "renew", {}).sessions, next.sessions);
});

test("Lesson changes enforce assigned teachers, narrow inputs, future dates and closed periods", () => {
  const state = fixture();
  const lesson = active(state)[0];
  const teacher = { id: "teacher", role: "teacher", active: true };
  for (const type of ["session.cancel", "session.reschedule"]) {
    const command = cmd(type, {
      id: lesson.id,
      ...(type === "session.reschedule" ? { date: "2026-09-08", time: "15:30" } : {}),
    });
    assert.throws(
      () => execute(state, [command], { ...teacher, id: "stranger" }, now, state.revision),
      /administrator/,
    );
    assert.throws(
      () =>
        execute(
          state,
          [{ ...command, data: { ...command.data, teacherPay: true } }],
          teacher,
          now,
          state.revision,
        ),
      /administrator/,
    );
    const closed = run(state, "period.close", { date: "2026-09-07" });
    assert.throws(
      () =>
        execute(
          closed,
          [{ ...command, data: { ...command.data, historical: true } }],
          teacher,
          now,
          closed.revision,
        ),
      /closed/,
    );
  }
  for (const data of [
    { date: "2026-08-31", time: "15:30" },
    { date: "2026-09-07", time: "12:00" },
    { date: "2026-10-01", time: "12:00" },
    { date: "2026-09-08", time: "25:00" },
    { date: "2026-09-14", time: "12:00" },
  ]) {
    assert.throws(() =>
      execute(
        state,
        [cmd("session.reschedule", { id: lesson.id, ...data })],
        teacher,
        now,
        state.revision,
      ),
    );
  }
  const cancelled = execute(
    state,
    [cmd("session.cancel", { id: lesson.id })],
    teacher,
    now,
    state.revision,
  );
  assert.throws(
    () =>
      execute(
        cancelled,
        [cmd("session.reschedule", { id: lesson.id, date: "2026-09-08", time: "15:30" })],
        teacher,
        now,
        cancelled.revision,
      ),
    /cancelled/,
  );
});

test("Historical lesson changes retain attendance and use the cohort timezone", () => {
  const state = run(fixture(), "course.timezone", {
    from: "2026-09-07",
    timezone: "Asia/Dubai",
    preserveInstant: true,
  });
  const lesson = active(state)[0];
  lesson.status = "delivered";
  lesson.attendance = { student: { status: "present", charge: true } };
  const teacher = { id: "teacher", role: "teacher", active: true };
  const at = "2026-09-08T00:00:00.000Z";
  for (const type of ["session.cancel", "session.reschedule"]) {
    const command = cmd(type, {
      id: lesson.id,
      historical: true,
      ...(type === "session.reschedule" ? { date: "2026-09-09", time: "16:30" } : {}),
    });
    const next = execute(state, [command], teacher, at, state.revision);
    const changed = next.sessions.find((item) => item.id === lesson.id)!;
    assert.deepEqual(changed.attendance, lesson.attendance);
    if (type === "session.reschedule") assert.equal(changed.startsAt, "2026-09-09T12:30:00.000Z");
    assert.equal(next.sessions.length, state.sessions.length + (type === "session.cancel" ? 1 : 0));
  }
});

test("dated tuition edits update delivered and covered lessons from the inclusive cohort date", () => {
  let s = fixture();
  s = run(s, "enrollment.set", { studentId: "other-student", from: "2026-09-07" });
  s = pay(s, 25000);
  const at = "2026-09-23T00:00:00.000Z";
  s = run(
    s,
    "session.outcome",
    {
      id: s.sessions.find((l) => l.date === "2026-09-14")!.id,
      status: "delivered",
      historical: true,
    },
    "c",
    at,
  );
  const earlier = structuredClone(s.obligations.filter((o) => o.date < "2026-09-14"));
  const others = structuredClone(s.obligations.filter((o) => o.studentId === "other-student"));
  const receipts = structuredClone(s.events);
  const earnings = structuredClone(s.earnings);
  const change = cmd("tuition.set", {
    from: "2026-09-14",
    until: "2026-09-28",
    studentId: "student",
    amount: 10000,
    discountedAmount: 6000,
    currency: "AED",
    historical: true,
  });
  const review = preview(s, [change], actor, at);
  assert.equal(review.after.find((a) => a.studentId === "student")!.outstanding, 7000);
  s = execute(s, [change], actor, at, s.revision);
  assert.deepEqual(
    s.obligations.filter((o) => o.date < "2026-09-14"),
    earlier,
  );
  assert.deepEqual(
    s.obligations.filter((o) => o.studentId === "other-student"),
    others,
  );
  const charges = s.obligations.filter((o) => o.studentId === "student");
  assert.deepEqual(
    charges.map((o) => o.amount),
    [10000, 6000, 6000, 10000],
  );
  assert.deepEqual(s.events, receipts);
  assert.deepEqual(s.earnings, earnings);
  assert.equal(balances(s, at).find((a) => a.studentId === "student")!.paidThrough, "2026-09-21");
  assert.deepEqual(run(s, "renew", {}, "c", at).obligations, s.obligations);
  assert.deepEqual(execute(s, [change], actor, at, s.revision), s);
});

test("a price effective November 14 updates a covered November 15 lesson", () => {
  let s = fixture();
  s = run(s, "session.add", {
    date: "2026-11-15",
    time: "12:00",
    minutes: 60,
    subjectId: "math",
    teachers: [],
  });
  s = pay(s, 100000);
  const before = structuredClone(s.obligations.filter((o) => o.date < "2026-11-14"));
  s = tuition(s, { from: "2026-11-14", amount: 12000, discountedAmount: 8000 });
  assert.equal(s.obligations.find((o) => o.date === "2026-11-15")!.amount, 8000);
  assert.deepEqual(
    s.obligations.filter((o) => o.date < "2026-11-14"),
    before,
  );
});

test("closed periods reject explicit covered-price corrections atomically", () => {
  const s = run(pay(fixture(), 50000), "period.close", { date: "2026-09-14" });
  const before = structuredClone(s);
  assert.throws(() => tuition(s, { from: "2026-09-14", amount: 8000 }), /period is closed/i);
  assert.deepEqual(s, before);
});

test("Repeated cancellations keep the exact lesson target across renewal and replacement cancellation", () => {
  let state = run(fixture(), "course.edit", { end: null, endRule: "sessions", target: 4 });
  const teacher = { id: "teacher", role: "teacher", active: true };
  const original = active(state)[0];
  for (let index = 0; index < 3; index++) {
    const lesson = index === 0 ? original : active(state).find((item) => item.predecessors.length)!;
    state = execute(
      state,
      [cmd("session.cancel", { id: lesson.id })],
      teacher,
      now,
      state.revision,
    );
    assert.equal(active(state).length, 4);
    assert.equal(state.sessions.filter((item) => item.predecessors.includes(lesson.id)).length, 1);
    state = run(state, "renew", {});
    assert.equal(active(state).length, 4);
  }
});

test("Cancellation cannot save when no replacement is eligible", () => {
  const state = fixture();
  state.plans[0].until = "2026-09-29";
  const before = structuredClone(state);
  assert.throws(
    () =>
      execute(
        state,
        [cmd("session.cancel", { id: active(state)[0].id })],
        { id: "teacher", role: "teacher", active: true },
        now,
        state.revision,
      ),
    /No replacement/,
  );
  assert.deepEqual(state, before);
});

test("Renewal excludes old cancellations from a fixed lesson target", () => {
  let state = run(fixture(), "course.edit", { end: null, endRule: "sessions", target: 4 });
  const lesson = active(state)[0];
  Object.assign(lesson, {
    status: "cancelled",
    exception: true,
    cancelledWithoutReplacement: true,
    studentCharge: false,
    teacherPay: false,
  });
  state = run(state, "renew", {});
  assert.equal(active(state).length, 4);
  assert.equal(state.courses[0].target, 4);
});

test("Replacement preserves a partial final lesson in a teaching-minutes course", () => {
  let state = run(fixture(), "course.edit", { end: null, endRule: "minutes", target: 195 });
  const lesson = active(state).find((item) => item.minutes === 15)!;
  state = execute(
    state,
    [cmd("session.cancel", { id: lesson.id })],
    { id: "teacher", role: "teacher", active: true },
    now,
    state.revision,
  );
  assert.equal(
    active(state).reduce((sum, item) => sum + item.minutes, 0),
    195,
  );
  assert.equal(active(state).find((item) => item.predecessors.includes(lesson.id))!.minutes, 15);
});

test("Attendance cancellation restores prepaid balance and negates teacher earnings without double charging", () => {
  const at = "2026-09-08T00:00:00.000Z";
  const teacher = { id: "teacher", role: "teacher", active: true };
  for (const type of ["session.cancel", "session.cancel_replace"]) {
    for (const outcome of ["planned", "delivered", "paid"] as const) {
      let state = pay(fixture(), 40000);
      const id = state.sessions[0].id;
      const earningId = state.earnings.find((earning) => earning.sessionId === id)!.id;
      if (outcome !== "planned")
        state = run(
          state,
          "session.outcome",
          { id, status: "delivered", historical: true },
          "c",
          at,
        );
      if (outcome === "paid") {
        state = run(state, "earning.approve", { id: earningId }, "c", at);
        state = run(state, "earning.pay", { id: earningId, amount: 5000 }, "c", at);
      }
      assert.equal(account(state).accountFunds, outcome === "planned" ? 40000 : 30000);
      const command = cmd(type, { id, historical: true });
      const next = execute(state, [command], teacher, at, state.revision);
      const cancelled = next.sessions.find((lesson) => lesson.id === id)!;
      const replacement = next.sessions.find((lesson) => lesson.predecessors.includes(id))!;
      assert.equal(cancelled.studentCharge, false);
      assert.equal(cancelled.teacherPay, false);
      assert.equal(
        account(next).accountFunds,
        40000,
        "Cancelled delivery no longer consumes prepaid funds",
      );
      assert.equal(account(next).sharedAccountFunds, 40000);
      assert.equal(
        total(next),
        40000,
        "The replacement carries the purchase without a second charge",
      );
      assert.equal(account(next).outstanding, 0);
      assert.deepEqual(next.events, state.events, "Receipts and payment history remain intact");
      const earning = next.earnings.find((item) => item.id === earningId)!;
      assert.equal(
        earning.amount + earning.adjustment,
        0,
        "Cancelled lesson has zero net teacher earnings",
      );
      assert.equal(
        earning.paid,
        outcome === "paid" ? 5000 : 0,
        "An actual payout remains recorded for recovery",
      );
      assert.equal(
        next.earnings.find((item) => item.sessionId === replacement.id)!.committed,
        false,
      );
      const refreshed = run(next, "renew", {}, "c", at);
      assert.equal(account(refreshed).accountFunds, 40000);
      assert.equal(
        refreshed.earnings.find((item) => item.id === earningId)!.amount +
          refreshed.earnings.find((item) => item.id === earningId)!.adjustment,
        0,
      );
      assert.deepEqual(execute(next, [command], teacher, at, next.revision), next);
    }
  }
});

test("recovered teacher advances can be advanced again when earnings are restored", () => {
  let state = fixture();
  const earningId = state.earnings[0].id;
  const full = state.earnings[0].amount;
  state = run(state, "earning.advance", { id: earningId, amount: full });
  state = run(state, "earning.adjust", { id: earningId, amount: -4000 });
  state = run(state, "earning.recover", { id: earningId, amount: 4000 });
  state = run(state, "earning.adjust", { id: earningId, amount: 4000 });
  state = run(state, "earning.advance", { id: earningId, amount: 4000 });
  const earning = state.earnings.find((item) => item.id === earningId)!;
  assert.equal(earning.paid - (earning.recovered ?? 0), full);
});

test("Cohort timezone change with followNewTimezone updates future regular lessons for DST while keeping history and manual exceptions", () => {
  let s = emptyState();
  s = run(
    s,
    "course.create",
    {
      id: "c",
      name: "German B1",
      start: "2026-09-01",
      end: "2026-11-17",
      timezone: "Asia/Dubai",
      subjects: [{ id: "sub", name: "German" }],
    },
    "",
  );
  s = run(s, "course.status", { status: "active" });
  s = run(s, "plan.set", {
    series: "weekly",
    subjectId: "sub",
    from: "2026-09-01",
    days: [2],
    time: "18:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  // Reschedule one future November lesson manually before switching timezone.
  const nov10 = s.sessions.find((l) => l.date === "2026-11-10")!;
  s = run(
    s,
    "session.edit",
    { id: nov10.id, date: "2026-11-12", time: "19:30" },
    "c",
    "2026-10-01T00:00:00.000Z",
  );
  const manualInstant = s.sessions.find((l) => l.id === nov10.id)!.startsAt;
  const pastLesson = s.sessions.find((l) => l.date === "2026-09-08")!;
  const beforeIds = s.sessions.map((l) => l.id);

  // Switch from Asia/Dubai (no DST) to Europe/Berlin (falls back on Oct 25) starting Oct 1.
  const switched = run(
    s,
    "course.timezone",
    {
      from: "2026-10-01",
      timezone: "Europe/Berlin",
      preserveInstant: true,
      followNewTimezone: true,
    },
    "c",
    "2026-10-01T00:00:00.000Z",
  );

  assert.equal(switched.courses[0].timezone, "Europe/Berlin");
  assert.deepEqual(
    switched.sessions.map((l) => l.id),
    beforeIds,
  );
  // Past lesson retains its exact UTC timestamp.
  assert.equal(
    switched.sessions.find((l) => l.id === pastLesson.id)!.startsAt,
    pastLesson.startsAt,
  );
  // Pre-DST regular lesson (Oct 6): 16:00 CEST = 14:00Z.
  const oct6 = switched.sessions.find((l) => l.date === "2026-10-06")!;
  assert.equal(oct6.exception, false);
  assert.equal(localTime(oct6.startsAt, "Europe/Berlin"), "2026-10-06T16:00");
  assert.equal(oct6.startsAt, "2026-10-06T14:00:00.000Z");
  // Post-DST regular lessons (Oct 27, Nov 3, Nov 17): stay at 16:00 CET = 15:00Z (not frozen at 15:00 Berlin!).
  for (const day of ["2026-10-27", "2026-11-03", "2026-11-17"]) {
    const lesson = switched.sessions.find((l) => l.date === day)!;
    assert.equal(lesson.exception, false);
    assert.equal(localTime(lesson.startsAt, "Europe/Berlin"), `${day}T16:00`);
    assert.equal(lesson.startsAt, `${day}T15:00:00.000Z`);
  }
  // Manual exception keeps its exact booked UTC timestamp untouched.
  const keptManual = switched.sessions.find((l) => l.id === nov10.id)!;
  assert.equal(keptManual.exception, true);
  assert.equal(keptManual.startsAt, manualInstant);
  // Renewal remains idempotent.
  assert.deepEqual(
    run(switched, "renew", {}, "c", "2026-10-01T00:00:00.000Z").sessions,
    switched.sessions,
  );
});

test("Recurring generation resolves DST spring-forward gaps and fall-back repeats without crashing", () => {
  // Spring-forward gap: 02:30 in America/New_York on 2026-03-08 shifts forward to 03:30 EDT.
  assert.equal(
    instantForRecurring("2026-03-08T02:30", "America/New_York"),
    "2026-03-08T07:30:00.000Z",
  );
  assert.equal(
    localTime(instantForRecurring("2026-03-08T02:30", "America/New_York"), "America/New_York"),
    "2026-03-08T03:30",
  );
  // Fall-back repeat: 01:30 in America/New_York on 2026-11-01 picks the first (EDT) occurrence.
  assert.equal(
    instantForRecurring("2026-11-01T01:30", "America/New_York"),
    "2026-11-01T05:30:00.000Z",
  );
  // Manual instantFor remains strict for human one-off inputs.
  assert.throws(() => instantFor("2026-03-08T02:30", "America/New_York"), /does not exist/);
  assert.throws(() => instantFor("2026-11-01T01:30", "America/New_York"), /twice/);

  // Active recurring plans crossing both transitions generate cleanly without blocking saves.
  let s = emptyState();
  s = run(
    s,
    "course.create",
    {
      id: "c",
      name: "Night cohort",
      start: "2026-03-01",
      end: "2026-11-08",
      timezone: "America/New_York",
      subjects: [{ id: "sub", name: "English" }],
    },
    "",
    "2026-02-01T00:00:00.000Z",
  );
  s = run(s, "course.status", { status: "active" }, "c", "2026-02-01T00:00:00.000Z");
  s = run(
    s,
    "plan.set",
    {
      series: "spring-gap",
      subjectId: "sub",
      from: "2026-03-01",
      until: "2026-03-16",
      days: [0],
      time: "02:30",
      minutes: 60,
      teachers: ["teacher"],
    },
    "c",
    "2026-02-01T00:00:00.000Z",
  );
  s = run(
    s,
    "plan.set",
    {
      series: "fall-repeat",
      subjectId: "sub",
      from: "2026-10-25",
      until: "2026-11-09",
      days: [0],
      time: "01:30",
      minutes: 60,
      teachers: ["teacher"],
    },
    "c",
    "2026-02-01T00:00:00.000Z",
  );
  const gapLesson = s.sessions.find((l) => l.anchorDate === "2026-03-08")!;
  assert.equal(gapLesson.startsAt, "2026-03-08T07:30:00.000Z");
  const repeatLesson = s.sessions.find((l) => l.anchorDate === "2026-11-01")!;
  assert.equal(repeatLesson.startsAt, "2026-11-01T05:30:00.000Z");
});
