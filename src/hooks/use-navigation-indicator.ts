import { useEffect, type RefObject } from "react";
import { MOTION_EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/** Animate a single highlight off the main thread; observe selection and sizing without remounting. */
export function useNavigationIndicator(
  scope: RefObject<HTMLElement | null>,
  enabled = true,
  axis: "x" | "y" = "y",
) {
  useEffect(() => {
    if (!enabled) return;
    const nav = scope.current;
    const indicator = nav?.querySelector<HTMLElement>("[data-nav-indicator]");
    if (!nav || !indicator) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let initialized = false;
    let previousPosition = -1;
    let fadeAnim: Animation | null = null;

    const applyPosition = () => {
      const selected = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!selected || !selected.offsetHeight) return;
      const reduced = media.matches || prefersReducedMotion();
      const offset = axis === "y" ? selected.offsetTop : selected.offsetLeft;
      const scale = axis === "y" ? selected.offsetHeight / 40 : selected.offsetWidth;

      indicator.style.transition =
        !initialized || reduced ? "none" : `transform 220ms ${MOTION_EASE_OUT}`;
      if (axis === "y") {
        indicator.style.transform = `translate3d(0, ${offset}px, 0) scaleY(${scale})`;
      } else {
        indicator.style.width = `${scale}px`;
        indicator.style.transform = `translate3d(${offset}px, 0, 0)`;
      }

      if (!initialized) {
        indicator.style.opacity = "1";
        indicator.style.visibility = "visible";
        nav.setAttribute("data-motion-ready", "");
        initialized = true;
      } else if (
        reduced &&
        offset !== previousPosition &&
        typeof indicator.animate === "function"
      ) {
        fadeAnim?.cancel();
        fadeAnim = indicator.animate([{ opacity: 0.55 }, { opacity: 1 }], {
          duration: 140,
          easing: "ease-out",
        });
      }
      previousPosition = offset;
    };

    applyPosition();
    const selection = new MutationObserver(applyPosition);
    selection.observe(nav, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-current"],
    });
    const sizing = new ResizeObserver(applyPosition);
    sizing.observe(nav);
    nav.querySelectorAll("button").forEach((button) => sizing.observe(button));
    media.addEventListener("change", applyPosition);

    return () => {
      fadeAnim?.cancel();
      selection.disconnect();
      sizing.disconnect();
      media.removeEventListener("change", applyPosition);
      indicator.style.transition = "";
      indicator.style.transform = "";
      indicator.style.width = "";
      indicator.style.opacity = "";
      indicator.style.visibility = "";
      nav.removeAttribute("data-motion-ready");
    };
  }, [scope, enabled, axis]);
}
