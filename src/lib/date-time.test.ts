import test from "node:test";
import assert from "node:assert/strict";
import { calendarMonthDays, formatDisplayDate } from "./date-time.ts";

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

test("calendar grids include leap day and adjacent month dates without changing the selection", () => {
  const selected = new Date(2024, 1, 15, 12);
  const original = selected.getTime();
  const days = calendarMonthDays(selected);
  assert.equal(days.length, 42);
  assert.equal(days[0].getDay(), 1);
  assert.equal(days.at(-1)!.getDay(), 0);
  assert.deepEqual([days[0].getFullYear(), days[0].getMonth(), days[0].getDate()], [2024, 0, 29]);
  assert.deepEqual([days.at(-1)!.getMonth(), days.at(-1)!.getDate()], [2, 10]);
  assert.equal(days.filter((day) => day.getMonth() === 1).length, 29);
  assert.equal(selected.getTime(), original);
});

test("calendar grids preserve every local day across spring and autumn clock changes", () => {
  const previous = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    for (const month of [2, 10]) {
      const days = calendarMonthDays(new Date(2026, month, 1));
      for (let index = 1; index < days.length; index++) {
        const next = new Date(days[index - 1]);
        next.setDate(next.getDate() + 1);
        assert.equal(days[index].getTime(), next.getTime());
        assert.equal(days[index].getHours(), 0);
      }
      const elapsedHours = (days.at(-1)!.getTime() - days[0].getTime()) / 3600000;
      assert.notEqual(
        elapsedHours,
        41 * 24,
        "a calendar grid follows local days, not 24-hour increments",
      );
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
