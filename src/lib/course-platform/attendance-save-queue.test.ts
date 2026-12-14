import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { createAttendanceSaveQueue, type AttendanceMark } from "./attendance-save-queue.ts";

const mark = (studentId: string, lessonId = "lesson"): AttendanceMark => ({
  lessonId,
  studentId,
  status: "present",
});

test("rapid marks for one lesson share a transaction and wait for its commit", async () => {
  const batches: AttendanceMark[][] = [];
  let commit!: () => void;
  let started!: () => void;
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  const queue = createAttendanceSaveQueue(async (marks) => {
    batches.push(marks);
    started();
    await new Promise<void>((resolve) => {
      commit = resolve;
    });
  }, 0);
  let confirmed = 0;
  const first = queue(mark("first")).then(() => confirmed++);
  const second = queue(mark("second")).then(() => confirmed++);
  await began;
  assert.equal(confirmed, 0);
  assert.deepEqual(batches, [[mark("first"), mark("second")]]);
  commit();
  await Promise.all([first, second]);
  assert.equal(confirmed, 2);
});

test("marks arriving during a save are batched after it without concurrent transactions", async () => {
  const batches: AttendanceMark[][] = [];
  let commit!: () => void;
  let started!: () => void;
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  let active = 0;
  const queue = createAttendanceSaveQueue(async (marks) => {
    assert.equal(active++, 0);
    batches.push(marks);
    if (batches.length === 1) {
      started();
      await new Promise<void>((resolve) => {
        commit = resolve;
      });
    }
    active--;
  }, 0);
  const first = queue(mark("first"));
  await began;
  const second = queue(mark("second"));
  const third = queue(mark("third"));
  await setImmediate();
  assert.equal(batches.length, 1);
  commit();
  await Promise.all([first, second, third]);
  assert.deepEqual(batches, [[mark("first")], [mark("second"), mark("third")]]);
});

test("a failed lesson batch rejects all its callers and later lesson saves continue", async () => {
  const error = new Error("Preview changed");
  const batches: AttendanceMark[][] = [];
  const queue = createAttendanceSaveQueue(async (marks) => {
    batches.push(marks);
    if (marks[0].lessonId === "failed") throw error;
  }, 0);
  const outcomes = await Promise.allSettled([
    queue(mark("first", "failed")),
    queue(mark("second", "other")),
    queue(mark("third", "failed")),
  ]);
  assert.deepEqual(
    outcomes.map((result) => result.status),
    ["rejected", "fulfilled", "rejected"],
  );
  for (const outcome of [outcomes[0], outcomes[2]]) {
    assert.equal(outcome.status === "rejected" && outcome.reason, error);
  }
  assert.deepEqual(batches, [
    [mark("first", "failed"), mark("third", "failed")],
    [mark("second", "other")],
  ]);
  await queue(mark("fourth"));
  assert.equal(batches.length, 3);
});

test("large registers stay within the engine's 250 command limit", async () => {
  const sizes: number[] = [];
  const students: string[] = [];
  const queue = createAttendanceSaveQueue(async (marks) => {
    sizes.push(marks.length);
    students.push(...marks.map((item) => item.studentId));
  }, 0);
  await Promise.all(Array.from({ length: 501 }, (_, index) => queue(mark(String(index)))));
  assert.deepEqual(sizes, [250, 250, 1]);
  assert.equal(new Set(students).size, 501);
});

test("repeated marks for the same student within one batch coalesce to the latest status", async () => {
  const batches: AttendanceMark[][] = [];
  let commit!: () => void;
  let started!: () => void;
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  const queue = createAttendanceSaveQueue(async (marks) => {
    batches.push(marks);
    if (batches.length === 1) {
      started();
      await new Promise<void>((resolve) => {
        commit = resolve;
      });
    }
  }, 0);
  const first = queue({ lessonId: "lesson", studentId: "s1", status: "present" });
  await began;
  const second = queue({ lessonId: "lesson", studentId: "s1", status: "absent" });
  const third = queue({ lessonId: "lesson", studentId: "s1", status: "late" });
  const fourth = queue({ lessonId: "lesson", studentId: "s2", status: "present" });
  commit();
  await Promise.all([first, second, third, fourth]);
  assert.deepEqual(batches, [
    [{ lessonId: "lesson", studentId: "s1", status: "present" }],
    [
      { lessonId: "lesson", studentId: "s1", status: "late" },
      { lessonId: "lesson", studentId: "s2", status: "present" },
    ],
  ]);
});
