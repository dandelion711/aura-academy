import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import type { PageEntranceMode } from "./use-page-entrance";
import type { PortalNavigation, PortalNavigationOptions } from "./use-portal-location";
import { useRouter } from "@tanstack/react-router";
import { useSpring } from "@react-spring/web";
import { prepareWidgetAnimation } from "@/lib/widget-animation-preparation";
import {
  mix,
  smooth,
  unit,
  widgetBackdropClip,
  widgetCloseTravelSpring,
  widgetCloseZoomSpring,
  widgetTravelSpring,
  widgetWindowGeometry,
  widgetZoomSpring,
} from "@/lib/widget-navigation-motion";

import {
  captureWidgetWallpaper,
  createWidgetWallpaper,
  updateWidgetWallpaper,
  type WidgetWallpaper,
} from "@/lib/widget-wallpaper";

let snapshotSequence = 0;

type Snapshot = { element: HTMLElement; scroll: number; width: number; height: number };
type Origin = {
  key: string;
  selector?: string;
  scroll: number;
  view?: string;
  animate: boolean;
  wallpaper?: WidgetWallpaper | null;
  retargeted?: boolean;
};
type Pending = {
  direction: "open" | "close";
  page: Snapshot;
  card?: HTMLElement;
  bounds?: DOMRect;
};

function snapshot(element: HTMLElement): Snapshot {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  // Preserve SVG paint/clip references while giving snapshots their own ID namespace.
  copy
    .querySelectorAll(
      ".portal-app-snapshots, .portal-app-source, .portal-app-elevation, .portal-app-contact-shadow",
    )
    .forEach((node) => node.remove());
  const prefix = `portal-snapshot-${++snapshotSequence}`;
  const ids = new Map<string, string>();
  [copy, ...copy.querySelectorAll<HTMLElement>("[id]")].forEach((node) => {
    if (node.id) {
      ids.set(node.id, `${prefix}-${node.id}`);
      node.id = ids.get(node.id)!;
    }
  });
  copy.querySelectorAll("*").forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      let value = attr.value;
      if (!value.includes("url(#") && !value.startsWith("#")) continue;
      value = value.replace(/url\(#([^)]*)\)/g, (match, id: string) =>
        ids.has(id) ? `url(#${ids.get(id)})` : match,
      );
      if (value.startsWith("#") && ids.has(value.slice(1))) value = `#${ids.get(value.slice(1))}`;
      if (value !== attr.value) node.setAttribute(attr.name, value);
    }
  });
  const computed = getComputedStyle(element);
  copy.style.padding = computed.padding;
  if (element.matches(".portal-card")) {
    copy.style.background = computed.background;
    copy.style.boxShadow = computed.boxShadow;
    copy.style.borderRadius = computed.borderRadius;
    copy.style.border = computed.border;
  }
  // A transformed snapshot still needs to be laid out at its original, unscaled size.
  copy.style.transform = "none";
  copy.style.opacity = "1";
  copy.style.clipPath = "none";
  delete copy.dataset.widgetTransition;
  return {
    element: copy,
    scroll: window.scrollY,
    width: element.offsetWidth,
    height: element.offsetHeight,
  };
}

function findTrigger(root: HTMLElement, key: string, selector?: string) {
  if (key) {
    const match = Array.from(root.querySelectorAll<HTMLElement>("[data-widget-open]")).find(
      (element) => element.dataset.widgetOpen === key,
    );
    if (match || !selector) return match;
  }
  return selector ? (root.querySelector<HTMLElement>(selector) ?? undefined) : undefined;
}
function cardFor(trigger: HTMLElement) {
  return trigger.closest<HTMLElement>(".portal-card") ?? trigger;
}

/** A source-matched, workflow window. DOM snapshots never mount another data-fetching screen. */
export function useWidgetNavigation(
  main: RefObject<HTMLElement | null>,
  viewKey: string,
  active: string,
  standaloneView?: string,
  activeWidgetSelector?: string,
) {
  const router = useRouter();
  const [springs, api] = useSpring(() => ({ expansion: 0, travel: 0 }), []);
  const [widgetView, setWidgetView] = useState<string | null>(null);
  const origin = useRef<Origin | null>(null);
  const pending = useRef<Pending | null>(null);
  const switching = useRef<string | null>(null);
  const launchers = useRef<{ trigger: HTMLElement; wallpaper: WidgetWallpaper | null }[]>([]);
  const previous = useRef("");
  const entrance = useRef<{ viewKey: string; mode: PageEntranceMode }>({ viewKey, mode: "normal" });
  const entranceMode: PageEntranceMode =
    entrance.current.viewKey === viewKey
      ? entrance.current.mode
      : active === "overview"
        ? "skip"
        : switching.current === active
          ? "skip"
          : pending.current?.direction === "open"
            ? "widget"
            : "normal";
  const running = useRef<{ dispose: (stop?: boolean) => void } | null>(null);
  const pointer = useRef(false);
  const [selection, setSelection] = useState<{
    id: string;
    selector: string;
    animate: boolean;
    navigate: (id: string, options?: PortalNavigationOptions) => void;
  } | null>(null);
  const wallpaperLayer = useRef<HTMLElement | null>(null);
  const sceneLayer = useRef<HTMLElement | null>(null);
  const releaseWallpaper = () => {
    const layer = wallpaperLayer.current;
    if (layer) {
      delete layer.parentElement?.parentElement?.dataset.widgetWallpaper;
      layer.remove();
    }
    wallpaperLayer.current = null;
    sceneLayer.current?.remove();
    sceneLayer.current = null;
  };

  const prepareOpen = (trigger: HTMLElement, animate: boolean) => {
    const root = main.current;
    const shell = root?.closest<HTMLElement>(".portal-surface");
    if (!root?.contains(trigger) || !shell || trigger.closest('[data-ready="false"]')) return;
    const card = cardFor(trigger);
    // Keep only launcher identity and material, never stale geometry or screen
    // copies. Workflow switches can then keep the current window expanded.
    launchers.current = Array.from(root.querySelectorAll<HTMLElement>("[data-widget-open]")).map(
      (node) => ({
        trigger: node.cloneNode(false) as HTMLElement,
        wallpaper: captureWidgetWallpaper(shell, cardFor(node)),
      }),
    );
    origin.current = {
      key: trigger.dataset.widgetOpen ?? "",
      scroll: window.scrollY,
      animate,
      wallpaper: captureWidgetWallpaper(shell, card),
    };
    pending.current = {
      direction: "open",
      page: snapshot(root),
      card: snapshot(card).element,
      bounds: card.getBoundingClientRect(),
    };
  };
  const onPointerDownCapture = () => {
    pointer.current = true;
  };
  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    pointer.current = event.detail > 0;
    if (active !== "overview" || !(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLElement>("[data-widget-open]");
    if (trigger) {
      setSelection(null);
      prepareOpen(trigger, pointer.current);
    }
  };
  const navigate = (
    id: string,
    selector: string | undefined,
    onNavigate: (id: string, options?: PortalNavigationOptions) => void,
    open: PortalNavigation["open"],
  ) => {
    setSelection(null);
    switching.current = null;
    // Selecting the open widget again must not discard its scene or interrupt it.
    if (id === active && (origin.current?.view === active || active === standaloneView)) return;
    // Inbox has no Overview card to expand from or dismiss into. Keep it in
    // the workflow scene so leaving it can swap content without a new launch.
    if (id === standaloneView) {
      running.current?.dispose();
      pending.current = null;
      origin.current = null;
      switching.current = id;
      onNavigate(id);
      return;
    }
    if (
      selector &&
      active !== "overview" &&
      (origin.current?.view === active || active === standaloneView)
    ) {
      running.current?.dispose();
      pending.current = null;
      const launcher = launchers.current.find(({ trigger }) => trigger.matches(selector));
      const key = launcher?.trigger.dataset.widgetOpen;
      const shell = main.current?.closest<HTMLElement>(".portal-surface");
      origin.current = {
        ...origin.current,
        view: id,
        key: key ?? origin.current?.key ?? "",
        scroll: origin.current?.scroll ?? 0,
        animate: origin.current?.animate ?? false,
        wallpaper: launcher?.wallpaper ?? (shell ? captureWidgetWallpaper(shell) : null),
        retargeted: true,
      };
      switching.current = id;
      // Performance rows select a cohort as part of their widget destination.
      const performanceCohort = key?.startsWith("performance:") ? key.slice(12) : "";
      open({
        view: id,
        ...(performanceCohort && performanceCohort !== "all" ? { cohort: performanceCohort } : {}),
      });
      return;
    }
    if (selector) {
      running.current?.dispose();
      pending.current = null;
      setSelection({
        id,
        selector,
        animate: pointer.current,
        navigate: onNavigate,
      });
      // Rebuild the real overview before measuring the next widget. This also
      // works after a direct URL load, rotation, or a change in overview data.
      if (active !== "overview") onNavigate("overview", { resetScroll: false, replace: true });
      return;
    }
    if (id === "overview" && active !== "overview" && main.current) {
      if (!origin.current && activeWidgetSelector) {
        const shell = main.current.closest<HTMLElement>(".portal-surface");
        origin.current = {
          key: "",
          selector: activeWidgetSelector,
          scroll: 0,
          view: active,
          animate: pointer.current,
          wallpaper: shell ? captureWidgetWallpaper(shell) : null,
          retargeted: true,
        };
      }
      if (origin.current) {
        origin.current.animate = pointer.current;
        pending.current = { direction: "close", page: snapshot(main.current) };
        onNavigate(id, { resetScroll: false });
        return;
      }
    }
    running.current?.dispose();
    releaseWallpaper();
    pending.current = null;
    origin.current = null;
    setWidgetView(null);
    onNavigate(id);
  };

  useLayoutEffect(() => {
    const sceneKey = `${viewKey}/${standaloneView ?? ""}`;
    if (previous.current === sceneKey) return;
    previous.current = sceneKey;
    entrance.current = { viewKey, mode: entranceMode };
    const request = pending.current;
    pending.current = null;
    const source = origin.current;
    const root = main.current;
    const shell = root?.closest<HTMLElement>(".portal-surface");
    const liveFrame = root?.closest<HTMLElement>(".portal-app-frame");
    const reversing = Boolean(running.current);
    running.current?.dispose(false);
    if (switching.current === active || active === standaloneView) {
      switching.current = null;
      releaseWallpaper();
      if (!root || !shell || !liveFrame) return;
      setWidgetView(active);
      const material =
        active === standaloneView ? captureWidgetWallpaper(shell) : source?.wallpaper;
      if (material) {
        const wallpaper = createWidgetWallpaper(material, shell);
        const scene = createWidgetWallpaper(material, shell);
        liveFrame.dataset.widgetWallpaper = material.dark ? "dark" : "light";
        root.parentElement!.prepend(wallpaper);
        wallpaperLayer.current = wallpaper;
        scene.classList.add("portal-widget-wallpaper-scene");
        scene.style.opacity = "1";
        shell.append(scene);
        sceneLayer.current = scene;
      }
      window.scrollTo({ top: 0, behavior: "instant" });
      root.focus({ preventScroll: true });
      return;
    }
    if (request || active !== source?.view) releaseWallpaper();
    if (!root || !shell || !liveFrame) return;
    if (!request || !source || (request.direction === "close" && active !== "overview")) {
      if (active !== source?.view) {
        origin.current = null;
        setWidgetView(null);
      }
      return;
    }
    const opening = request.direction === "open";
    if (opening) {
      source.view = active;
      setWidgetView(active);
      window.scrollTo({ top: 0, behavior: "instant" });
    } else {
      setWidgetView(null);
      window.scrollTo({ top: source.scroll, behavior: "instant" });
    }
    const trigger = findTrigger(root, source.key, source.selector);
    const currentCard = trigger ? cardFor(trigger) : null;
    if (!opening && source.retargeted && currentCard) {
      currentCard.scrollIntoView({ block: "nearest", behavior: "instant" });
      source.scroll = window.scrollY;
    }
    const bounds = request.bounds ?? currentCard?.getBoundingClientRect();
    const tile = request.card ?? (currentCard ? snapshot(currentCard).element : null);
    if (!bounds || !tile || bounds.width <= 0 || bounds.height <= 0) {
      origin.current = null;
      root.focus({ preventScroll: true });
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const spatial = source.animate && !reduced.matches;
    const transparentCanvas =
      getComputedStyle(shell).getPropertyValue("--portal-app-canvas").trim() === "transparent";
    const toolbar = shell.querySelector<HTMLElement>(
      ":scope > .portal-frame > :is(.portal-toolbar, .student-chrome)",
    );
    // Match the actual flow box, including any reserved native scrollbar gutter.
    const flowBounds = liveFrame.getBoundingClientRect();
    const left = flowBounds.left;
    let top = toolbar?.getBoundingClientRect().bottom ?? 0;
    const windowWidth = window.innerWidth;
    const viewport = { width: flowBounds.width, height: window.innerHeight - top };
    const localBounds = {
      left: bounds.left - left,
      top: bounds.top - top,
      width: bounds.width,
      height: bounds.height,
    };
    let initialScale = Math.max(bounds.width / viewport.width, bounds.height / viewport.height);
    const radius =
      parseFloat(
        currentCard ? getComputedStyle(currentCard).borderRadius : tile.style.borderRadius,
      ) || 22;
    const host = document.createElement("div");
    host.className = "portal-app-snapshots";
    host.inert = true;
    host.setAttribute("aria-hidden", "true");
    Object.assign(host.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${viewport.width}px`,
      height: `${viewport.height}px`,
    });
    shell.append(host);
    const backdrop = document.createElement("div");
    backdrop.className = "portal-app-backdrop";
    const overview = opening ? request.page : snapshot(root);
    const overviewCard = findTrigger(overview.element, source.key);
    if (overviewCard) cardFor(overviewCard).style.visibility = "hidden";
    Object.assign(overview.element.style, {
      position: "absolute",
      top: `${-overview.scroll}px`,
      left: `${(viewport.width - overview.width) / 2}px`,
      width: `${overview.width}px`,
      height: `${overview.height}px`,
      margin: "0",
    });
    // The animated clip creates a backdrop root. Give its glass cards a raw
    // wallpaper to sample immediately, rather than the tinted workflow scene
    // outside that root (which makes blur appear only after dismissal settles).
    const overviewWallpaper = source.wallpaper ? document.createElement("div") : null;
    if (overviewWallpaper) {
      overviewWallpaper.className = "portal-overview-wallpaper";
      Object.assign(overviewWallpaper.style, {
        position: "absolute",
        left: `${-left}px`,
        top: `${-top}px`,
        width: `${window.innerWidth}px`,
        height: `${window.innerHeight}px`,
      });
      const image = document.createElement("div");
      Object.assign(image.style, {
        position: "absolute",
        inset: source.wallpaper!.inset,
        background: source.wallpaper!.background,
      });
      overviewWallpaper.append(image);
      backdrop.append(overviewWallpaper);
    }
    backdrop.append(overview.element);
    host.append(backdrop);
    const scrim = document.createElement("div");
    scrim.className = "portal-app-depth";
    host.append(scrim);
    const frame = opening ? liveFrame : document.createElement("div");
    // This local surface follows the window, not the stationary wallpaper host.
    frame.dataset.portalSurface = "widget";
    const mask = opening ? root.parentElement! : document.createElement("div");
    const page = opening ? root : request.page.element;
    const wallpaper = source.wallpaper ? createWidgetWallpaper(source.wallpaper, shell) : null;
    const scene = source.wallpaper ? createWidgetWallpaper(source.wallpaper, shell) : null;
    if (scene) {
      scene.classList.add("portal-widget-wallpaper-scene");
      shell.append(scene);
      sceneLayer.current = scene;
    }
    if (wallpaper) {
      frame.dataset.widgetWallpaper = source.wallpaper!.dark ? "dark" : "light";
      mask.prepend(wallpaper);
      if (opening) wallpaperLayer.current = wallpaper;
      // The material is already baked into the wallpaper plane; don't tint it twice.
      const face = tile.querySelector<HTMLElement>(".overview-widget-material");
      if (face)
        Object.assign(face.style, {
          backgroundColor: tile.classList.contains("portal-next-lesson") ? "" : "transparent",
          backdropFilter: "none",
          webkitBackdropFilter: "none",
          boxShadow: "none",
        });
    }
    if (!opening) {
      frame.className = "portal-app-window";
      mask.className = "portal-app-mask";
      frame.append(mask);
      mask.append(page);
      host.append(frame);
      Object.assign(page.style, {
        position: "absolute",
        top: `${-request.page.scroll}px`,
        left: `${(viewport.width - request.page.width) / 2}px`,
        width: `${request.page.width}px`,
        maxWidth: "none",
        margin: "0",
      });
    }
    const savedFrameStyle = frame.getAttribute("style");
    const savedRootStyle = root.getAttribute("style");
    // Wallpaper-backed spatial dismissal can uncover the native overview.
    // Other modes retain the snapshot fallback; opacity keeps its hidden live
    // hit targets available so a click can still reverse dismissal.
    const nativeOverview = !opening && spatial && Boolean(scene) && transparentCanvas;
    if (nativeOverview) {
      // Keep the actual overview painted throughout dismissal. The opaque
      // shrinking scene covers it locally; no cloned overview needs a handoff.
      backdrop.style.visibility = "hidden";
      scene!.style.zIndex = "13";
    } else if (!opening && transparentCanvas) root.style.opacity = "0";
    // Fixing the live window must not collapse the document and remove its scrollbar.
    // Follow late content sizing outside the animation's per-frame paint function.
    const footprint = opening ? document.createElement("div") : null;
    const footprintObserver = opening
      ? new ResizeObserver(([entry]) => {
          if (footprint && entry)
            footprint.style.height = `${entry.borderBoxSize[0]?.blockSize ?? root.offsetHeight}px`;
        })
      : null;
    if (footprint) {
      footprint.className = "portal-app-footprint";
      footprint.setAttribute("aria-hidden", "true");
      footprint.style.height = `${flowBounds.height}px`;
      frame.before(footprint);
      footprintObserver?.observe(root);
    }
    Object.assign(frame.style, {
      position: opening ? "fixed" : "absolute",
      top: opening ? `${top}px` : "0",
      left: opening ? `${left}px` : "0",
      width: `${viewport.width}px`,
      height: `${viewport.height}px`,
      minHeight: "0",
      zIndex: "15",
      transformOrigin: "0 0",
      willChange: spatial ? "transform" : "opacity",
    });
    frame.dataset.widgetTransition = request.direction;
    // A card's white/navy color belongs to the source layer, not the workflow gutters.
    frame.dataset.widgetEntrance = spatial ? "waiting" : "skip";
    const elevation = document.createElement("div");
    elevation.className = "portal-app-elevation";
    frame.prepend(elevation);
    // The source lives inside the rounded clip, which also clips its outer shadow.
    // Reconstruct that shadow outside the clip and hand it back to the real card.
    const contactShadow = document.createElement("div");
    contactShadow.className = "portal-app-contact-shadow";
    Object.assign(contactShadow.style, {
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      borderRadius: `${radius}px`,
      boxShadow: tile.style.boxShadow,
      transformOrigin: "0 0",
    });
    const sourceBorderColor = tile.style.borderColor;
    // Keep source shadow lengths in source pixels, outside the scaled window too.
    host.append(contactShadow);
    tile.classList.add("portal-app-source");
    Object.assign(tile.style, {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      minHeight: "0",
      margin: "0",
      boxShadow: "none",
      transformOrigin: "0 0",
      pointerEvents: "none",
    });
    mask.append(tile);
    page.style.transformOrigin = "0 0";
    page.style.background = "var(--portal-app-canvas)";
    page.style.willChange = spatial ? "transform, opacity" : "opacity";
    let disposed = false;
    let cancelPreparation: (() => void) | undefined;
    const paint = () => {
      if (disposed) return;
      const p = unit(springs.expansion.get());
      const t = unit(springs.travel.get());
      if (opening && spatial && p >= 0.22 && frame.dataset.widgetEntrance === "waiting")
        frame.dataset.widgetEntrance = "ready";
      if (spatial) {
        const geometry = widgetWindowGeometry(localBounds, viewport, p, t, radius);
        frame.style.transform = geometry.transform;
        if (wallpaper) {
          Object.assign(wallpaper.style, {
            position: "absolute",
            width: `${window.innerWidth}px`,
            height: `${window.innerHeight}px`,
            transform: `scale(${1 / geometry.sx}, ${1 / geometry.sy}) translate3d(${-geometry.x - left}px, ${-geometry.y - top}px, 0)`,
          });
        }
        frame.style.borderRadius = geometry.radius;
        page.style.transform = geometry.contentTransform;
        // The source and the live page share one moving window; neither text layer is squashed.
        tile.style.transform = `scale(${geometry.scale / (geometry.sx * initialScale)}, ${geometry.scale / (geometry.sy * initialScale)})`;
        // Hide the clone's inner border while aspect ratios diverge from the
        // outer rounded window, restoring the exact native border at rest.
        if (sourceBorderColor)
          tile.style.borderColor = p > 0.01 ? "transparent" : sourceBorderColor;
        if (opening) {
          tile.style.opacity = String(1 - smooth(0.02, 0.14, p));
          page.style.opacity = String(smooth(0.03, 0.2, p));
        } else {
          tile.style.opacity = String(1 - smooth(0.06, 0.38, p));
          page.style.opacity = String(smooth(0.1, 0.44, p));
        }
        backdrop.style.transform = wallpaper
          ? "none"
          : `translate3d(0, 0, 0) scale(${mix(1, 0.975, p)})`;
        if (scene) {
          // One rounded material grows from the card to the entire viewport.
          // Quartic easing stays locked to the moving frame near takeoff/landing
          // and smoothly expands across sidebar and chrome without a piecewise kink.
          const sceneViewport = {
            width: scene.offsetWidth || window.innerWidth,
            height: scene.offsetHeight || window.innerHeight,
          };
          const fx = left + geometry.x;
          const fy = top + geometry.y;
          const fw = geometry.sx * viewport.width;
          const fh = geometry.sy * viewport.height;
          const gutter = p * p * p * p;
          const sx0 = fx * (1 - gutter);
          const sy0 = fy * (1 - gutter);
          const sx1 = mix(fx + fw, sceneViewport.width, gutter);
          const sy1 = mix(fy + fh, sceneViewport.height, gutter);
          const width = sx1 - sx0;
          const height = sy1 - sy0;
          const corner = parseFloat(geometry.radius) * geometry.sx;
          scene.style.clipPath = `inset(${sy0}px ${sceneViewport.width - sx1}px ${sceneViewport.height - sy1}px ${sx0}px round ${corner}px)`;
          backdrop.style.clipPath = widgetBackdropClip(
            viewport,
            {
              left: sx0 - left,
              top: sy0 - top,
              width,
              height,
            },
            corner,
          );
        }
        scrim.style.opacity = String(transparentCanvas ? 0 : 0.12 * p);
        elevation.style.opacity = scene
          ? "0"
          : String(smooth(0, 0.12, p) * (1 - smooth(0.82, 1, p)));
        contactShadow.style.opacity = String(1 - smooth(0, 0.12, p));
        contactShadow.style.transform = `translate3d(${geometry.x}px, ${geometry.y}px, 0) scale(${(geometry.sx * viewport.width) / bounds.width}, ${(geometry.sy * viewport.height) / bounds.height})`;
      } else {
        tile.style.opacity = "0";
        frame.style.opacity = String(p);
        page.style.opacity = "1";
        backdrop.style.transform = "translate3d(0, 0, 0)";
        scrim.style.opacity = "0";
        elevation.style.opacity = "0";
        contactShadow.style.opacity = "0";
      }
      // With a wallpaper plane, occlude only the area the window actually covers.
      // Neighboring launchers remain visible throughout expansion and dismissal.
      backdrop.style.opacity = String(
        wallpaper && spatial ? 1 : transparentCanvas ? 1 - smooth(0.06, 0.22, p) : 1,
      );
      // Spatial launches reveal the material by expansion, including behind chrome.
      // Reduced motion retains the existing short whole-scene crossfade.
      if (scene) scene.style.opacity = String(spatial ? 1 : p);
      if (nativeOverview) {
        // Retire only the shrinking window and its local material once it is
        // nearly pixel-aligned with its native tile, avoiding ghosted double text.
        const geometry = widgetWindowGeometry(localBounds, viewport, p, t, radius);
        const distance = Math.max(
          Math.abs(geometry.x - localBounds.left),
          Math.abs(geometry.y - localBounds.top),
          Math.abs(geometry.sx * viewport.width - bounds.width),
          Math.abs(geometry.sy * viewport.height - bounds.height),
        );
        const opacity = smooth(0, 3.5, distance);
        frame.style.opacity = String(opacity);
        // The native tile already supplies its resting shadow. Retire the
        // reconstructed moving shadow with the window, before DOM cleanup.
        contactShadow.style.opacity = String(Number(contactShadow.style.opacity) * opacity);
        if (scene) scene.style.opacity = String(opacity);
      }
    };
    const dispose = (stop = true) => {
      if (disposed) return;
      disposed = true;
      cancelPreparation?.();
      if (stop) api.stop(true);
      footprintObserver?.disconnect();
      tile.remove();
      elevation.remove();
      contactShadow.remove();
      host.remove();
      delete frame.dataset.widgetTransition;
      delete frame.dataset.widgetEntrance;
      if (opening) {
        if (savedFrameStyle === null) frame.removeAttribute("style");
        else frame.setAttribute("style", savedFrameStyle);
      }
      if (opening || transparentCanvas) {
        if (savedRootStyle === null) root.removeAttribute("style");
        else root.setAttribute("style", savedRootStyle);
      }
      if (opening && wallpaper) {
        wallpaper.removeAttribute("style");
        if (scene) {
          scene.style.opacity = "1";
          scene.style.clipPath = "none";
        }
      } else if (scene) {
        scene.remove();
        if (sceneLayer.current === scene) sceneLayer.current = null;
      }
      footprint?.remove();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", finish);
      window.removeEventListener("touchmove", finish);
      window.removeEventListener("keydown", onScrollKey);
      reduced.removeEventListener("change", finish);
      running.current = null;
    };
    const finish = () => {
      dispose();
      if (opening) {
        if (document.activeElement === document.body) root.focus({ preventScroll: true });
      } else {
        if (document.activeElement === document.body || document.activeElement === root)
          trigger?.focus({ preventScroll: true });
        origin.current = null;
      }
    };
    const onResize = () => {
      // Safari expands its browser bars after the opening scroll reset. Keep the
      // spring's position and velocity through height changes; a width change
      // (rotation or a responsive breakpoint) needs the natural layout instead.
      if (Math.abs(window.innerWidth - windowWidth) > 1) {
        finish();
        return;
      }
      const nextTop = toolbar?.getBoundingClientRect().bottom ?? 0;
      const height = window.innerHeight - nextTop;
      if (height <= 0 || (height === viewport.height && nextTop === top)) return;
      localBounds.top += top - nextTop;
      top = nextTop;
      viewport.height = height;
      initialScale = Math.max(bounds.width / viewport.width, bounds.height / viewport.height);
      if (overviewWallpaper) {
        overviewWallpaper.style.top = `${-top}px`;
        overviewWallpaper.style.height = `${window.innerHeight}px`;
      }
      host.style.top = `${top}px`;
      host.style.height = `${height}px`;
      if (opening) frame.style.top = `${top}px`;
      frame.style.height = `${height}px`;
      paint();
    };
    const onScrollKey = (event: KeyboardEvent) => {
      if (
        !event.defaultPrevented &&
        ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key) &&
        event.target instanceof Element &&
        !event.target.closest(
          "input, textarea, select, button, a, [contenteditable], [role='menu']",
        )
      )
        finish();
    };
    running.current = { dispose };
    window.addEventListener("resize", onResize);
    // Scroll events also come from route restoration, anchoring, and a shorter
    // destination clamping the old offset (notably Announcements in an iOS PWA).
    // Only an intentional scrolling gesture should interrupt the fixed window.
    window.addEventListener("wheel", finish, { passive: true });
    window.addEventListener("touchmove", finish, { passive: true });
    window.addEventListener("keydown", onScrollKey);
    reduced.addEventListener("change", finish);
    if (!reversing) api.set({ expansion: opening ? 0 : 1, travel: opening ? 0 : 1 });
    paint();
    const start = () =>
      api.start({
        expansion: opening ? 1 : 0,
        travel: opening ? 1 : 0,
        config: (key) =>
          spatial
            ? opening
              ? key === "travel"
                ? widgetTravelSpring
                : widgetZoomSpring
              : key === "travel"
                ? widgetCloseTravelSpring
                : widgetCloseZoomSpring
            : { duration: 140 },
        onChange: paint,
        onRest: (result) => {
          if (result.finished && !disposed) {
            // A newly mounted overview can grow a few pixels after its first layout.
            if (!opening) window.scrollTo({ top: source.scroll, behavior: "instant" });
            finish();
          }
        },
      });
    if (opening && spatial && !reversing) cancelPreparation = prepareWidgetAnimation(root, start);
    else start();
  }, [viewKey, active, standaloneView, entranceMode, api, main, springs.expansion, springs.travel]);

  useLayoutEffect(() => {
    const root = main.current;
    if (!selection || active !== "overview" || !root) return;
    const launch = () => {
      const trigger = root.querySelector<HTMLElement>(selection.selector);
      // The overview may still be loading. Wait for its live widget boundary
      // rather than measuring a placeholder or mounting a second data screen.
      if (trigger?.closest('[data-ready="false"]')) return false;
      if (!trigger && root.querySelector('[data-ready="false"][data-failed="false"]')) return false;
      setSelection(null);
      switching.current = null;
      if (trigger) {
        trigger.scrollIntoView({ block: "nearest", behavior: "instant" });
        // Use the widget's own handler too: performance rows, for example,
        // carry a cohort selection that a plain section route would discard.
        trigger.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            detail: selection.animate ? 1 : 0,
          }),
        );
      } else {
        // Some data sets have no launcher (for example, no performance cohorts).
        selection.navigate(selection.id, { resetScroll: false, replace: true });
      }
      return true;
    };
    if (launch()) return;
    const observer = new MutationObserver(() => {
      if (launch()) observer.disconnect();
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-ready", "data-failed"],
    });
    return () => observer.disconnect();
  }, [selection, active, main]);

  useLayoutEffect(() => {
    const updateWallpaper = () => {
      const plane = wallpaperLayer.current;
      const shell = main.current?.closest<HTMLElement>(".portal-surface");
      if (plane && shell) updateWidgetWallpaper(plane, shell);
      if (sceneLayer.current && shell) updateWidgetWallpaper(sceneLayer.current, shell);
    };
    const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("resize", updateWallpaper);
    darkScheme.addEventListener("change", updateWallpaper);
    const onBack = () => {
      setSelection(null);
      switching.current = null;
      pointer.current = false;
    };
    // Router lifecycle runs before React replaces the outgoing screen; the
    // native popstate listener can run after the router's synchronous commit.
    const unsubscribe = router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      const from = fromLocation?.search as { view?: string } | undefined;
      const to = toLocation.search as { view?: string };
      if (
        toLocation.pathname === "/portal" &&
        toLocation.state.__TSR_index !== fromLocation?.state.__TSR_index &&
        (!to.view || to.view === "overview") &&
        from?.view === origin.current?.view &&
        origin.current &&
        main.current &&
        !pending.current
      ) {
        origin.current.animate = true;
        pending.current = { direction: "close", page: snapshot(main.current) };
        main.current.focus({ preventScroll: true });
      }
    });
    window.addEventListener("popstate", onBack);
    return () => {
      unsubscribe();
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("resize", updateWallpaper);
      darkScheme.removeEventListener("change", updateWallpaper);
      running.current?.dispose();
      releaseWallpaper();
      // React can replay layout effects after cleanup on the initial mount.
      previous.current = "";
    };
  }, [main, router]);
  return {
    onPointerDownCapture,
    onClickCapture,
    navigate,
    entranceMode,
    surface:
      (widgetView === active || switching.current === active || active === standaloneView) &&
      active !== "overview"
        ? "widget"
        : "page",
  };
}
