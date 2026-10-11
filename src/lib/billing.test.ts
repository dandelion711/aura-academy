import { test } from "node:test";
import assert from "node:assert/strict";
import {
  billingStatus,
  latestCompletedSchoolMonth,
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

test("monthly evaluations target the latest fully completed Dubai month", () => {
  assert.equal(latestCompletedSchoolMonth(new Date("2026-09-30T19:59:59Z")), "2026-08");
  assert.equal(latestCompletedSchoolMonth(new Date("2026-09-30T20:00:00Z")), "2026-09");
  assert.equal(latestCompletedSchoolMonth(new Date("2026-01-15T12:00:00Z")), "2025-12");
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

test("cohort accounts retain their identity, discount, and independent currency", () => {
  const first = mapBillingAccount("student", {
    class_id: "cohort-a",
    class_name: "Morning cohort",
    default_lesson_price: 100,
    discounted_lesson_price: 80,
    discount_percent: 20,
    currency: "AED",
    paid_through: "2099-01-29",
  });
  const second = mapBillingAccount("student", {
    class_id: "cohort-b",
    class_name: "Evening cohort",
    default_lesson_price: 60,
    discounted_lesson_price: 50,
    discount_percent: 17,
    currency: "USD",
    paid_through: null,
  });
  assert.equal(first.classId, "cohort-a");
  assert.equal(first.className, "Morning cohort");
  assert.equal(first.discountedLessonPrice, 80);
  assert.equal(second.classId, "cohort-b");
  assert.equal(second.currency, "USD");
  assert.equal(second.paidThrough, "");
});

test("discount percentages use nearest whole numbers without changing the student price", async () => {
  const { discountFromPrices } = await import("./billing.ts");
  for (const [full, student, expected] of [
    [100, 89.6, 10],
    [100, 89.5, 11],
    [100, 89.4, 11],
    [100, 100, 0],
    [100, 0, 100],
    [0, 0, 0],
    [33, 28, 15],
    [200, 179, 11],
  ])
    assert.equal(discountFromPrices(full, student), expected);
  const mapped = mapBillingAccount("student", {
    default_lesson_price: 100,
    discounted_lesson_price: 89.6,
    discount_percent: 11,
    currency: "AED",
    paid_through: null,
  });
  assert.equal(
    mapped.discountPercent,
    10,
    "recompute even before the database rounding migration is applied",
  );
  assert.equal(mapped.discountedLessonPrice, 89.6);
});
