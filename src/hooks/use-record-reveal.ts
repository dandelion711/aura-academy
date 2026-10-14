import { useLayoutEffect, useRef, type RefObject } from "react";

/** Reveal records only after an explicit disclosure or pagination action, never a search/update. */
export function useRecordReveal(scope: RefObject<HTMLElement | null>) {
  const previous = useRef(new Set<HTMLElement>());
  const pending = useRef<"all" | "appended" | null>(null);
  const animations = useRef(new Map<HTMLElement, Animation>());

  useLayoutEffect(() => {
    const root = scope.current;
    const records = new Set(root?.querySelectorAll<HTMLElement>("[data-record-reveal]"));
    for (const [record, animation] of animations.current) {
      if (!records.has(record)) {
        animation.cancel();
        animations.current.delete(record);
      }
    }
    const mode = pending.current;
    pending.current = null;
    if (root && mode) {
      const easing = getComputedStyle(root).getPropertyValue("--ease-out").trim();
      for (const record of records) {
        if (mode === "appended" && previous.current.has(record)) continue;
        animations.current.get(record)?.cancel();
        // Opacity-only feedback also works with reduced motion. Text stays readable.
        const animation = record.animate([{ opacity: 0.8 }, { opacity: 1 }], {
          duration: 140,
          easing,
        });
        animations.current.set(record, animation);
        animation.onfinish = () => animations.current.delete(record);
      }
    }
    previous.current = records;
  });

  useLayoutEffect(() => {
    const running = animations.current;
    return () => {
      for (const animation of running.values()) animation.cancel();
      running.clear();
    };
  }, []);

  return (mode: "all" | "appended") => {
    pending.current = mode;
  };
}
