import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Button, Glass, type ButtonProps, type GlassProps } from "glisse";
import "glisse/styles.css";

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
    // Glisse still owns its spring. Move only its visual face: Popper measures
    // the stationary button instead of chasing every fractional spring step.
    const paint = () => {
      face.style.scale = button.style.scale;
      face.style.translate = button.style.translate;
    };
    const observer = new MutationObserver(paint);
    observer.observe(button, { attributes: true, attributeFilter: ["style"] });
    paint();
    return () => observer.disconnect();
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

export const MaterialSurface = forwardRef<HTMLDivElement, GlassProps>(
  function MaterialSurface(props, ref) {
    return <Glass ref={ref} {...props} />;
  },
);
