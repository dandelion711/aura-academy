import { test } from "node:test";
import assert from "node:assert/strict";
import {
  billingStatus,
  schoolDate,
  mapBillingAccount,
  coverageSummary,
  type LessonCoverage,
} from "./billing.ts";

test("billing uses the Dubai calendar across the UTC midnight boundary", () => {
  const now = new Date("2026-09-06T20:01:00Z");
  assert.equal(schoolDate(now), "2026-09-07");
  assert.equal(billingStatus("2026-09-06", now), "overdue");
});

test("coverage remains valid through the end of its calendar date", () => {
  assert.equal(billingStatus("2026-09-06", new Date("2026-09-06T19:59:59Z")), "due_soon");
  assert.equal(billingStatus("2026-09-06", new Date("2026-09-06T20:00:00Z")), "overdue");
});

test("seven-day boundary is inclusive and independent of browser timezone", () => {
  const now = new Date("2026-09-06T05:00:00Z");
  assert.equal(billingStatus("2026-09-13", now), "due_soon");
  assert.equal(billingStatus("2026-09-14", now), "current");
});

test("missing and invalid dates stay unset rather than overdue", () => {
  for (const value of [null, undefined, "", "Not set", "2026-02-30", "2026-13-01"]) {
    assert.equal(billingStatus(value), "not_set");
  }
});

test("admin reload reads a one-to-one billing object without zeroing saved prices", () => {
  const account = {
    default_lesson_price: 100,
    discounted_lesson_price: 75,
    discount_percent: 25,
    currency: "AED",
    paid_through: "2026-10-05",
    opening_paid_through: "2026-09-01",
  };
  const loaded = mapBillingAccount("student", account);
  assert.equal(loaded.defaultLessonPrice, 100);
  assert.equal(loaded.discountedLessonPrice, 75);
  assert.equal(loaded.paidThrough, "2026-10-05");
  assert.deepEqual(mapBillingAccount("student", [account]), loaded);
  assert.equal(mapBillingAccount("student", null).paidThrough, "");
});

test("summary keeps fractional credit and separates future coverage from money due", () => {
  const lessons: LessonCoverage[] = [
    {
      lessonId: "1",
      className: "A",
      title: "One",
      startsAt: "2026-09-01T09:00:00Z",
      currency: "AED",
      lessonPrice: 10.1,
      amountPaid: 10.1,
      status: "paid",
    },
    {
      lessonId: "2",
      className: "A",
      title: "Two",
      startsAt: "2026-09-02T09:00:00Z",
      currency: "AED",
      lessonPrice: 10.1,
      amountPaid: 5.05,
      status: "partial",
    },
    {
      lessonId: "3",
      className: "A",
      title: "Three",
      startsAt: "2026-10-02T09:00:00Z",
      currency: "AED",
      lessonPrice: 10.1,
      amountPaid: 0,
      status: "unpaid",
    },
  ];
  assert.deepEqual(
    coverageSummary(lessons, [{ amount: 15.15 }], new Date("2026-09-07T00:00:00Z")),
    {
      totalPaid: 15.15,
      credit: 0,
      outstanding: 5.05,
      coveredLessons: 1,
    },
  );
  assert.equal(coverageSummary([], [{ amount: 0.1 }, { amount: 0.2 }]).credit, 0.3);
});
