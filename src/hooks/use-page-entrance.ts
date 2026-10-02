import type { RefObject } from "react";
import { gsap, useGSAP } from "@/lib/motion";

/** Keep content visible without JavaScript; only enhance it after mounting. */
export function usePageEntrance(
  scope: RefObject<HTMLElement | null>,
  viewKey?: string,
  enabled = true,
) {
  useGSAP(
    () => {
      if (!enabled) return;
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
          const marked = Array.from(
            root.querySelectorAll<HTMLElement>("[data-motion-enter]"),
          ).filter((item) => {
            const owner = item.closest("[data-motion-scope]");
            const animatedParent = item.parentElement?.closest("[data-motion-enter]");
            return (
              (!owner || owner === root) && (!animatedParent || !root.contains(animatedParent))
            );
          });
          const items = Array.from(
            marked.length ? marked : root.querySelectorAll<HTMLElement>("[data-motion-content]"),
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
        },
      );
      return () => media.revert();
    },
    { scope, dependencies: [viewKey, enabled], revertOnUpdate: true },
  );
}
