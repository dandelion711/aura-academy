import { test } from "node:test";
import assert from "node:assert/strict";
import { createPortalFreshness } from "./portal-freshness.ts";

test("focus bursts reuse fresh workspace while minute polls retain a five-minute fallback", () => {
  let now = 0;
  const clock = createPortalFreshness(() => now);
  for (const time of [0, 100, 1000, 29_999]) {
    now = time;
    assert.equal(clock.due("focus"), false);
  }
  now = 30_000;
  assert.equal(clock.due("focus"), true);
  for (const time of [60_000, 120_000, 240_000, 299_999]) {
    now = time;
    assert.equal(clock.due("poll"), false);
  }
  now = 300_000;
  assert.equal(clock.due("poll"), true);
  clock.refreshed();
  assert.equal(clock.due("poll"), false);
  assert.equal(clock.due("focus"), false);
  now += 30_000;
  assert.equal(clock.due("focus"), true);
});

test("notification/reconnect invalidations restart freshness; backward clock refreshes safely", () => {
  let now = 100_000;
  const clock = createPortalFreshness(() => now);
  now += 15_000;
  clock.refreshed();
  now += 20_000;
  assert.equal(clock.due("focus"), false);
  now = 0;
  assert.equal(clock.due("focus"), true);
  assert.equal(clock.due("poll"), true);
});
