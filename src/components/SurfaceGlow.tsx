import { useEffect, useRef } from "react";

const surfaces =
  ".surface-hover, .portal-card-hover, .portal-metric-action, .widget-boundary.portal-card";
const groups =
  '[data-surface-glow-group], [role="dialog"], [role="alertdialog"], #portal-content, #certificate-content, main';
const unavailable =
  ':disabled, [aria-disabled="true"], [aria-busy="true"], [data-ready="false"], [data-resizing="true"], [data-widget-transition], [inert], [hidden], .portal-app-snapshots, .portal-app-source';
const reach = 140;
const maxLights = 8;

type Surface = {
  card: HTMLElement;
  bounds: DOMRect;
  visible: { left: number; right: number; top: number; bottom: number };
  radius: string;
  clip: string;
  dark: boolean;
};
type Light = {
  node: HTMLDivElement;
  spot: HTMLElement;
  reflection: HTMLElement;
  cancelRelease?: () => void;
};

function visualCard(card: HTMLElement) {
  return card.matches(".portal-metric-action")
    ? (card.querySelector<HTMLElement>(".portal-card") ?? card)
    : card;
}

function measure(card: HTMLElement): Surface | null {
  if (card.closest(unavailable)) return null;
  const bounds = card.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const style = getComputedStyle(card);
  if (style.visibility === "hidden" || style.opacity === "0") return null;
  let top = 0;
  let left = 0;
  let right = innerWidth;
  let bottom = innerHeight;
  for (let parent = card.parentElement; parent; parent = parent.parentElement) {
    const parentStyle = getComputedStyle(parent);
    const clipX = /auto|scroll|hidden|clip/.test(parentStyle.overflowX);
    const clipY = /auto|scroll|hidden|clip/.test(parentStyle.overflowY);
    if (!clipX && !clipY) continue;
    const rect = parent.getBoundingClientRect();
    if (clipX) {
      left = Math.max(left, rect.left);
      right = Math.min(right, rect.right);
    }
    if (clipY) {
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
  }
  const visible = {
    left: Math.max(left, bounds.left),
    right: Math.min(right, bounds.right),
    top: Math.max(top, bounds.top),
    bottom: Math.min(bottom, bounds.bottom),
  };
  if (visible.left >= visible.right || visible.top >= visible.bottom) return null;
  const rgb = style.backgroundColor.startsWith("rgb")
    ? style.backgroundColor.match(/[\d.]+/g)?.map(Number)
    : undefined;
  return {
    card,
    bounds,
    visible,
    radius: style.borderRadius,
    clip: `inset(${Math.max(0, top - bounds.top)}px ${Math.max(0, bounds.right - right)}px ${Math.max(0, bounds.bottom - bottom)}px ${Math.max(0, left - bounds.left)}px)`,
    dark:
      card.matches(".portal-next-lesson") ||
      Boolean(card.closest(".dark")) ||
      Boolean(rgb && (rgb[3] ?? 1) > 0.5 && rgb[0] * 0.21 + rgb[1] * 0.72 + rgb[2] * 0.07 < 110),
  };
}

function placeLight(node: HTMLElement, surface: Surface) {
  const { bounds } = surface;
  node.style.width = `${bounds.width}px`;
  node.style.height = `${bounds.height}px`;
  node.style.transform = `translate3d(${bounds.x}px, ${bounds.y}px, 0)`;
  node.style.borderRadius = surface.radius;
  node.style.clipPath = surface.clip;
  node.dataset.dark = String(surface.dark);
}

function createLight(host: HTMLElement, surface: Surface): Light {
  const node = document.createElement("div");
  node.className = "surface-reveal";
  node.setAttribute("aria-hidden", "true");
  node.inert = true;
  node.innerHTML =
    '<div class="surface-reveal-wash"><span class="surface-reveal-spot"></span></div><div class="surface-reveal-rim"><span class="surface-reveal-reflection"></span></div>';
  placeLight(node, surface);
  host.append(node);
  return {
    node,
    spot: node.querySelector<HTMLElement>(".surface-reveal-spot")!,
    reflection: node.querySelector<HTMLElement>(".surface-reveal-reflection")!,
  };
}

/** One pointer light projected onto the hovered surface and nearby card rims. */
export function SurfaceGlow() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = layer.current;
    if (!host) return;
    const pointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const quiet = window.matchMedia(
      "(forced-colors: active), (prefers-reduced-transparency: reduce), (prefers-contrast: more)",
    );
    const lights = new Map<HTMLElement, Light>();
    let context: HTMLElement | null = null;
    let pendingGroup: HTMLElement | null = null;
    let hovered: HTMLElement | null = null;
    let active: HTMLElement | null = null;
    let cards: Surface[] = [];
    let frame = 0;
    let x = 0;
    let y = 0;

    const release = (card: HTMLElement, light: Light) => {
      delete light.node.dataset.visible;
      delete light.node.dataset.hovered;
      if (light.cancelRelease) return;
      // Keep the actual layer until its fade finishes. Re-entry cancels cleanup
      // and lets the CSS transition reverse from its current brightness.
      const finish = () => {
        light.cancelRelease?.();
        lights.delete(card);
        light.node.remove();
      };
      const ended = (event: TransitionEvent) => {
        if (event.target === light.node && event.propertyName === "opacity") finish();
      };
      const timer = window.setTimeout(finish, 250);
      light.node.addEventListener("transitionend", ended);
      light.cancelRelease = () => {
        window.clearTimeout(timer);
        light.node.removeEventListener("transitionend", ended);
        light.cancelRelease = undefined;
      };
    };
    const hide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      active = hovered = context = pendingGroup = null;
      cards = [];
      lights.forEach((light, card) => release(card, light));
      observer.disconnect();
    };
    const observer = new MutationObserver((records) => {
      // Our light layers live outside React's cards and must not invalidate themselves.
      const group = context;
      if (
        group &&
        (!group.isConnected ||
          records.some(
            (record) =>
              !host.contains(record.target) &&
              (group.contains(record.target) || record.target.contains(group)),
          ))
      )
        hide();
    });
    const paint = () => {
      frame = 0;
      const group = pendingGroup;
      if (!group?.isConnected || group.closest(unavailable) || !pointer.matches || quiet.matches) {
        hide();
        return;
      }
      const refreshed = context !== group;
      if (refreshed) {
        // Read visible card geometry once per interaction/layout change, before writes.
        const candidates = Array.from(group.querySelectorAll<HTMLElement>(surfaces));
        if (group.matches(surfaces)) candidates.unshift(group);
        cards = Array.from(new Set(candidates.map(visualCard)))
          .filter((card) => {
            const owner = card.closest(groups);
            return !owner || owner === group;
          })
          .map(measure)
          .filter((card): card is Surface => Boolean(card));
        observer.disconnect();
        context = group;
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            "disabled",
            "aria-disabled",
            "aria-busy",
            "data-ready",
            "data-resizing",
            "data-widget-transition",
            "inert",
            "hidden",
            "open",
          ],
        });
      }
      // All rims sample the same viewport light position, including in the gaps.
      const nearby = cards
        .map((surface) => {
          const rect = surface.visible;
          const dx = Math.max(rect.left - x, 0, x - rect.right);
          const dy = Math.max(rect.top - y, 0, y - rect.bottom);
          return { surface, distance: Math.hypot(dx, dy) };
        })
        .filter(
          ({ surface, distance }) =>
            (reduced.matches ? surface.card === hovered : distance < reach) &&
            !(hovered && surface.card !== hovered && surface.card.contains(hovered)),
        )
        .sort((a, b) =>
          a.surface.card === hovered
            ? -1
            : b.surface.card === hovered
              ? 1
              : a.distance - b.distance,
        )
        .slice(0, maxLights);
      const selected = new Set(nearby.map(({ surface }) => surface.card));
      lights.forEach((light, card) => {
        if (!selected.has(card)) release(card, light);
      });
      for (const { surface } of nearby) {
        let light = lights.get(surface.card);
        if (!light) {
          light = createLight(host, surface);
          lights.set(surface.card, light);
        } else {
          light.cancelRelease?.();
          if (refreshed) placeLight(light.node, surface);
        }
        const localX = reduced.matches ? surface.bounds.width / 2 : x - surface.bounds.x;
        const localY = reduced.matches ? surface.bounds.height / 2 : y - surface.bounds.y;
        light.spot.style.transform = `translate3d(${localX - 181}px, ${localY - 181}px, 0)`;
        light.reflection.style.transform = `translate3d(${localX - 140}px, ${localY - 140}px, 0)`;
        light.node.dataset.hovered = String(surface.card === hovered);
        light.node.dataset.visible = "true";
      }
      active = hovered;
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.buttons || !pointer.matches || quiet.matches) {
        hide();
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest(unavailable)) {
        hide();
        return;
      }
      const card = target.closest<HTMLElement>(surfaces);
      hovered = card ? visualCard(card) : null;
      pendingGroup = target.closest<HTMLElement>(groups) ?? card?.parentElement ?? null;
      if (!pendingGroup) {
        hide();
        return;
      }
      if (reduced.matches && hovered === active && context === pendingGroup) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", hide);
    document.addEventListener("pointercancel", hide);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", hide, true);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("load", hide, true);
    document.fonts.addEventListener("loadingdone", hide);
    window.addEventListener("blur", hide);
    window.addEventListener("resize", hide);
    pointer.addEventListener("change", hide);
    reduced.addEventListener("change", hide);
    quiet.addEventListener("change", hide);
    return () => {
      hide();
      lights.forEach((light) => {
        light.cancelRelease?.();
        light.node.remove();
      });
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", hide);
      document.removeEventListener("pointercancel", hide);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", hide, true);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("load", hide, true);
      document.fonts.removeEventListener("loadingdone", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
      pointer.removeEventListener("change", hide);
      reduced.removeEventListener("change", hide);
      quiet.removeEventListener("change", hide);
    };
  }, []);

  return <div ref={layer} className="surface-reveal-host" aria-hidden="true" inert />;
}
