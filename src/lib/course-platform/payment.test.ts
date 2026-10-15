import test from "node:test";
import assert from "node:assert/strict";
import { paymentCommand, type PaymentInput } from "./payment.ts";

const course = { id: "cohort", name: "English" };
const input: PaymentInput = {
  studentId: "student",
  amount: "25.50",
  currency: " cny ",
  date: "2026-10-15",
  reference: "  CASH-1  ",
};
const build = (values = input) => paymentCommand("receipt", course, values, "2026-10-15");

test("admin and teacher payment entry share the exact normalized server contract", () => {
  assert.deepEqual(build(), {
    id: "receipt",
    courseId: "cohort",
    type: "receipt.record",
    reason: "receipt.record: English",
    data: {
      studentId: "student",
      amount: 2550,
      currency: "CNY",
      date: "2026-10-15",
      reference: "CASH-1",
      payer: "student",
      status: "settled",
    },
  });
  for (const [currency, amount, expected] of [
    ["JPY", "25", 25],
    ["KWD", "25.123", 25123],
  ] as const)
    assert.equal(build({ ...input, currency, amount }).data.amount, expected);
});

test("invalid payments are rejected before sending a request, without rounding amounts", () => {
  for (const change of [
    { amount: "0" },
    { amount: "-1" },
    { amount: "25.501" },
    { amount: "1.5", currency: "JPY" },
    { amount: "1e2" },
    { amount: "9007199254740992" },
    { currency: "BAD" },
    { date: "2026-10-16" },
    { date: "2026-02-30" },
    { studentId: "" },
    { reference: " " },
  ])
    assert.throws(() => build({ ...input, ...change }));
});
