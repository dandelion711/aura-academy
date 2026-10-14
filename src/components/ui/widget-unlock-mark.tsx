import { useEffect, useRef } from "react";
import { createTimeline, easings, svg } from "animejs";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import mascot176 from "@/assets/mascot-loading-176.webp";
import mascot256 from "@/assets/mascot-loading-256.webp";
import mascot384 from "@/assets/mascot-loading-384.webp";
import mascotPng from "@/assets/mascot-loading-256.png";
import { LoadingShine } from "./loading-shine";

/** Preserve the mascot artwork; animate its light and completion badge separately. */
export function WidgetUnlockMark({
  complete = false,
  variant = "widget",
}: {
  complete?: boolean;
  variant?: "widget" | "startup";
}) {
  const root = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const startup = variant === "startup";

  useEffect(() => {
    const badge = root.current?.querySelector<HTMLSpanElement>(".widget-unlock-badge");
    const check = root.current?.querySelector<SVGPathElement>(".widget-unlock-check");
    if (!badge || !check || !complete || reduced) return;

    const timeline = createTimeline({
      defaults: { ease: easings.cubicBezier(0.23, 1, 0.32, 1) },
    })
      .add(badge, { opacity: [0, 1], scale: [0.9, 1], duration: 180 }, 0)
      .add(svg.createDrawable(check), { draw: ["0 0", "0 1"], duration: 160 }, 20);
    return () => {
      timeline.cancel();
    };
  }, [complete, reduced]);

  return (
    <span
      ref={root}
      className="widget-unlock-mark"
      data-complete={complete}
      data-variant={variant}
      aria-hidden="true"
    >
      <span className="widget-unlock-aura" />
      <span className="widget-unlock-lens">
        <picture className="widget-unlock-artwork">
          <source
            type="image/webp"
            srcSet={`${mascot176} 176w, ${mascot256} 256w, ${mascot384} 384w`}
            sizes={startup ? "128px" : "88px"}
          />
          <img
            src={mascotPng}
            alt=""
            width="256"
            height="256"
            loading="eager"
            decoding="async"
            fetchPriority={startup ? "high" : "auto"}
          />
        </picture>
        <span className="widget-unlock-light-sweep" />
        <LoadingShine />
      </span>
      <span className="widget-unlock-badge">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path className="widget-unlock-check" d="m6.5 12 3.5 3.5 7.5-7.5" />
        </svg>
      </span>
    </span>
  );
}
