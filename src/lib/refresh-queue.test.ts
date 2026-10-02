import { test } from "node:test";
import assert from "node:assert/strict";
import { createRefreshQueue } from "./refresh-queue.ts";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}

test("focus, visibility, and subscription refreshes share one batch", async () => {
  let calls = 0;
  let portal = false;
  const queue = createRefreshQueue(async (context) => {
    calls++;
    portal = context.refreshPortal;
  }, 0);
  const subscribed = queue.request();
  const focus = queue.request({ refreshPortal: true });
  const visible = queue.request({ refreshPortal: true });
  assert.equal(subscribed, focus);
  assert.equal(focus, visible);
  await focus;
  assert.equal(calls, 1);
  assert.equal(portal, true);
  queue.dispose();
});

test("passive refreshes join in-flight requests; mutations share one fresh follow-up", async () => {
  const started = deferred();
  const finish = deferred();
  let calls = 0;
  const queue = createRefreshQueue(async () => {
    if (++calls === 1) {
      started.resolve();
      await finish.promise;
    }
  }, 0);
  const original = queue.request();
  await started.promise;
  assert.equal(queue.request(), original);
  const mutation = queue.request({ force: true });
  assert.notEqual(mutation, original);
  assert.equal(queue.request({ force: true }), mutation);
  assert.equal(calls, 1);
  finish.resolve();
  await Promise.all([original, mutation]);
  assert.equal(calls, 2);
  queue.dispose();
});

test("logout cancels a scheduled batch and invalidates an in-flight result", async () => {
  let calls = 0;
  const scheduled = createRefreshQueue(async () => {
    calls++;
  }, 0);
  const pending = scheduled.request();
  scheduled.dispose();
  await pending;
  assert.equal(calls, 0);

  const started = deferred();
  const finish = deferred();
  let committed = false;
  let current: (() => boolean) | undefined;
  const queue = createRefreshQueue(async (context) => {
    current = context.isCurrent;
    started.resolve();
    await finish.promise;
    committed = context.isCurrent();
  }, 0);
  const inFlight = queue.request();
  await started.promise;
  queue.dispose();
  assert.equal(current!(), false);
  finish.resolve();
  await inFlight;
  assert.equal(committed, false);
});

test("a failed batch does not prevent a subsequent retry", async () => {
  let calls = 0;
  const queue = createRefreshQueue(async () => {
    if (++calls === 1) throw new Error("Offline");
  }, 0);
  await assert.rejects(queue.request(), /Offline/);
  await queue.request();
  assert.equal(calls, 2);
  queue.dispose();
});
