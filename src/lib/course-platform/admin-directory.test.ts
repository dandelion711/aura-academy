import test from "node:test";
import assert from "node:assert/strict";
import { cohortDirectory, enrollmentStatus, matchesSearch, pageWindow } from "./admin-directory.ts";
import { emptyState, type Course, type Enrollment } from "./domain.ts";

const course: Course = {
  id: "a",
  name: "English",
  start: "2026-01-01",
  end: null,
  timezone: "Asia/Shanghai",
  status: "active",
  endRule: "date",
  target: 0,
  subjects: [],
  dueDays: 0,
};
const enrollment: Enrollment = {
  id: "e",
  courseId: "a",
  studentId: "s",
  from: "2026-01-01",
  until: "2026-10-10",
  pauses: [],
};
test("search handles accents, whitespace, word order and identifiers", () => {
  assert.ok(matchesSearch("  B1 jose ", ["José García", "English B1"]));
  assert.ok(matchesSearch("example.org", ["student@example.org"]));
  assert.ok(matchesSearch("", []));
  assert.equal(matchesSearch("B2 jose", ["José", "B1"]), false);
});
test("enrollment status respects exclusive end dates and pauses", () => {
  assert.equal(enrollmentStatus(enrollment, "2026-10-10"), "Ended");
  assert.equal(enrollmentStatus(enrollment, "2025-12-31"), "Upcoming");
  const paused = { ...enrollment, pauses: [{ from: "2026-10-01", until: "2026-10-09" }] };
  assert.equal(enrollmentStatus(paused, "2026-10-08"), "Paused");
  assert.equal(enrollmentStatus(paused, "2026-10-09"), "Active");
});
test("directory counts unique current students in each cohort timezone and finds next planned lesson", () => {
  const state = emptyState();
  state.courses = [course, { ...course, id: "b", timezone: "America/Los_Angeles" }];
  state.enrollments = [
    enrollment,
    { ...enrollment, id: "e2", courseId: "b" },
    { ...enrollment, id: "e3", courseId: "b" },
  ];
  const rows = cohortDirectory(state, "2026-10-10T02:00:00Z");
  assert.equal(rows[0].studentCount, 0);
  assert.equal(rows[1].studentCount, 1);
  assert.equal(rows[0].totalStudents, 1);
  assert.equal(rows[1].nextLesson, null);
});
test("pagination clamps after filtering, deleting last-page records and empty results", () => {
  assert.deepEqual(pageWindow(3000, 120, 25), { page: 120, pages: 120, start: 2975, end: 3000 });
  assert.deepEqual(pageWindow(26, 12, 25), { page: 2, pages: 2, start: 25, end: 26 });
  assert.deepEqual(pageWindow(0, 12, 25), { page: 1, pages: 1, start: 0, end: 0 });
});
