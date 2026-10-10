import { test } from "node:test";
import assert from "node:assert/strict";
import { weightedAttendanceRate } from "./student-performance.ts";

const now = Date.parse("2026-09-16T12:00:00Z");

test("performance attendance counts late as one miss and absent as two", () => {
  assert.equal(
    weightedAttendanceRate(
      [
        { startsAt: "2026-09-01T08:00:00Z", status: "present" },
        { startsAt: "2026-09-02T08:00:00Z", status: "late" },
        { startsAt: "2026-09-03T08:00:00Z", status: "absent" },
        { startsAt: "2026-09-04T08:00:00Z", status: "excused" },
      ],
      now,
    ),
    25,
  );
});

test("one late lesson applies one full missed-lesson penalty", () => {
  assert.equal(
    weightedAttendanceRate(
      [
        { startsAt: "2026-09-01T08:00:00Z", status: "present" },
        { startsAt: "2026-09-02T08:00:00Z", status: "late" },
      ],
      now,
    ),
    50,
  );
});

test("one absence applies two full missed-lesson penalties", () => {
  assert.equal(
    weightedAttendanceRate(
      [
        { startsAt: "2026-09-01T08:00:00Z", status: "present" },
        { startsAt: "2026-09-02T08:00:00Z", status: "absent" },
      ],
      now,
    ),
    0,
  );
});

test("scheduled and unmarked lessons dilute past penalties without changing their markings", () => {
  assert.equal(
    weightedAttendanceRate(
      [
        { startsAt: "2026-09-01T08:00:00Z", status: "late" },
        { startsAt: "2026-09-17T08:00:00Z", status: "absent" },
        { startsAt: "2026-09-02T08:00:00Z", status: null },
      ],
      now,
    ),
    67,
  );
});

test("cancelled lessons do not change the percentage and attendance stays bounded", () => {
  assert.equal(
    weightedAttendanceRate(
      [
        { startsAt: "2026-09-01", status: "absent" },
        { startsAt: "2026-09-17", status: null, lessonStatus: "cancelled" },
      ],
      now,
    ),
    0,
  );
  assert.equal(weightedAttendanceRate([], now), 100);
  assert.equal(weightedAttendanceRate([{ startsAt: "2026-09-17", status: null }], now), 100);
});
