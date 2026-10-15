import { useLayoutEffect, useRef } from "react";
import { config, useSpring } from "@react-spring/web";

type ResizeSession = {
  element: HTMLDivElement;
  inset: number;
  updateTarget: (height: number) => void;
  atRest: () => boolean;
  release: () => void;
};

const sessions = new Set<ResizeSession>();
let probeFrame = 0;

/** A grid's automatic heights are meaningful only when all its animated heights are removed. */
function scheduleProbe() {
  if (probeFrame || !sessions.size) return;
  probeFrame = requestAnimationFrame(() => {
    probeFrame = 0;
    const batch = [...sessions].map((session) => ({
      session,
      height: session.element.style.height,
    }));
    batch.forEach(({ session }) => session.element.style.removeProperty("height"));
    const targets = batch.map(
      ({ session }) => session.element.getBoundingClientRect().height - session.inset,
    );
    // Restore every current height before starting springs or allowing a paint.
    batch.forEach(({ session, height }) => {
      session.element.style.height = height;
    });
    batch.forEach(({ session }, index) => session.updateTarget(targets[index]));

    // Releasing one grid item early would stretch it to a still-moving neighbor.
    // The entire measured layout must be at rest before any item returns to auto.
    if (sessions.size && [...sessions].every((session) => session.atRest())) {
      [...sessions].forEach((session) => session.release());
    }
  });
}

function unregister(session: ResizeSession) {
  sessions.delete(session);
  if (!sessions.size) {
    cancelAnimationFrame(probeFrame);
    probeFrame = 0;
  } else {
    scheduleProbe();
  }
}

/** Bridge the loading shell to its real size without scaling text or delaying content. */
export function useWidgetResize(ready: boolean) {
  const shell = useRef<HTMLDivElement>(null);
  const loadingSize = useRef<{ height: number; width: number } | null>(null);
  const [springs, api] = useSpring(() => ({ height: 0 }), []);

  useLayoutEffect(() => {
    const element = shell.current;
    if (!element) return;

    if (!ready) {
      const measure = () => {
        const { height, width } = element.getBoundingClientRect();
        loadingSize.current = { height, width };
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }

    const from = loadingSize.current;
    loadingSize.current = null;
    // Cached data should appear immediately, including during Strict Mode's effect replay.
    if (!from) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const to = element.getBoundingClientRect();
    if (reduced.matches || from.height <= 0 || Math.abs(from.width - to.width) > 1) return;

    const style = getComputedStyle(element);
    const content = element.querySelector<HTMLElement>(":scope > .widget-content");
    if (!content) return;
    // CSS height uses the CSS box, whereas DOM measurements include padding and borders.
    const inset =
      style.boxSizing === "border-box"
        ? 0
        : parseFloat(style.paddingTop) +
          parseFloat(style.paddingBottom) +
          parseFloat(style.borderTopWidth) +
          parseFloat(style.borderBottomWidth);
    element.dataset.resizing = "true";
    element.style.height = `${from.height - inset}px`;
    let disposed = false;
    let atRest = false;
    let targetHeight: number | null = null;
    const requestProbe = () => scheduleProbe();
    const finish = () => {
      if (disposed) return;
      disposed = true;
      api.stop(true);
      element.style.removeProperty("height");
      element.removeAttribute("data-resizing");
      observer.disconnect();
      mutations.disconnect();
      content.removeEventListener("load", requestProbe, true);
      document.fonts?.removeEventListener("loadingdone", requestProbe);
      reduced.removeEventListener("change", onPreference);
      unregister(session);
    };
    const onPreference = () => {
      if (reduced.matches) finish();
    };
    // A breakpoint change should immediately return control to responsive layout.
    const observer = new ResizeObserver(() => {
      if (Math.abs(element.getBoundingClientRect().width - to.width) > 1) finish();
    });
    const run = (initial = false) => {
      atRest = false;
      api.start({
        ...(initial ? { from: { height: from.height - inset } } : {}),
        to: { height: targetHeight! },
        reset: initial,
        // Retarget the same spring without resetting its position or velocity.
        config: { ...config.default, mass: 1, clamp: false, precision: 0.01, restVelocity: 0.01 },
        onChange: () => {
          if (!disposed) element.style.height = `${springs.height.get()}px`;
        },
        onRest: (result) => {
          if (result.finished && !disposed) {
            atRest = true;
            scheduleProbe();
          }
        },
      });
    };
    const session: ResizeSession = {
      element,
      inset,
      release: finish,
      atRest: () => atRest,
      updateTarget: (naturalHeight) => {
        if (disposed) return;
        if (targetHeight === null) {
          targetHeight = naturalHeight;
          if (Math.abs(naturalHeight - (from.height - inset)) <= 0.25) {
            api.set({ height: naturalHeight });
            atRest = true;
          } else {
            run(true);
          }
        } else if (Math.abs(naturalHeight - targetHeight) > 0.25) {
          targetHeight = naturalHeight;
          run();
        }
      },
    };
    const mutations = new MutationObserver(requestProbe);
    // Ignore animated style attributes, which would otherwise force layout every frame.
    mutations.observe(content, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "open"],
    });
    content.addEventListener("load", requestProbe, true);
    document.fonts?.addEventListener("loadingdone", requestProbe);
    observer.observe(element);
    reduced.addEventListener("change", onPreference);
    sessions.add(session);
    scheduleProbe();
    return finish;
  }, [ready, api, springs.height]);

  return shell;
}
