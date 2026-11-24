export type WidgetRect = { left: number; top: number; width: number; height: number };

// Progress spans an entire viewport: 0.001 can leave a visible subpixel gap
// when the animated copy hands back to its live tile. Settle within 0.01px
// on typical screens so removing the copy does not snap text and icons.
export const widgetZoomSpring = { frequency: 0.4, damping: 1, precision: 0.00001 };
export const widgetTravelSpring = { frequency: 0.46, damping: 1, precision: 0.00001 };
// Dismissal pulls position onto the resting tile slightly ahead of size so the
// window snaps back fluidly instead of drifting sideways after shrinking.
export const widgetCloseZoomSpring = { frequency: 0.34, damping: 1, precision: 0.00001 };
export const widgetCloseTravelSpring = { frequency: 0.31, damping: 1, precision: 0.00001 };

export const unit = (value: number) => Math.max(0, Math.min(1, value));
export const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
export function smooth(from: number, to: number, value: number) {
  const p = unit((value - from) / (to - from));
  return p * p * (3 - 2 * p);
}

/** Scale the window's bounds, but counter-scale its contents to preserve their aspect ratio. */
export function widgetWindowGeometry(
  source: WidgetRect,
  viewport: { width: number; height: number },
  expansion: number,
  travel: number,
  sourceRadius = 22,
) {
  const p = unit(expansion);
  const t = unit(travel);
  const width = mix(source.width, viewport.width, p);
  const height = mix(source.height, viewport.height, p);
  const x = mix(source.left + source.width / 2, viewport.width / 2, t) - width / 2;
  const y = mix(source.top + source.height / 2, viewport.height / 2, t) - height / 2;
  const sx = width / viewport.width;
  const sy = height / viewport.height;
  const scale = Math.max(sx, sy);
  // Keep a soft, physical edge until the window meets the screen's edges.
  const radius = (sourceRadius + 8 * Math.sin(Math.PI * p)) * (1 - smooth(0.65, 1, p));
  return {
    x,
    y,
    sx,
    sy,
    scale,
    transform: `translate3d(${x}px, ${y}px, 0) scale(${sx}, ${sy})`,
    contentTransform: `scale(${scale / sx}, ${scale / sy})`,
    radius: `${radius / sx}px / ${radius / sy}px`,
  };
}

/** Keep the overview visible outside the rounded workflow, without text showing through it. */
export function widgetBackdropClip(
  viewport: { width: number; height: number },
  window: WidgetRect,
  radius: number,
) {
  const { left: x, top: y, width: w, height: h } = window;
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const hole = `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;
  return `path(evenodd, "M0 0 H${viewport.width} V${viewport.height} H0 Z ${hole}")`;
}
