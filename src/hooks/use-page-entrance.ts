import type { RefObject } from "react";
import { gsap, useGSAP } from "@/lib/motion";

export type PageEntranceMode = "normal" | "widget" | "skip";

/** Keep content visible without JavaScript; only enhance it after mounting. */
export function usePageEntrance(
  scope: RefObject<HTMLElement | null>,
  viewKey?: string,
  enabled = true,
  mode: PageEntranceMode = "normal",
) {
  useGSAP(
    () => {
      if (!enabled || mode === "skip") return;
      let widgetConsumed = false;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          reduced: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduced = Boolean(context.conditions?.reduced);
          const root = scope.current;
          if (!root) return;
          const frame = root.closest<HTMLElement>(".portal-app-frame");
          const shell = root.closest<HTMLElement>(".portal-surface");
          if (
            mode === "widget" &&
            (reduced || widgetConsumed || !frame?.hasAttribute("data-widget-transition"))
          )
            return;
          const animations = gsap.context(() => {}, root);
          let started = false;
          let disposed = false;
          let queuedFrame = 0;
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
            if (mode === "widget") widgetConsumed = true;
            observer.disconnect();
            if (loading) return;
            // Deferred GSAP objects belong to this media context and are reverted on navigation.
            animations.add(() => {
              const selector =
                mode === "widget" ? "[data-motion-enter], .portal-card" : "[data-motion-enter]";
              const marked = Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
                (item) => {
                  const owner = item.closest("[data-motion-scope]");
                  const animatedParent = item.parentElement?.closest(selector);
                  return (
                    (!owner || owner === root) &&
                    (!animatedParent || !root.contains(animatedParent))
                  );
                },
              );
              const items = Array.from(
                marked.length
                  ? marked
                  : root.querySelectorAll<HTMLElement>("[data-motion-content]"),
              ).filter((item) => {
                const bounds = item.getBoundingClientRect();
                return bounds.top < window.innerHeight && bounds.bottom > 0;
              });
              if (items.length)
                gsap
                  .timeline({ defaults: { ease: "power2.out", duration: reduced ? 0.14 : 0.32 } })
                  .fromTo(
                    items,
                    // A short fade preserves feedback without spatial movement in reduced mode.
                    // Never hide records completely during frequent navigation.
                    reduced ? { opacity: 0.8 } : { y: 10, opacity: 0.8 },
                    {
                      ...(reduced ? {} : { y: 0 }),
                      opacity: 1,
                      stagger: reduced ? 0 : { amount: 0.09 },
                      clearProps: reduced ? "opacity" : "transform,opacity",
                    },
                  );

              const progress = Array.from(root.querySelectorAll("[data-motion-progress]")).filter(
                (item) => {
                  const owner = item.closest("[data-motion-scope]");
                  return !owner || owner === root;
                },
              );
              if (progress.length && !reduced) {
                gsap.from(progress, {
                  scaleX: 0,
                  transformOrigin: "left center",
                  duration: 0.35,
                  ease: "power3.out",
                  clearProps: "transform,transformOrigin",
                });
              }
            });
          };
          const queueEntrance = () => {
            if (!disposed && !started && !queuedFrame) queuedFrame = requestAnimationFrame(enter);
          };
          const observer = new MutationObserver(queueEntrance);
          // Observe navigation phases only; data and resize completion never queue an entrance.
          // Closing windows animate a snapshot outside the live content frame.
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
            animations.revert();
          };
        },
      );
      return () => media.revert();
    },
    { scope, dependencies: [viewKey, enabled, mode], revertOnUpdate: true },
  );
}
