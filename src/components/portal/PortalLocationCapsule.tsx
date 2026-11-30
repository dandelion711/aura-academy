import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { GlassSurface } from "@/components/ui/portal-glass";
import { cn } from "@/lib/utils";
import { useSpring } from "@react-spring/web";

// Glisse Menu's shape springs: github.com/0kzh/glisse/blob/main/src/menu.tsx.
// Its internal createSpring is private; use our existing spring runtime with
// the same unit mass, stiffness/tension and damping/friction.
const menuExpand = { mass: 1, tension: 600, friction: 46, clamp: true, precision: 0.01 };
const menuContract = { mass: 1, tension: 900, friction: 57, clamp: true, precision: 0.01 };

// Keep navigation and text native; only the Glisse material changes shape.
export function PortalLocationCapsule({
  children,
  className = "",
  ...props
}: ComponentPropsWithoutRef<"div">) {
  const root = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const [springs, api] = useSpring(() => ({ width: 0, height: 0 }), []);

  useLayoutEffect(() => {
    const element = root.current;
    const material = face.current;
    if (!element || !material) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Pointer stretch transforms the island; measure its natural layout size.
    const measure = () =>
      element.getClientRects().length
        ? {
            width: parseFloat(getComputedStyle(element).width),
            height: parseFloat(getComputedStyle(element).height),
          }
        : { width: 0, height: 0 };
    let target = measure();
    const paint = () => {
      material.style.width = `${springs.width.get()}px`;
      material.style.height = `${springs.height.get()}px`;
    };
    const snap = () => {
      api.stop();
      api.set({ width: target.width, height: target.height });
      paint();
      delete element.dataset.resizing;
    };
    snap();
    const observer = new ResizeObserver(() => {
      const next = measure();
      if (next.width === target.width && next.height === target.height) return;
      const hidden = next.width <= 0 || target.width <= 0;
      target = next;
      if (hidden || reducedMotion.matches || document.hidden) {
        snap();
        return;
      }
      element.dataset.resizing = "true";
      // Retarget the same springs, preserving position and velocity. As in
      // Menu, resize the isolated face itself so its rounded ends stay round.
      api.start({
        width: target.width,
        height: target.height,
        config: target.width < springs.width.get() ? menuContract : menuExpand,
        onChange: paint,
        onRest: (result) => {
          if (result.finished) delete element.dataset.resizing;
        },
      });
    });
    observer.observe(element);
    reducedMotion.addEventListener("change", snap);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", snap);
      api.stop();
    };
  }, [api, springs.width, springs.height]);

  return (
    <div ref={root} className={cn("student-location-capsule", className)} {...props}>
      <div ref={face} aria-hidden="true" className="student-location-face">
        <GlassSurface className="student-location-material" />
      </div>
      {children}
    </div>
  );
}
