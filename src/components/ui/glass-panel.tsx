import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Glass, type GlassProps } from "glisse";

/** Wraps Glisse 1.0.0's native Glass lens with offscreen startup deferral. */
export const GlassPanel = forwardRef<HTMLDivElement, GlassProps & { eager?: boolean }>(
  function GlassPanel(
    { className, children, eager = false, variant, interactive, tint, style, ...props },
    ref,
  ) {
    const element = useRef<HTMLDivElement>(null);
    const [nearby, setNearby] = useState(
      () => Boolean(children) || Boolean(eager) || typeof IntersectionObserver === "undefined",
    );
    const [ready, setReady] = useState(false);

    useImperativeHandle(ref, () => element.current!);

    useEffect(() => {
      if (nearby) return;
      const node = element.current;
      if (!node || typeof IntersectionObserver === "undefined") {
        setNearby(true);
        return;
      }
      // Defer offscreen decorative panel lenses until they approach the viewport.
      const visibility = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          setNearby(true);
          visibility.disconnect();
        },
        { rootMargin: "150px" },
      );
      visibility.observe(node);
      return () => visibility.disconnect();
    }, [nearby]);

    useEffect(() => {
      if (!nearby) return;
      const node = element.current;
      if (!node) return;
      const isMaterialReady = () =>
        node.hasAttribute("data-rim") ||
        node.style.getPropertyValue("--lg-rim") !== "" ||
        node.style.getPropertyValue("--lg-filter").includes("url(");
      if (isMaterialReady()) {
        setReady(true);
        return;
      }
      const observer = new MutationObserver(() => {
        if (!isMaterialReady()) return;
        setReady(true);
        observer.disconnect();
      });
      observer.observe(node, { attributes: true, attributeFilter: ["style", "data-rim"] });
      return () => observer.disconnect();
    }, [nearby]);

    return nearby ? (
      <Glass
        {...props}
        ref={element}
        variant={variant}
        interactive={interactive}
        tint={tint}
        style={style}
        data-material-ready={ready ? "true" : "false"}
        className={className}
      >
        {children}
      </Glass>
    ) : (
      <div
        {...props}
        ref={element}
        data-material-ready="false"
        data-variant={variant}
        data-interactive={interactive ? "" : undefined}
        data-tint={tint ? "" : undefined}
        style={tint ? ({ ...style, "--lg-tint": tint } as CSSProperties) : style}
        className={className ? `lg-glass ${className}` : "lg-glass"}
      />
    );
  },
);
