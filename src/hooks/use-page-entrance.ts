import { ScrollTrigger } from "gsap/ScrollTrigger";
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
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const root = scope.current;
        if (!root) return;
        const marked = Array.from(root.querySelectorAll<HTMLElement>("[data-motion-enter]")).filter(
          (item) => {
            const owner = item.closest("[data-motion-scope]");
            return !owner || owner === root;
          },
        );
        const items = Array.from(
          marked.length ? marked : root.querySelectorAll<HTMLElement>("[data-motion-content]"),
        ).filter((item) => {
          const bounds = item.getBoundingClientRect();
          return bounds.top < window.innerHeight && bounds.bottom > 0;
        });
        Array.from(marked)
          .filter((item) => item.getBoundingClientRect().top >= window.innerHeight)
          .forEach((item) => {
            // Independent translate leaves CSS hover transforms and transitions untouched.
            gsap.fromTo(
              item,
              { translate: "0px 18px", opacity: 0.55 },
              {
                translate: "0px 0px",
                opacity: 1,
                duration: 0.6,
                ease: "power3.out",
                clearProps: "translate,opacity",
                scrollTrigger: { trigger: item, start: "top 92%", once: true },
              },
            );
          });

        if (items.length)
          gsap.timeline({ defaults: { ease: "power3.out", duration: 0.65 } }).fromTo(
            items,
            { translate: "0px 18px", opacity: 0 },
            {
              translate: "0px 0px",
              opacity: 1,
              stagger: { amount: 0.26 },
              clearProps: "translate,opacity",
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
            duration: 0.9,
            ease: "power3.out",
            clearProps: "transform,transformOrigin",
          });
        }

        let mounted = true;
        document.fonts.ready.then(() => {
          if (mounted) ScrollTrigger.refresh();
        });
        return () => {
          mounted = false;
        };
      });
      return () => media.revert();
    },
    { scope, dependencies: [viewKey, enabled], revertOnUpdate: true },
  );
}
