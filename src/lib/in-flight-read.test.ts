import { test } from "node:test";
import assert from "node:assert/strict";
import { createInFlightRead } from "./in-flight-read.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

test("concurrent reads share pending work, but session keys and settled reads do not", async () => {
  const reads = createInFlightRead<number>();
  const a = deferred<number>();
  let calls = 0;
  const load = () => {
    calls++;
    return a.promise;
  };
  const first = reads.read("account-a/token-1", load);
  assert.equal(reads.read("account-a/token-1", load), first);
  const rotated = reads.read("account-a/token-2", async () => 2);
  const other = reads.read("account-b/token-1", async () => 3);
  a.resolve(1);
  assert.deepEqual(await Promise.all([first, rotated, other]), [1, 2, 3]);
  assert.equal(calls, 1);
  assert.equal(await reads.read("account-a/token-1", async () => 4), 4);
});

test("writes detach stale reads and old completion cannot evict a newer read", async () => {
  const reads = createInFlightRead<number>();
  const old = deferred<number>(),
    fresh = deferred<number>();
  const before = reads.read("a", () => old.promise);
  reads.invalidate();
  const after = reads.read("a", () => fresh.promise);
  old.resolve(1);
  await before;
  assert.equal(
    reads.read("a", async () => 99),
    after,
  );
  fresh.resolve(2);
  assert.equal(await after, 2);
});

test("a failed read releases its slot so explicit retry runs again", async () => {
  const reads = createInFlightRead<number>();
  const failed = deferred<number>();
  const first = reads.read("a", () => failed.promise);
  const shared = reads.read("a", async () => 99);
  const rejection = assert.rejects(first, /offline/);
  failed.reject(new Error("offline"));
  await rejection;
  assert.equal(first, shared);
  assert.equal(await reads.read("a", async () => 2), 2);
});
