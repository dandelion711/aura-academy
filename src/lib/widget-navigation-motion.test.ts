import test from "node:test";
import assert from "node:assert/strict";
import { widgetWindowGeometry } from "./widget-navigation-motion.ts";

const viewport = { width: 1440, height: 900 };
const source = { left: 860, top: 240, width: 260, height: 190 };
test("the window starts at the exact source bounds and finishes at the full viewport", () => {
  const start = widgetWindowGeometry(source, viewport, 0, 0);
  assert.equal(start.x, source.left);
  assert.equal(start.y, source.top);
  assert.equal(start.sx * viewport.width, source.width);
  assert.equal(start.sy * viewport.height, source.height);
  const end = widgetWindowGeometry(source, viewport, 1, 1);
  assert.equal(end.x, 0);
  assert.equal(end.y, 0);
  assert.equal(end.sx, 1);
  assert.equal(end.sy, 1);
  assert.equal(end.scale, 1);
  assert.equal(end.radius, "0px / 0px");
});

test("counter-scaling keeps page text uniform through every window aspect ratio", () => {
  for (const screen of [viewport, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    for (const progress of [0, 0.1, 0.3, 0.5, 0.8, 1]) {
      const frame = widgetWindowGeometry(source, screen, progress, progress * 0.9);
      const [x, y] = frame.contentTransform.slice(6, -1).split(",").map(Number);
      assert.ok(Math.abs(frame.sx * x - frame.sy * y) < 1e-10);
    }
  }
});

test("growth can lead travel so the source lifts before moving away", () => {
  // Growth leads travel: the source can lift toward the viewer before it moves away.
  const lifted = widgetWindowGeometry(source, viewport, 0.08, 0);
  assert.ok(lifted.sx > source.width / viewport.width);
  assert.equal(lifted.x + (lifted.sx * viewport.width) / 2, source.left + source.width / 2);
});
