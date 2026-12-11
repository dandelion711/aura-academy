import assert from "node:assert/strict";
import { test } from "node:test";
import { createCourseMaintenanceHandler } from "./handler.ts";
import { emptyState, execute } from "../../../src/lib/course-platform/domain.ts";

const now = "2026-11-23T08:00:00.000Z";
const actor = { id: "admin", role: "admin", active: true };

test("course-maintenance rejects unauthenticated and non-POST requests", async () => {
  const handler = createCourseMaintenanceHandler({
    verifyToken: async () => false,
    snapshot: async () => null,
    commit: async () => {},
    complete: async () => {},
    saveRupRate: async () => {},
    now: () => now,
  });
  assert.equal(
    (await handler(new Request("https://example.invalid", { method: "GET" }))).status,
    405,
  );
  assert.equal(
    (await handler(new Request("https://example.invalid", { method: "POST" }))).status,
    401,
  );
  assert.equal(
    (
      await handler(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "x-course-job-token": "wrong" },
        }),
      )
    ).status,
    401,
  );
});

test("course-maintenance refreshes and saves the official RUP rate without loading the snapshot", async () => {
  let snapshotCalled = false;
  let saved: unknown = null;
  const handler = createCourseMaintenanceHandler({
    verifyToken: async (token) => token === "valid-token",
    snapshot: async () => {
      snapshotCalled = true;
      return null;
    },
    commit: async () => {},
    complete: async () => {},
    fetchRupRate: async () => ({ date: "2026-11-23", base: "USD", quote: "RUP", rate: 16.1 }),
    saveRupRate: async (rate, source) => {
      saved = { rate, source };
    },
    now: () => now,
  });
  const response = await handler(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-course-job-token": "valid-token" },
      body: JSON.stringify({ action: "rup-rate" }),
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(snapshotCalled, false);
  assert.deepEqual(await response.json(), { updated: true, date: "2026-11-23", rate: 16.1 });
  assert.equal((saved as { rate: { rate: number } }).rate.rate, 16.1);
});

test("course-maintenance renews open-ended active cohorts once per day and reports commit failures as 503", async () => {
  const state = execute(
    emptyState(),
    [
      {
        id: "create-1",
        type: "course.create",
        reason: "setup",
        data: {
          id: "open-cohort",
          name: "Open cohort",
          start: "2026-11-01",
          end: null,
          subjects: [{ id: "sub", name: "English" }],
        },
      },
      {
        id: "activate-1",
        type: "course.status",
        courseId: "open-cohort",
        reason: "publish",
        data: { status: "active" },
      },
    ],
    actor,
    now,
    0,
  );
  let committed = 0;
  let completed = 0;
  const synced: Array<{ revision: number; now: string }> = [];
  let current = state;
  const handler = createCourseMaintenanceHandler({
    verifyToken: async () => true,
    snapshot: async (token) => (token === "valid-token" ? structuredClone(current) : null),
    commit: async (_expected, next) => {
      committed++;
      current = next;
    },
    syncPaymentReminders: async (syncedState, syncNow) => {
      synced.push({ revision: syncedState.revision, now: syncNow });
    },
    complete: async () => {
      completed++;
    },
    saveRupRate: async () => {},
    now: () => now,
  });
  const first = await handler(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-course-job-token": "valid-token" },
    }),
  );
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { renewed: 1 });
  assert.equal(committed, 1);
  assert.equal(completed, 1);
  assert.deepEqual(synced, [{ revision: current.revision, now }]);

  const second = await handler(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-course-job-token": "valid-token" },
    }),
  );
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), { renewed: 0 });
  assert.equal(committed, 1);
  assert.equal(completed, 2);
  assert.deepEqual(synced, [
    { revision: current.revision, now },
    { revision: current.revision, now },
  ]);

  let syncErrorsHandled = 0;
  const resilient = createCourseMaintenanceHandler({
    verifyToken: async () => true,
    snapshot: async () => structuredClone(current),
    commit: async () => {},
    syncPaymentReminders: async () => {
      syncErrorsHandled++;
      throw new Error("notification sync unavailable");
    },
    complete: async () => {
      completed++;
    },
    saveRupRate: async () => {},
    now: () => now,
  });
  const third = await resilient(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-course-job-token": "valid-token" },
    }),
  );
  assert.equal(third.status, 200);
  assert.equal(syncErrorsHandled, 1);
  assert.equal(completed, 3);

  let commitFailSynced = 0;
  const failing = createCourseMaintenanceHandler({
    verifyToken: async () => true,
    snapshot: async () => structuredClone(state),
    commit: async () => {
      throw new Error("revision conflict");
    },
    syncPaymentReminders: async () => {
      commitFailSynced++;
    },
    complete: async () => {},
    saveRupRate: async () => {},
    now: () => now,
  });
  assert.equal(
    (
      await failing(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "x-course-job-token": "valid-token" },
        }),
      )
    ).status,
    503,
  );
  assert.equal(commitFailSynced, 0);
});
