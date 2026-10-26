import test from "node:test";
import assert from "node:assert/strict";
import { cohortPaymentCurrency, emptyState, type State } from "./domain.ts";

function fixture() {
  const state = emptyState();
  state.courses = [{ id: "cohort", start: "2026-10-20" }] as State["courses"];
  state.terms = [
    {
      id: "initial",
      courseId: "cohort",
      from: "2026-10-20",
      until: "2026-11-01",
      currency: "CNY",
      studentId: null,
      subjectId: null,
    },
    {
      id: "later",
      courseId: "cohort",
      from: "2026-11-01",
      until: "2026-12-01",
      currency: "EUR",
      studentId: null,
      subjectId: null,
    },
    {
      id: "private",
      courseId: "cohort",
      from: "2026-10-20",
      until: null,
      currency: "USD",
      studentId: "student",
      subjectId: null,
    },
    {
      id: "subject",
      courseId: "cohort",
      from: "2026-10-20",
      until: null,
      currency: "GBP",
      studentId: null,
      subjectId: "subject",
    },
    {
      id: "retired",
      courseId: "cohort",
      from: "2026-10-20",
      until: null,
      currency: "JPY",
      studentId: null,
      subjectId: null,
      retired: true,
    },
    {
      id: "other",
      courseId: "other",
      from: "2026-10-20",
      until: null,
      currency: "KWD",
      studentId: null,
      subjectId: null,
    },
  ] as State["terms"];
  return state;
}

test("payments use the cohort default before its start and ignore private and subject prices", () => {
  const state = fixture();
  assert.equal(cohortPaymentCurrency(state, "cohort", "2026-10-15"), "CNY");
  assert.equal(cohortPaymentCurrency(state, "cohort", "2026-10-25"), "CNY");
});

test("payments follow effective currency changes and retain the final currency after closure", () => {
  const state = fixture();
  assert.equal(cohortPaymentCurrency(state, "cohort", "2026-11-01"), "EUR");
  assert.equal(cohortPaymentCurrency(state, "cohort", "2026-12-15"), "EUR");
});

test("unpriced cohorts retain the existing AED fallback", () => {
  assert.equal(cohortPaymentCurrency(emptyState(), "missing", "2026-10-15"), "AED");
});

function receipt(
  id: string,
  date: string,
  amount: number,
  currency = "CNY",
  studentId = "student",
  courseId = "cohort",
): State["events"][number] {
  return {
    id,
    date,
    amount,
    currency,
    kind: "receipt",
    status: "settled",
    payer: studentId,
    reference: id,
    source: null,
    reason: "",
    legs: [{ courseId, studentId, amount, currency }],
  };
}

import { latestPaymentDefaults, paymentDefaults, sharedPaymentDefaults } from "./payment.ts";

test("payment defaults select the latest settled receipt for the selected student and cohort", () => {
  const state = fixture();
  state.events = [
    receipt("latest", "2026-10-24", 2550, "EUR"),
    receipt("old", "2026-10-21", 1000),
    receipt("other-student", "2026-10-25", 5000, "USD", "other"),
    receipt("other-cohort", "2026-10-25", 5000, "USD", "student", "other"),
    { ...receipt("pending", "2026-10-25", 5000), status: "pending" },
    { ...receipt("failed", "2026-10-25", 5000), status: "failed" },
    { ...receipt("refund", "2026-10-25", -1000), kind: "refund" },
    receipt("future", "2026-10-26", 9999),
  ];
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", "student"), {
    amount: "25.5",
    currency: "EUR",
  });
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", "other"), {
    amount: "50",
    currency: "USD",
  });
  for (const student of ["", "new"])
    assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", student), {
      amount: "",
      currency: "CNY",
    });
});

test("an explicit account currency uses its matching history without relabeling another currency's amount", () => {
  const state = fixture();
  state.events = [receipt("cny", "2026-10-21", 1000), receipt("eur", "2026-10-24", 2550, "EUR")];
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", "student", " cny "), {
    amount: "10",
    currency: "CNY",
  });
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", "student", "GBP"), {
    amount: "",
    currency: "GBP",
  });
});

test("shared receipts default individual payments to the student's allocation and shared payments to the total", () => {
  const state = fixture();
  const shared = receipt("shared", "2026-10-24", 2550, "KWD");
  shared.legs = [
    { courseId: "cohort", studentId: "student", amount: 1234, currency: "KWD" },
    { courseId: "cohort", studentId: "other", amount: 1316, currency: "KWD" },
  ];
  state.events = [shared, receipt("direct", "2026-10-25", 9999)];
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-24", "student"), {
    amount: "1.234",
    currency: "KWD",
  });
  assert.deepEqual(sharedPaymentDefaults(state, "cohort", "2026-10-25"), {
    amount: "2.55",
    currency: "KWD",
  });
});

test("same-day receipts use append order and zero-decimal amounts stay exact", () => {
  const state = fixture();
  state.events = [
    receipt("first", "2026-10-24", 123, "JPY"),
    receipt("last", "2026-10-24", 456, "JPY"),
  ];
  assert.deepEqual(paymentDefaults(state, "cohort", "2026-10-25", "student"), {
    amount: "456",
    currency: "JPY",
  });
});

test("legacy payment amounts use the most recent matching currency without minor-unit conversion", () => {
  assert.deepEqual(
    latestPaymentDefaults(
      [
        { amount: 25.5, currency: "CNY", date: "2026-10-24T10:00:00Z" },
        { amount: 75, currency: "CNY", date: "2026-10-24T09:00:00Z" },
        { amount: 99, currency: "EUR", date: "2026-10-25T10:00:00Z" },
      ],
      "CNY",
      "CNY",
    ),
    { amount: "25.5", currency: "CNY" },
  );
});
