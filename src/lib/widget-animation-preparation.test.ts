import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { prepareWidgetAnimation } from "./widget-animation-preparation.ts";

function scene(t: TestContext) {
  let now = 0;
  let pending = false;
  let starts = 0;
  let sequence = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const originalRequest = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (callback) => {
    frames.set(++sequence, callback);
    return sequence;
  };
  globalThis.cancelAnimationFrame = (id) => {
    frames.delete(id);
  };
  t.mock.method(performance, "now", () => now);
  t.after(() => {
    globalThis.requestAnimationFrame = originalRequest;
    globalThis.cancelAnimationFrame = originalCancel;
  });
  const root = { querySelector: () => (pending ? {} : null) } as unknown as HTMLElement;
  return {
    prepare: () =>
      prepareWidgetAnimation(root, () => {
        starts++;
      }),
    pending: (value: boolean) => {
      pending = value;
    },
    starts: () => starts,
    tick: (time: number) => {
      now = time;
      const batch = [...frames.values()];
      frames.clear();
      batch.forEach((callback) => callback(now));
    },
  };
}

test("a cached scene paints once before starting and starts only once", (t) => {
  const s = scene(t);
  s.prepare();
  assert.equal(s.starts(), 0);
  s.tick(16);
  assert.equal(s.starts(), 0);
  s.tick(32);
  s.tick(48);
  assert.equal(s.starts(), 1);
});

test("worker readiness releases expansion before the deadline", (t) => {
  const s = scene(t);
  s.pending(true);
  s.prepare();
  s.tick(16);
  s.tick(32);
  assert.equal(s.starts(), 0);
  s.pending(false);
  s.tick(48);
  assert.equal(s.starts(), 1);
});

test("an unavailable lens cannot hold navigation beyond the preparation budget", (t) => {
  const s = scene(t);
  s.pending(true);
  s.prepare();
  s.tick(16);
  s.tick(179);
  assert.equal(s.starts(), 0);
  s.tick(180);
  assert.equal(s.starts(), 1);
});

for (const ticks of [0, 1, 2]) {
  test(`interruption cancels preparation after ${ticks} frames`, (t) => {
    const s = scene(t);
    s.pending(true);
    const cancel = s.prepare();
    for (let i = 1; i <= ticks; i++) s.tick(i * 16);
    cancel();
    s.tick(200);
    assert.equal(s.starts(), 0);
  });
}
