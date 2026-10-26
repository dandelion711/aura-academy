import assert from "node:assert/strict";
import { test } from "node:test";
import type { AccountSummary } from "./domain.ts";
import { studentBalanceTotals } from "./student-balances.ts";

const account = (overrides: Partial<AccountSummary> = {}): AccountSummary => ({
  courseId: "cohort-a",
  studentId: "student",
  currency: "USD",
  received: 10000,
  allocated: 10000,
  credit: 0,
  accountFunds: 2500,
  outstanding: 0,
  dueNow: 0,
  paidThrough: null,
  nextUnpaid: null,
  status: "current",
  coverage: [],
  ...overrides,
});

test("student balances include prepaid tuition and count shared wallets once per currency", () => {
  assert.deepEqual(
    studentBalanceTotals(
      [
        account({ sharedAccountFunds: 7000 }),
        account({ courseId: "cohort-b", accountFunds: 4500, sharedAccountFunds: 7000 }),
        account({ currency: "JPY", accountFunds: 123, sharedAccountFunds: 123 }),
        account({ currency: "KWD", accountFunds: 1234, sharedAccountFunds: 1234 }),
        account({ currency: "EUR", accountFunds: 0, sharedAccountFunds: 0 }),
        account({ studentId: "other", sharedAccountFunds: 99999 }),
      ],
      "student",
    ),
    [
      { currency: "USD", amount: 7000 },
      { currency: "JPY", amount: 123 },
      { currency: "KWD", amount: 1234 },
      { currency: "EUR", amount: 0 },
    ],
  );
});

test("cohort funds are summed only when no shared total is available", () => {
  const rows = [account(), account({ courseId: "cohort-b", accountFunds: 4500 })];
  assert.deepEqual(studentBalanceTotals(rows, "student"), [{ currency: "USD", amount: 7000 }]);
  for (const mixed of [
    [account({ sharedAccountFunds: 9000 }), ...rows],
    [...rows, account({ sharedAccountFunds: 9000 })],
  ]) {
    assert.deepEqual(studentBalanceTotals(mixed, "student"), [{ currency: "USD", amount: 9000 }]);
  }
  assert.deepEqual(studentBalanceTotals(rows, "unknown"), []);
});
