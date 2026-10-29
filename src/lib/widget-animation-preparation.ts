/** Let the source pose paint before spending frames on expansion.
 * Glass optics may arrive from the worker shortly after mount; never wait
 * indefinitely for them (or for remote data) to finish.
 */
export function prepareWidgetAnimation(root: HTMLElement, start: () => void) {
  const deadline = performance.now() + 180;
  let frame = 0;
  let cancelled = false;
  const ready = () => {
    if (cancelled) return;
    if (performance.now() < deadline && root.querySelector('[data-material-ready="false"]')) {
      frame = requestAnimationFrame(ready);
      return;
    }
    start();
  };
  // A single rAF still runs before the first paint of the newly mounted scene.
  frame = requestAnimationFrame(() => {
    if (!cancelled) frame = requestAnimationFrame(ready);
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
  };
}
