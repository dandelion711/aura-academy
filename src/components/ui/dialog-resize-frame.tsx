import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Measure natural content, never the animated shell, to avoid resize feedback loops. */
export function DialogResizeFrame({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const body = content.current;
    const shell = body?.parentElement;
    if (!body || !shell) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | undefined;
    let previousHeight = shell.offsetHeight;
    let previousWidth = body.offsetWidth;
    let initialized = false;

    const cancel = () => {
      animation?.cancel();
      animation = undefined;
      shell.removeAttribute("data-resizing");
    };
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(shell);
      const naturalHeight =
        body.offsetHeight +
        parseFloat(style.paddingTop) +
        parseFloat(style.paddingBottom) +
        parseFloat(style.borderTopWidth) +
        parseFloat(style.borderBottomWidth);
      const maxHeight = parseFloat(style.maxHeight);
      const nextHeight = Math.min(naturalHeight, Number.isNaN(maxHeight) ? Infinity : maxHeight);
      const widthChanged = previousWidth !== body.offsetWidth;
      previousWidth = body.offsetWidth;

      if (!initialized || motion.matches || widthChanged || shell.dataset.state !== "open") {
        initialized = true;
        cancel();
        previousHeight = nextHeight;
        return;
      }
      if (Math.abs(nextHeight - previousHeight) < 1) return;

      // Read the current interpolated height before interrupting a previous transition.
      const from = animation ? parseFloat(style.height) : previousHeight;
      cancel();
      previousHeight = nextHeight;
      shell.dataset.resizing = "true";
      animation = shell.animate([{ height: `${from}px` }, { height: `${nextHeight}px` }], {
        duration: 260,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      });
      animation.onfinish = () => {
        animation = undefined;
        shell.removeAttribute("data-resizing");
      };
    });
    observer.observe(body);
    motion.addEventListener("change", cancel);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", cancel);
      cancel();
    };
  }, []);

  return (
    <div ref={content} className="ui-dialog-body">
      {children}
    </div>
  );
}
