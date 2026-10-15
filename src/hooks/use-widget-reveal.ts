import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Only reveal a successful loading cycle; cached content stays sharp on first paint. */
export function useWidgetReveal(shell: RefObject<HTMLDivElement | null>, ready: boolean) {
  const [showCover, setShowCover] = useState(!ready);
  const wasLoading = useRef(!ready);

  useLayoutEffect(() => {
    if (!ready) {
      wasLoading.current = true;
      setShowCover(true);
      return;
    }
    if (!wasLoading.current) return;
    wasLoading.current = false;

    const element = shell.current;
    const content = element?.querySelector<HTMLElement>(":scope > .widget-content");
    const cover = element?.querySelector<HTMLElement>(":scope > .widget-cover");
    if (!element || !content || !cover) {
      setShowCover(false);
      return;
    }

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more)",
    );
    const easing = getComputedStyle(element).getPropertyValue("--ease-out").trim();
    const visible = element.getBoundingClientRect();
    const spatial = !reduced.matches && visible.top < innerHeight && visible.bottom > 0;
    const animations: Animation[] = [];
    if (spatial) {
      // Find the widget's natural groups without adding wrappers that change its layout.
      let group = content;
      for (let depth = 0; depth < 3 && group.children.length === 1; depth++) {
        const child = group.firstElementChild;
        if (
          !(child instanceof HTMLElement) ||
          !child.children.length ||
          child.matches(".widget-boundary")
        )
          break;
        group = child;
      }
      const pieces = Array.from(group.children)
        .filter((child): child is HTMLElement => {
          if (
            !(child instanceof HTMLElement) ||
            child.matches('[aria-hidden="true"]') ||
            child.closest(".widget-boundary") !== element
          )
            return false;
          const bounds = child.getBoundingClientRect();
          return bounds.height > 0 && bounds.top < innerHeight && bounds.bottom > 0;
        })
        .slice(0, 6);
      (pieces.length ? pieces : [content]).forEach((piece, index) => {
        // Bound filtered layers to visible snippets, rather than blurring an entire long page.
        const blur = piece.offsetHeight <= innerHeight * 1.5 ? "blur(6px)" : "blur(0px)";
        animations.push(
          piece.animate(
            [
              { filter: blur, opacity: 0.45, transform: "translate3d(0, 8px, 0)" },
              { filter: "blur(0px)", opacity: 1, transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 280, delay: index * 30, fill: "backwards", easing },
          ),
        );
      });
    }
    const lift = cover.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: spatial ? 220 : 140,
      easing,
    });
    animations.push(lift);
    let disposed = false;
    const dispose = () => {
      disposed = true;
      animations.forEach((animation) => animation.cancel());
      reduced.removeEventListener("change", finish);
    };
    const finish = () => {
      if (disposed) return;
      dispose();
      setShowCover(false);
    };
    Promise.all(animations.map((animation) => animation.finished))
      .then(finish)
      .catch(() => {});
    reduced.addEventListener("change", finish);
    return dispose;
  }, [ready, shell]);

  return showCover;
}
