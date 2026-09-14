import assert from "node:assert/strict";
import { emptyState, execute, balances, addDays } from "../src/lib/course-platform/domain.ts";
let seed = 294177;
const random = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % n;
};
const actor = { id: "admin", role: "admin", active: true },
  now = "2026-09-01T00:00:00.000Z";
let nextId = 0,
  accepted = 0,
  rejected = 0;
const command = (type, data = {}, courseId = "course") => ({
  id: `stress-${++nextId}`,
  type,
  data,
  courseId,
  reason: "Implementation sequence test",
});
for (let sequence = 0; sequence < 50; sequence++) {
  const setup = [
    command("course.create", {
      id: "course",
      name: "Sequence test",
      start: "2026-09-07",
      end: "2026-10-26",
      subjects: [{ id: "subject", name: "Subject" }],
    }),
    command("plan.set", {
      series: "weekly",
      subjectId: "subject",
      from: "2026-09-07",
      days: [1],
      time: "12:00",
      minutes: 60,
      teachers: ["teacher"],
    }),
    command("enrollment.set", { studentId: "student", from: "2026-09-07" }),
    command("tuition.set", { from: "2026-09-07", amount: 10000, currency: "AED" }),
    command("rate.set", {
      teacherId: "teacher",
      from: "2026-09-07",
      amount: 5000,
      currency: "USD",
    }),
    command("course.status", { status: "active" }),
  ];
  setup[0].courseId = undefined;
  let state = execute(emptyState(), setup, actor, now, 0);
  for (let step = 0; step < 100; step++) {
    const lesson = state.sessions[random(state.sessions.length)],
      currency = ["AED", "USD", "GBP"][random(3)],
      day = addDays("2026-09-07", random(50));
    const receipt = state.events.filter((e) => e.kind === "receipt" && e.status === "settled")[0];
    const operation = random(10);
    const c =
      operation === 0
        ? command("receipt.record", {
            studentId: "student",
            amount: 1 + random(10000),
            currency,
            date: "2026-09-01",
          })
        : operation === 1
          ? command("tuition.set", { from: day, amount: random(20000), currency })
          : operation === 2
            ? command("session.edit", { id: lesson.id, date: day, time: "12:00" })
            : operation === 3
              ? command("session.outcome", {
                  id: lesson.id,
                  status: random(2) ? "planned" : "cancelled",
                  studentCharge: false,
                  teacherPay: false,
                })
              : operation === 4
                ? command("tuition.scope", {
                    studentId: "student",
                    from: day,
                    count: 1 + random(3),
                    amount: random(10000),
                    currency,
                  })
                : operation === 5 && receipt
                  ? command("receipt.refund", { id: receipt.id, amount: 1 + random(1000) })
                  : operation === 6
                    ? command("plan.set", {
                        series: "weekly",
                        subjectId: "subject",
                        from: day,
                        days: [1 + random(5)],
                        time: "13:00",
                        minutes: 60,
                        teachers: ["teacher"],
                      })
                    : operation === 7
                      ? command("session.attendance", {
                          id: lesson.id,
                          studentId: "student",
                          status: random(2) ? "present" : "excused",
                        })
                      : operation === 8
                        ? command("course.edit", { end: addDays("2026-10-05", random(28)) })
                        : command("renew");
    const before = structuredClone(state);
    try {
      state = execute(state, [c], actor, now, state.revision);
      accepted++;
    } catch (error) {
      rejected++;
      assert.deepEqual(state, before);
      assert.ok(error instanceof Error);
      continue;
    }
    for (const old of before.obligations.filter((o) => o.committed)) {
      const current = state.obligations.find((o) => o.id === old.id);
      assert.ok(current);
      assert.equal(current.amount, old.amount);
      assert.equal(current.currency, old.currency);
    }
    for (const old of before.events.filter((e) => e.status === "settled"))
      assert.deepEqual(
        state.events.find((e) => e.id === old.id),
        old,
      );
    for (const a of balances(state, now)) {
      const charged = state.obligations
        .filter(
          (o) =>
            o.active &&
            o.studentId === a.studentId &&
            o.courseId === a.courseId &&
            o.currency === a.currency,
        )
        .reduce((n, o) => n + o.amount + o.adjustment, 0);
      assert.equal(a.allocated + a.credit, Math.max(0, a.received));
      assert.equal(a.outstanding, charged - a.allocated + Math.max(0, -a.received));
      assert.ok(a.credit >= 0 && a.allocated >= 0 && a.outstanding >= 0);
      assert.ok(a.coverage.every((x) => x.paid <= x.amount && x.paid >= 0));
    }
    assert.equal(new Set(state.sessions.map((l) => l.id)).size, state.sessions.length);
    // A reload and an identical network retry must preserve the exact saved result.
    state = JSON.parse(JSON.stringify(state));
    assert.deepEqual(execute(state, [c], actor, now, 0), state);
  }
}
console.log(
  JSON.stringify(
    {
      sequences: 50,
      attempted: 5000,
      accepted,
      rejectedByValidation: rejected,
      financialConservation: "passed",
      settledHistory: "passed",
      retryAndReload: "passed",
    },
    null,
    2,
  ),
);
