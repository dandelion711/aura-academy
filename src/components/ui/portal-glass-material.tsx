import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { Button, Menu, type ButtonProps, type GlassProps } from "glisse";
import "glisse/styles.css";
import { GlassPanel } from "./glass-panel";

export const MaterialButton = forwardRef<HTMLButtonElement, ButtonProps>(function MaterialButton(
  { children, icon, ...props },
  forwardedRef,
) {
  const root = useRef<HTMLButtonElement>(null);
  const visual = useRef<HTMLSpanElement>(null);
  useImperativeHandle(forwardedRef, () => root.current!);
  useEffect(() => {
    const button = root.current;
    const face = visual.current;
    if (!button || !face) return;
    // This control has no popup anchor: its entire island shares one gesture.
    const island = button.matches(".student-location-control")
      ? button.closest<HTMLElement>(".student-location-capsule")
      : null;
    const target = island ?? face;
    // Glisse owns the spring. Popup controls move only their inset face so
    // Popper keeps a stationary anchor; the navigation island moves as a unit.
    const paint = () => {
      target.style.scale = button.style.scale;
      target.style.translate = button.style.translate;
    };
    const observer = new MutationObserver(paint);
    observer.observe(button, { attributes: true, attributeFilter: ["style"] });
    paint();
    return () => {
      observer.disconnect();
      if (island) {
        island.style.removeProperty("scale");
        island.style.removeProperty("translate");
      }
    };
  }, []);
  return (
    <Button ref={root} {...props} className={`${props.className ?? ""} aura-stable-button`}>
      <span ref={visual} className="aura-button-visual">
        <span aria-hidden="true" className="aura-button-face" />
        <span className="aura-button-content">
          {icon}
          {children}
        </span>
      </span>
    </Button>
  );
});

export const MaterialSurface = forwardRef<HTMLDivElement, GlassProps & { eager?: boolean }>(
  function MaterialSurface(props, ref) {
    return <GlassPanel ref={ref} {...props} />;
  },
);

// Glisse owns the trigger, shape morph, focus restoration and menu gestures.
// Add the portal's scroll dismissal and keyboard entry/typeahead affordances.
export function MaterialMenu(props: ComponentProps<typeof Menu>) {
  const root = useRef<HTMLDivElement>(null);
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const [settled, setSettled] = useState(false);
  const search = useRef({ text: "", time: 0 });
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let styleObserver: MutationObserver | null = null;
    let observedSurface: HTMLElement | null = null;
    // Menu owns the expanding shell. Mount Glass inside that shell once the
    // morph settles so its rim/lens fit runs at the final size without jitter.
    const syncSurface = () => {
      const next = element.querySelector<HTMLElement>(".lg-menu-surface");
      if (next !== observedSurface) {
        styleObserver?.disconnect();
        styleObserver = null;
        observedSurface = next;
        if (next) {
          const checkSettled = () => setSettled(!next.style.width && !next.style.height);
          checkSettled();
          styleObserver = new MutationObserver(checkSettled);
          styleObserver.observe(next, { attributes: true, attributeFilter: ["style"] });
        } else {
          setSettled(false);
        }
      }
      setSurface(next);
    };
    const observer = new MutationObserver(syncSurface);
    observer.observe(element, { childList: true, subtree: true });
    syncSurface();
    return () => {
      styleObserver?.disconnect();
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const available = props.align === "start" ? innerWidth - rect.left - 12 : rect.right - 12;
      element.style.setProperty("--aura-menu-available-width", `${Math.max(44, available)}px`);
      element.style.setProperty(
        "--aura-menu-max-height",
        `${Math.max(44, innerHeight - rect.top - 12)}px`,
      );
    };
    measure();
    const dismiss = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".lg-menu-card")) return;
      if (element.querySelector('.lg-menu-card[data-phase="open"]')) {
        element.querySelector<HTMLButtonElement>(":scope > .lg-menu > button")?.click();
      }
    };
    window.addEventListener("scroll", dismiss, { capture: true, passive: true });
    window.addEventListener("resize", dismiss);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("resize", measure);
    };
  }, [props.align]);
  return (
    <div
      ref={root}
      className={props.className}
      style={props.style}
      onPointerDownCapture={(event) => {
        // Let a long menu scroll natively on touch; pointer clicks still select.
        if (event.pointerType === "touch" && (event.target as Element).closest(".lg-menu-card")) {
          event.stopPropagation();
        }
      }}
      onKeyDownCapture={(event) => {
        const trigger = root.current?.querySelector<HTMLButtonElement>(
          ":scope > .lg-menu > button",
        );
        if (!trigger) return;
        if (event.target === trigger && ["ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault();
          trigger.click();
          if (event.key === "ArrowUp")
            requestAnimationFrame(() => {
              const rows = root.current?.querySelectorAll<HTMLButtonElement>(
                ".lg-menu-item:not(:disabled)",
              );
              rows?.[rows.length - 1]?.focus();
            });
          return;
        }
        if (!(event.target as Element).closest(".lg-menu-card")) return;
        if (event.key === "Tab") {
          root.current?.querySelectorAll<HTMLButtonElement>(".lg-menu-item").forEach((row) => {
            row.tabIndex = -1;
          });
          trigger.focus({ preventScroll: true });
        } else if (
          event.key.length === 1 &&
          event.key !== " " &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey
        ) {
          const now = performance.now();
          const text =
            now - search.current.time < 700 ? search.current.text + event.key : event.key;
          search.current = { text, time: now };
          const query = new Set(text.toLocaleLowerCase()).size === 1 ? text[0] : text;
          const rows = [
            ...root.current!.querySelectorAll<HTMLButtonElement>(".lg-menu-item:not(:disabled)"),
          ];
          const current = rows.indexOf(document.activeElement as HTMLButtonElement);
          const ordered = [...rows.slice(current + 1), ...rows.slice(0, current + 1)];
          ordered
            .find((row) =>
              row.textContent?.trim().toLocaleLowerCase().startsWith(query.toLocaleLowerCase()),
            )
            ?.focus();
          event.preventDefault();
        }
      }}
    >
      <Menu {...props} className="aura-menu-engine" style={undefined} />
      {surface &&
        createPortal(
          settled ? (
            <MaterialSurface eager className="aura-menu-material" aria-hidden="true" />
          ) : (
            <div className="lg-glass aura-menu-material" aria-hidden="true" />
          ),
          surface,
        )}
    </div>
  );
}
