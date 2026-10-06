import assert from "node:assert/strict";
import test from "node:test";
import {
  addCalendarDays,
  localToInstant,
  dateInZone,
  settingsOn,
  scheduleTime,
  nextSlotInstant,
  recentSlotDates,
  slotInstant,
  type ScheduleSeries,
} from "./schedule.ts";

test("preview recurrence is independent of the viewer's zone at a date boundary", () => {
  const slot = { dayOfWeek: 2, startTime: "00:30", timezone: "Asia/Dubai" };
  const now = new Date("2026-10-05T20:00:00Z");
  assert.equal(nextSlotInstant(slot, now), "2026-10-05T20:30:00.000Z");
  assert.deepEqual(recentSlotDates(slot, 2, now), ["2026-10-06", "2026-09-29"]);
  assert.equal(slotInstant(slot, "2026-10-06"), "2026-10-05T20:30:00.000Z");
});

test("the next preview meeting uses its occurrence-date DST offset", () => {
  const slot = { dayOfWeek: 0, startTime: "09:00", timezone: "America/New_York" };
  assert.equal(nextSlotInstant(slot, new Date("2026-10-25T14:00:00Z")), "2026-11-01T14:00:00.000Z");
  assert.equal(slotInstant(slot, "2026-10-25"), "2026-10-25T13:00:00.000Z");
});

test("lesson display converts a six-hour difference from Dubai to the viewer's zone", () => {
  const instant = "2026-10-02T12:00:00Z";
  assert.match(scheduleTime(instant, "Asia/Dubai"), /16:00/);
  assert.match(scheduleTime(instant, "Asia/Vladivostok"), /22:00/);
});

test("lesson display converts the date across midnight and applies lesson-date DST", () => {
  assert.match(scheduleTime("2026-10-02T22:30:00Z", "Asia/Vladivostok"), /3 Oct 2026, 08:30/);
  assert.match(scheduleTime("2026-01-09T12:00:00Z", "Europe/Berlin"), /13:00/);
  assert.match(scheduleTime("2026-07-10T12:00:00Z", "Europe/Berlin"), /14:00/);
});

test("lesson wall time uses its named timezone regardless of the browser timezone", () => {
  assert.equal(localToInstant("2026-09-08T19:00", "Asia/Dubai"), "2026-09-08T15:00:00.000Z");
  assert.equal(dateInZone(new Date("2026-09-08T22:00:00Z")), "2026-09-09");
});

test("daylight-saving gaps and repeated wall times require an unambiguous choice", () => {
  assert.throws(() => localToInstant("2026-03-08T02:30", "America/New_York"), /does not exist/);
  assert.throws(() => localToInstant("2026-11-01T01:30", "America/New_York"), /occurs twice/);
  assert.equal(localToInstant("2026-07-01T19:00", "America/New_York"), "2026-07-01T23:00:00.000Z");
});

test("inclusive UI end dates convert across month, leap-day, and year boundaries", () => {
  assert.equal(addCalendarDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
});

test("temporary changes override a dated plan, then the previous plan resumes", () => {
  const series = {
    effective_from: "2026-08-01",
    effective_until: null,
    starts_at: "17:00",
    repeat_weeks: 1,
    schedule_changes: [
      {
        revision: 1,
        effective_from: "2026-08-10",
        effective_until: null,
        settings: { kind: "change", starts_at: "19:00" },
      },
      {
        revision: 2,
        effective_from: "2026-08-17",
        effective_until: "2026-08-24",
        settings: { kind: "change", paused: true },
      },
      {
        revision: 3,
        effective_from: "2026-08-24",
        effective_until: null,
        settings: { kind: "exception", starts_at: "22:00" },
      },
    ],
  } as unknown as ScheduleSeries;
  assert.equal(settingsOn(series, "2026-07-31").paused, true);
  assert.equal(settingsOn(series, "2026-08-09").starts_at, "17:00");
  assert.equal(settingsOn(series, "2026-08-10").starts_at, "19:00");
  assert.equal(settingsOn(series, "2026-08-23").paused, true);
  assert.equal(settingsOn(series, "2026-08-24").starts_at, "19:00");
});
