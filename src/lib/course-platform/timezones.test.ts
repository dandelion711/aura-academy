import test from "node:test";
import assert from "node:assert/strict";
import {
  convertLessonInput,
  convertPlanSchedule,
  formatLessonStart,
  lessonInputs,
  timezoneChoices,
} from "./timezones.ts";
import { instantFor } from "./domain.ts";

test("attendance lesson summary shows the local date, time and zone", () => {
  const label = formatLessonStart("2026-12-17T07:45:00Z", "en-GB", "Asia/Shanghai");
  assert.match(label, /17 Dec 2026.*15:45.*GMT\+8/);
});

test("local input crosses midnight without moving the saved instant", () => {
  const result = convertLessonInput("2026-09-15", "23:30", "America/New_York", "Asia/Dubai");
  assert.deepEqual(result, {
    date: "2026-09-16",
    time: "07:30",
    startsAt: "2026-09-16T03:30:00.000Z",
  });
  assert.deepEqual(lessonInputs(result.startsAt, "America/New_York"), {
    date: "2026-09-15",
    time: "23:30",
  });
});
test("editing a displayed local time preserves the original schedule timestamp", () => {
  const original = "2026-03-13T08:00:00.000Z";
  const form = lessonInputs(original, "Asia/Kolkata");
  assert.equal(
    convertLessonInput(form.date, form.time, "Asia/Kolkata", "Asia/Dubai").startsAt,
    original,
  );
});
test("DST is resolved for the lesson date rather than today's offset", () => {
  assert.equal(convertLessonInput("2026-01-09", "12:00", "Europe/Berlin", "UTC").time, "11:00");
  assert.equal(convertLessonInput("2026-07-10", "12:00", "Europe/Berlin", "UTC").time, "10:00");
  assert.throws(() => convertLessonInput("2026-03-29", "02:30", "Europe/Berlin", "UTC"));
  assert.throws(() => convertLessonInput("2026-10-25", "02:30", "Europe/Berlin", "UTC"));
});
test("an explicit repeated-hour choice survives conversion to the calendar zone", () => {
  const result = convertLessonInput("2026-10-25", "02:30", "Europe/Berlin", "America/New_York", 60);
  const offset =
    (Date.parse(`${result.date}T${result.time}:00Z`) - Date.parse(result.startsAt)) / 60000;
  assert.equal(
    instantFor(`${result.date}T${result.time}`, "America/New_York", offset),
    result.startsAt,
  );
});
test("zone choices retain device and historical IANA aliases", () => {
  assert.ok(timezoneChoices("Asia/Kolkata").includes("Asia/Kolkata"));
  assert.ok(timezoneChoices("UTC").includes("UTC"));
});
test("convertPlanSchedule shifts weekdays and time across midnight and round-trips", () => {
  const inShanghai = convertPlanSchedule(
    {
      days: [2],
      time: "20:00",
      from: "2026-12-15",
      until: null,
      anchor: "2026-12-15",
      every: 1,
      timezone: "Europe/Moscow",
    },
    "Asia/Shanghai",
  );
  assert.deepEqual(inShanghai.days, [3]);
  assert.equal(inShanghai.time, "01:00");
  assert.equal(inShanghai.from, "2026-12-16");
  const backToMoscow = convertPlanSchedule(
    {
      ...inShanghai,
      every: 1,
    },
    "Europe/Moscow",
  );
  assert.deepEqual(backToMoscow.days, [2]);
  assert.equal(backToMoscow.time, "20:00");
  assert.equal(backToMoscow.from, "2026-12-15");
});
