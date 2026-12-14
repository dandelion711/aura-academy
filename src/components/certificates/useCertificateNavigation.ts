import { useLayoutEffect, useRef } from "react";

// The same navigation can be a column, a row, or several rows of translated
// labels. Move the mask over the selected button, keeping both text colors aligned.
export function useCertificateNavigation(tab: string, enabled: boolean) {
  const navigation = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navigation.current;
    if (!enabled || !nav) return;
    const mask = nav.querySelector<HTMLElement>(".cert-selection");
    const selected = nav.querySelector<HTMLButtonElement>('button[aria-current="page"]');
    if (!mask || !selected) return;

    const place = (animate: boolean) => {
      const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = selected;
      const right = nav.clientWidth - x - width;
      const bottom = nav.clientHeight - y - height;
      const clip = `inset(${y}px ${right}px ${bottom}px ${x}px round 22px)`;
      if (mask.dataset.target === clip) return;
      mask.toggleAttribute("data-slide", animate && mask.hasAttribute("data-target"));
      mask.dataset.target = clip;
      mask.style.clipPath = clip;
    };

    place(!selected.matches(":focus-visible"));
    const resize = new ResizeObserver(() => place(false));
    resize.observe(nav);
    nav.querySelectorAll("button").forEach((button) => resize.observe(button));
    return () => resize.disconnect();
  }, [tab, enabled]);
  return navigation;
}
