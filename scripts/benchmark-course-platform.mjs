import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { emptyState, execute, preview, balances } from "../src/lib/course-platform/domain.ts";
const actor = { id: "admin", role: "admin", active: true };
const now = "2026-09-01T00:00:00.000Z";
let n = 0;
const command = (type, data, courseId = "bulk") => ({
  id: `bulk-${++n}`,
  type,
  data,
  courseId,
  reason: "Bulk workload benchmark",
});
const setup = [
  command("course.create", {
    id: "bulk",
    name: "Bulk test",
    start: "2026-09-07",
    end: "2027-06-07",
    subjects: [{ id: "subject", name: "Subject" }],
  }),
  command("plan.set", {
    from: "2026-09-07",
    days: [1],
    time: "12:00",
    minutes: 60,
    subjectId: "subject",
    teachers: ["teacher"],
  }),
  command("tuition.set", { from: "2026-09-07", amount: 10000, currency: "AED" }),
  command("rate.set", { from: "2026-09-07", teacherId: "teacher", amount: 5000, currency: "AED" }),
  ...Array.from({ length: 200 }, (_, i) =>
    command("enrollment.set", { studentId: `student-${i}`, from: "2026-09-07" }),
  ),
  command("course.status", { status: "active" }),
];
setup[0].courseId = undefined;
let start = performance.now();
let state = execute(emptyState(), setup, actor, now, 0);
const setupMs = performance.now() - start;
assert.equal(state.sessions.length, 40);
assert.equal(state.obligations.length, 8000);
const changes = [
  command("plan.set", {
    series: state.plans[0].series,
    from: "2026-11-01",
    days: [3],
    time: "13:00",
    minutes: 90,
    subjectId: "subject",
    teachers: ["teacher"],
  }),
  command("tuition.set", { from: "2026-11-01", amount: 12000, currency: "AED" }),
];
start = performance.now();
const review = preview(state, changes, actor, now);
const previewMs = performance.now() - start;
const accounts = balances(review.next, now);
assert.equal(accounts.length, 200);
assert.ok(accounts.every((a) => a.received === 0 && a.credit === 0));
console.log(
  JSON.stringify(
    {
      students: 200,
      lessons: state.sessions.length,
      obligations: state.obligations.length,
      setupMs: Math.round(setupMs),
      combinedPreviewMs: Math.round(previewMs),
      snapshotBytes: Buffer.byteLength(JSON.stringify(review.next)),
      changedLessons: review.lessons.length,
    },
    null,
    2,
  ),
);
export { state, review };
