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
