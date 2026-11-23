/** Hardware-accelerated Web Animations API helpers (composite properties only). */
export const MOTION_EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function animateEntrance(
  elements: Iterable<HTMLElement>,
  options: {
    y?: number;
    fromOpacity?: number;
    duration?: number;
    staggerMs?: number;
    maxStaggerMs?: number;
  } = {},
): () => void {
  const list = Array.from(elements);
  if (!list.length || typeof HTMLElement === "undefined") return () => {};
  const reduced = prefersReducedMotion();
  const y = reduced ? 0 : (options.y ?? 10);
  const fromOpacity = options.fromOpacity ?? (reduced ? 0.8 : 0);
  const duration = reduced ? 140 : (options.duration ?? 280);
  const step = reduced
    ? 0
    : options.maxStaggerMs && list.length > 1
      ? options.maxStaggerMs / (list.length - 1)
      : (options.staggerMs ?? 45);
  const running: Animation[] = [];
  list.forEach((element, index) => {
    if (typeof element.animate !== "function") return;
    const keyframes: Keyframe[] = y
      ? [
          { transform: `translateY(${y}px)`, opacity: fromOpacity },
          { transform: "translateY(0)", opacity: 1 },
        ]
      : [{ opacity: fromOpacity }, { opacity: 1 }];
    running.push(
      element.animate(keyframes, {
        duration,
        delay: Math.round(index * step),
        easing: MOTION_EASE_OUT,
        fill: "backwards",
      }),
    );
  });
  return () => {
    for (const animation of running) animation.cancel();
  };
}
