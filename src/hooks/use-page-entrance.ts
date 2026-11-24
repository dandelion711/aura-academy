import { useEffect, type RefObject } from "react";
import { animateEntrance, MOTION_EASE_OUT, prefersReducedMotion } from "@/lib/motion";

export type PageEntranceMode = "normal" | "widget" | "skip";

/** Keep content visible without JavaScript; only enhance it after mounting. */
export function usePageEntrance(
  scope: RefObject<HTMLElement | null>,
  viewKey?: string,
  enabled = true,
  mode: PageEntranceMode = "normal",
) {
  useEffect(() => {
    if (!enabled || mode === "skip") return;
    const root = scope.current;
    if (!root) return;
    const reduced = prefersReducedMotion();
    const frame = root.closest<HTMLElement>(".portal-app-frame");
    const shell = root.closest<HTMLElement>(".portal-surface");
    if (mode === "widget" && (reduced || !frame?.hasAttribute("data-widget-transition"))) return;

    let started = false;
    let disposed = false;
    let queuedFrame = 0;
    const cleanups: Array<() => void> = [];

    const enter = () => {
      queuedFrame = 0;
      if (disposed || started) return;
      if (mode === "widget") {
        if (frame?.dataset.widgetEntrance !== "ready") return;
      } else if (
        frame?.hasAttribute("data-widget-transition") ||
        shell?.querySelector(":scope > .portal-app-snapshots")
      )
        return;
      const pending = root.querySelectorAll<HTMLElement>(
        '.widget-boundary[aria-busy="true"], .widget-boundary[data-resizing="true"], .widget-boundary[data-ready="true"] > .widget-cover',
      );
      const loading = [...pending].some((element) => {
        const bounds = element.getBoundingClientRect();
        return bounds.height > 0 && bounds.top < innerHeight && bounds.bottom > 0;
      });
      // Consume the navigation entrance even when loading owns the motion.
      // Finishing a resize or reveal must never start a second entrance.
      started = true;
      observer.disconnect();
      if (loading) return;

      const selector =
        mode === "widget" ? "[data-motion-enter], .portal-card" : "[data-motion-enter]";
      const marked = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((item) => {
        const owner = item.closest("[data-motion-scope]");
        const animatedParent = item.parentElement?.closest(selector);
        return (!owner || owner === root) && (!animatedParent || !root.contains(animatedParent));
      });
      const items = Array.from(
        marked.length ? marked : root.querySelectorAll<HTMLElement>("[data-motion-content]"),
      ).filter((item) => {
        const bounds = item.getBoundingClientRect();
        return bounds.top < window.innerHeight && bounds.bottom > 0;
      });
      if (items.length) {
        // A short fade preserves feedback without spatial movement in reduced mode.
        // Never hide records completely during frequent navigation.
        cleanups.push(
          animateEntrance(
            items,
            mode === "widget"
              ? {
                  y: 4,
                  fromOpacity: 0.96,
                  duration: 160,
                  maxStaggerMs: 32,
                }
              : {
                  y: 10,
                  fromOpacity: 0.8,
                  duration: 280,
                  maxStaggerMs: 90,
                },
          ),
        );
      }

      const progress = Array.from(
        root.querySelectorAll<HTMLElement>("[data-motion-progress]"),
      ).filter((item) => {
        const owner = item.closest("[data-motion-scope]");
        return !owner || owner === root;
      });
      if (progress.length && !reduced) {
        for (const bar of progress) {
          if (typeof bar.animate !== "function") continue;
          bar.style.transformOrigin = "left center";
          const anim = bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
            duration: 300,
            easing: MOTION_EASE_OUT,
          });
          cleanups.push(() => {
            anim.cancel();
            bar.style.transformOrigin = "";
          });
        }
      }
    };

    const queueEntrance = () => {
      if (!disposed && !started && !queuedFrame) queuedFrame = requestAnimationFrame(enter);
    };
    const observer = new MutationObserver(queueEntrance);
    if (mode === "normal" && shell) observer.observe(shell, { childList: true });
    if (frame)
      observer.observe(frame, {
        attributes: true,
        attributeFilter: ["data-widget-transition", "data-widget-entrance"],
      });
    enter();

    return () => {
      disposed = true;
      cancelAnimationFrame(queuedFrame);
      observer.disconnect();
      for (const cleanup of cleanups) cleanup();
    };
  }, [scope, viewKey, enabled, mode]);
}
