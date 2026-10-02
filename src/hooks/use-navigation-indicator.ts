import type { RefObject } from "react";
import { gsap, useGSAP } from "@/lib/motion";

/** Animate a single highlight; observe selection and sizing without remounting the nav. */
export function useNavigationIndicator(
  scope: RefObject<HTMLElement | null>,
  enabled = true,
  axis: "x" | "y" = "y",
) {
  useGSAP(
    () => {
      if (!enabled) return;
      const nav = scope.current;
      const indicator = nav?.querySelector<HTMLElement>("[data-nav-indicator]");
      if (!nav || !indicator) return;

      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          reduced: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          let initialized = false;
          const reduced = Boolean(context.conditions?.reduced);
          const duration = 0.22;
          // Record transforms before direct setters so context cleanup restores the CSS.
          if (reduced) gsap.set(indicator, { [axis]: 0, ...(axis === "y" ? { scaleY: 1 } : {}) });
          const setPosition = gsap.quickSetter(indicator, axis, "px");
          const setScale = gsap.quickSetter(indicator, "scaleY");
          const move: (value: number, start?: number) => void = reduced
            ? (value) => setPosition(value)
            : gsap.quickTo(indicator, axis, { duration, ease: "power3.out" });
          const resize: ((value: number, start?: number) => void) | null =
            axis === "y"
              ? reduced
                ? (value) => setScale(value)
                : gsap.quickTo(indicator, "scaleY", { duration, ease: "power3.out" })
              : null;
          // Set horizontal size only when labels change; animate position with transforms.
          // Recording its initial width ensures media/unmount cleanup restores the CSS.
          if (axis === "x") gsap.set(indicator, { width: 1 });
          const setWidth = gsap.quickSetter(indicator, "width", "px");

          const reveal = gsap.to(indicator, { autoAlpha: 1, duration: 0, paused: true });
          const selectionFade = reduced
            ? gsap.fromTo(
                indicator,
                { opacity: 0.55 },
                {
                  opacity: 1,
                  duration: 0.14,
                  ease: "power1.out",
                  paused: true,
                  immediateRender: false,
                },
              )
            : null;
          let previousPosition = -1;
          const position = () => {
            const selected = nav.querySelector<HTMLElement>('[aria-current="page"]');
            if (!selected || !selected.offsetHeight) return;
            const position = axis === "y" ? selected.offsetTop : selected.offsetLeft;
            const scale = axis === "y" ? selected.offsetHeight / 40 : selected.offsetWidth;
            if (!initialized) {
              // Reuse tweens or direct setters, including observer callbacks.
              move(position, position);
              if (resize) resize(scale, scale);
              else setWidth(scale);
              reveal.play();
              nav.setAttribute("data-motion-ready", "");
              initialized = true;
            } else {
              move(position);
              if (resize) resize(scale);
              else setWidth(scale);
              if (position !== previousPosition) selectionFade?.restart();
            }
            previousPosition = position;
          };

          position();
          const selection = new MutationObserver(position);
          selection.observe(nav, {
            subtree: true,
            attributes: true,
            attributeFilter: ["aria-current"],
          });
          const sizing = new ResizeObserver(position);
          sizing.observe(nav);
          nav.querySelectorAll("button").forEach((button) => sizing.observe(button));
          return () => {
            selection.disconnect();
            sizing.disconnect();
            nav.removeAttribute("data-motion-ready");
          };
        },
      );
      return () => media.revert();
    },
    { scope, dependencies: [enabled, axis], revertOnUpdate: true },
  );
}
