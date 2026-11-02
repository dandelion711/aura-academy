import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Glass, type GlassProps } from "glisse";
import type { PanelMaps, PanelRequest } from "@/lib/glass-panel.worker";

const SVG = "http://www.w3.org/2000/svg";
let worker: Worker | undefined;
let sequence = 0;
let failed = false;
type Lens = { filter: string; rim: string; node: SVGElement; users: number; usedAt: number };
const cache = new Map<string, Promise<Lens>>();
const pending = new Map<number, { resolve: (maps: PanelMaps) => void; reject: () => void }>();

function svg(name: string, attrs: Record<string, string | number>) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function stopWorker() {
  failed = true;
  worker?.terminate();
  worker = undefined;
  for (const task of pending.values()) task.reject();
  pending.clear();
}

let fallbackQueue = Promise.resolve();
function generateLocally(request: Omit<PanelRequest, "id">): Promise<PanelMaps> {
  const result = fallbackQueue.then(async () => {
    const { maps } = await import("@/lib/glass-panel-maps");
    await new Promise<void>((resolve) => {
      if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 500 });
      else setTimeout(resolve, 50);
    });
    return maps(request.width, request.height, request.radius, request.density, request.shape);
  });
  fallbackQueue = result.then(
    () => {},
    () => {},
  );
  return result;
}

function generate(request: Omit<PanelRequest, "id">) {
  if (failed || typeof Worker === "undefined") return generateLocally(request);
  return new Promise<PanelMaps>((resolve, reject) => {
    if (failed) return reject();
    try {
      if (!worker) {
        worker = new Worker(new URL("../../lib/glass-panel.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = ({ data }) => {
          const task = pending.get(data.id);
          pending.delete(data.id);
          if (data.error) task?.reject();
          else task?.resolve(data.result);
        };
        worker.onerror = (event) => {
          event.preventDefault();
          stopWorker();
        };
        worker.onmessageerror = stopWorker;
      }
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, ...request });
    } catch {
      stopWorker();
      reject();
    }
  }).catch(() => generateLocally(request));
}

async function lens(request: Omit<PanelRequest, "id">): Promise<Lens> {
  const key = JSON.stringify(request);
  const cached = cache.get(key);
  if (cached) return cached;
  const result = generate(request).then((maps) => {
    const id = `aura-panel-${++sequence}`;
    const root = svg("svg", { width: 0, height: 0, "aria-hidden": "true" });
    root.style.cssText = "position:absolute;pointer-events:none";
    const defs = svg("defs", {});
    const box = { x: 0, y: 0, width: request.width, height: request.height };
    const filter = svg("filter", {
      id,
      ...box,
      filterUnits: "userSpaceOnUse",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB",
    });
    filter.append(
      svg("feImage", {
        href: maps.displacement,
        ...box,
        preserveAspectRatio: "none",
        result: "field",
      }),
    );
    if (maps.zoom)
      filter.append(
        svg("feImage", {
          href: maps.zoom.map,
          ...box,
          preserveAspectRatio: "none",
          result: "zoom",
        }),
        svg("feDisplacementMap", {
          in: "SourceGraphic",
          in2: "zoom",
          scale: maps.zoom.scale,
          xChannelSelector: "R",
          yChannelSelector: "G",
          result: "magnified",
        }),
      );
    filter.append(
      svg("feDisplacementMap", {
        in: maps.zoom ? "magnified" : "SourceGraphic",
        in2: "field",
        scale: maps.scale,
        xChannelSelector: "R",
        yChannelSelector: "G",
        result: "bent",
      }),
      svg("feGaussianBlur", { in: "bent", stdDeviation: 0.4, result: "displaced" }),
      svg("feColorMatrix", { in: "displaced", type: "saturate", values: 1.5, result: "face" }),
    );
    defs.append(filter);
    root.append(defs);
    document.body.append(root);
    return {
      filter: `url("#${id}")`,
      rim: `url("${maps.highlight}")`,
      node: root,
      users: 0,
      usedAt: performance.now(),
    };
  });
  cache.set(key, result);
  result.catch(() => cache.delete(key));
  return result;
}

function prune() {
  // Keep recent dimensions for widget returns; never evict a mounted panel's lens.
  if (cache.size <= 24) return;
  for (const [key, promise] of cache) {
    void promise.then(
      (value) => {
        if (
          cache.size > 24 &&
          !value.users &&
          performance.now() - value.usedAt >= 2000 &&
          cache.get(key) === promise
        ) {
          value.node.remove();
          cache.delete(key);
        }
      },
      () => {},
    );
  }
}

/** Retains Glisse 0.4.3 optics off the main thread for the large static panels. */
export const GlassPanel = forwardRef<HTMLDivElement, GlassProps>(function GlassPanel(props, ref) {
  const element = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(() => !supportsGlassPanel());
  useImperativeHandle(ref, () => element.current!);
  useEffect(() => {
    const node = element.current;
    if (!node || fallback) return;
    let generation = 0;
    let active: Lens | undefined;
    // Keep offscreen panels out of the serial raster queue. The margin warms
    // their unchanged optics before scrolling brings them into view.
    let nearby = typeof IntersectionObserver === "undefined";
    const release = () => {
      if (active) active.users--;
      active = undefined;
    };
    const fit = () => {
      if (!nearby) return;
      const current = ++generation;
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      if (!width || !height) return;
      const style = getComputedStyle(node);
      const length = (name: string) => {
        const number = parseFloat(style.getPropertyValue(name));
        return Number.isFinite(number) ? number : undefined;
      };
      const corner = style.borderTopLeftRadius;
      const radius = Math.min(
        width / 2,
        height / 2,
        corner.endsWith("%")
          ? (Math.min(width, height) * parseFloat(corner)) / 100
          : parseFloat(corner),
      );
      const shape = {
        bezel: length("--lg-bezel"),
        thickness: length("--lg-thickness"),
        level: length("--lg-refraction") ?? 1,
        zoom: Math.max(1, length("--lg-zoom") ?? 1),
        saturation: Math.max(1, length("--lg-rim-saturation") ?? 1),
      };
      // Panels currently use the standard face saturation. Keep any future
      // enhanced-rim treatment on the library's complete renderer.
      if (shape.saturation > 1) return setFallback(true);
      void lens({ width, height, radius, density: Math.min(devicePixelRatio || 1, 2), shape }).then(
        (value) => {
          if (current !== generation) return;
          release();
          active = value;
          value.users++;
          value.usedAt = performance.now();
          // As in Glisse, only Chromium filters the live backdrop. Other
          // engines keep the blur/rim when there is no marked backdrop copy.
          if (/Chrom(?:e|ium)\//.test(navigator.userAgent))
            node.style.setProperty("--lg-filter", value.filter);
          node.style.setProperty("--lg-rim", value.rim);
          node.dataset.materialReady = "true";
          prune();
        },
        () => {
          if (current === generation) setFallback(true);
        },
      );
    };
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      generation++;
      clearTimeout(timer);
      if (nearby) timer = setTimeout(fit, 80);
    });
    const visibility =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              nearby = entry.isIntersecting;
              if (!nearby) {
                clearTimeout(timer);
                return;
              }
              clearTimeout(timer);
              timer = setTimeout(fit, 80);
            },
            { rootMargin: "150px" },
          );
    visibility?.observe(node);
    observer.observe(node);
    return () => {
      generation++;
      observer.disconnect();
      visibility?.disconnect();
      clearTimeout(timer);
      release();
      // Snapshots can retain this lens during their closing crossfade.
      setTimeout(prune, 2000);
    };
  }, [fallback]);
  return fallback ? (
    <Glass ref={element} {...props} />
  ) : (
    <div
      {...props}
      ref={element}
      data-material-ready="false"
      className={`lg-glass ${props.className ?? ""}`}
    />
  );
});

function supportsGlassPanel() {
  // Preserve Glisse's full copy renderer if a consumer marks a live backdrop.
  return (
    typeof OffscreenCanvas !== "undefined" &&
    (/Chrom(?:e|ium)\//.test(navigator.userAgent) ||
      !document.querySelector("[data-glisse-backdrop]"))
  );
}
