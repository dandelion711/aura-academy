import test from "node:test";
import assert from "node:assert/strict";
import { formatDisplayDate } from "./date-time.ts";

test("birthdays, coverage and payment calendar dates never move between zones", () => {
  for (const timeZone of ["America/Los_Angeles", "Pacific/Kiritimati", "Asia/Kolkata", "UTC"]) {
    assert.equal(
      formatDisplayDate("2026-10-06", "en-GB", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
      "06/10/2026",
    );
  }
});

test("payment timestamps convert to the viewer's date across midnight", () => {
  const instant = "2026-10-06T00:30:00+04:00";
  const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  assert.equal(
    formatDisplayDate(instant, "en-GB", { ...options, timeZone: "America/Los_Angeles" }),
    "05/10/2026",
  );
  assert.equal(
    formatDisplayDate(instant, "en-GB", { ...options, timeZone: "Asia/Tokyo" }),
    "06/10/2026",
  );
  assert.equal(formatDisplayDate("invalid", "en-GB"), "Not set");
});
