import test from "node:test";
import assert from "node:assert/strict";
import { balances, emptyState, execute, type Command, type State } from "./domain.ts";

const now = "2026-10-17T00:00:00.000Z";
const actor = { id: "admin", role: "admin" as const, active: true };

function fixture() {
  let state = emptyState();
  let sequence = 0;
  const run = (type: string, data: Command["data"]) => {
    state = execute(
      state,
      [
        {
          id: `currency-${++sequence}`,
          type,
          courseId: type === "course.create" ? undefined : "c",
          reason: "Currency acceptance",
          data,
        },
      ],
      actor,
      now,
      state.revision,
    );
    return state;
  };
  run("course.create", {
    id: "c",
    name: "Currency acceptance",
    start: "2026-10-19",
    end: "2026-11-02",
    timezone: "UTC",
    subjects: [{ id: "subject", name: "Subject" }],
  });
  run("plan.set", {
    series: "weekly",
    subjectId: "subject",
    from: "2026-10-19",
    days: [1],
    time: "12:00",
    minutes: 60,
    teachers: ["teacher"],
  });
  run("enrollment.set", { studentId: "student", from: "2026-10-19" });
  return {
    run,
    get state(): State {
      return state;
    },
  };
}

test("RUP tuition, teacher rates, receipts and renewal retain their exact minor-unit amounts", () => {
  const f = fixture();
  f.run("tuition.set", { from: "2026-10-19", amount: 12345, currency: "RUP" });
  f.run("rate.set", {
    teacherId: "teacher",
    from: "2026-10-19",
    amount: 5075,
    currency: "RUP",
    basis: "hour",
  });
  f.run("course.status", { status: "active" });
  const charges = f.state.obligations.filter((o) => o.active);
  assert.ok(charges.length > 0);
  assert.ok(charges.every((o) => o.currency === "RUP" && o.amount === 12345));
  assert.ok(f.state.earnings.length > 0);
  assert.ok(f.state.earnings.every((e) => e.currency === "RUP" && e.amount === 5075));
  f.run("receipt.record", {
    id: "rup-payment",
    studentId: "student",
    amount: 2500,
    currency: "RUP",
    date: "2026-10-17",
    reference: "Synthetic receipt",
  });
  const receipt = f.state.events.find((e) => e.id === "rup-payment")!;
  assert.equal(receipt.currency, "RUP");
  assert.equal(receipt.amount, 2500);
  f.run("renew", {});
  assert.equal(balances(f.state, now).find((a) => a.currency === "RUP")?.received, 2500);
});

test("RUP funds stay separate from RUB and MDL; unknown and malformed currencies fail", () => {
  const f = fixture();
  for (const currency of ["RUP", "RUB", "MDL"])
    f.run("balance.opening", {
      studentId: "student",
      amount: 1000,
      currency,
      provenance: "Synthetic opening credit",
    });
  assert.deepEqual(
    balances(f.state, now)
      .map((a) => a.currency)
      .sort(),
    ["MDL", "RUB", "RUP"],
  );
  for (const currency of ["ZZZ", "RUPP", "rup", ""])
    assert.throws(
      () =>
        f.run("tuition.set", {
          from: "2026-10-19",
          amount: 1000,
          currency,
        }),
      /supported.*currency/,
    );
});
