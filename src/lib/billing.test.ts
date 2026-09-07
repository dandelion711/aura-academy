import { test } from "node:test";
import assert from "node:assert/strict";
import { billingStatus, schoolDate } from "./billing.ts";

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
