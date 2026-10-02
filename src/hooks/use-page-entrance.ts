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
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const root = scope.current;
        if (!root) return;
        const marked = Array.from(root.querySelectorAll<HTMLElement>("[data-motion-enter]")).filter(
          (item) => {
            const owner = item.closest("[data-motion-scope]");
            const animatedParent = item.parentElement?.closest("[data-motion-enter]");
            return (
              (!owner || owner === root) && (!animatedParent || !root.contains(animatedParent))
            );
          },
        );
        const items = Array.from(
          marked.length ? marked : root.querySelectorAll<HTMLElement>("[data-motion-content]"),
        ).filter((item) => {
          const bounds = item.getBoundingClientRect();
          return bounds.top < window.innerHeight && bounds.bottom > 0;
        });
        if (items.length)
          gsap.timeline({ defaults: { ease: "power2.out", duration: 0.24 } }).fromTo(
            items,
            // Keep records readable throughout frequent navigation and search updates.
            { translate: "0px 6px" },
            {
              translate: "0px 0px",
              stagger: { amount: 0.06 },
              clearProps: "translate",
            },
          );

        const progress = Array.from(root.querySelectorAll("[data-motion-progress]")).filter(
          (item) => {
            const owner = item.closest("[data-motion-scope]");
            return !owner || owner === root;
          },
        );
        if (progress.length) {
          gsap.from(progress, {
            scaleX: 0,
            transformOrigin: "left center",
            duration: 0.35,
            ease: "power3.out",
            clearProps: "transform,transformOrigin",
          });
        }
      });
      return () => media.revert();
    },
    { scope, dependencies: [viewKey, enabled], revertOnUpdate: true },
  );
}
