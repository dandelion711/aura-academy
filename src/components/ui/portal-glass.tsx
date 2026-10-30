import { forwardRef, lazy, Suspense } from "react";
import type { ButtonProps, GlassProps } from "glisse";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import { Button } from "./button";
import { cn } from "@/lib/utils";
import "./portal-glass.css";

const MaterialButton = lazy(() =>
  import("./portal-glass-material").then((module) => ({ default: module.MaterialButton })),
);
const MaterialSurface = lazy(() =>
  import("./portal-glass-material").then((module) => ({ default: module.MaterialSurface })),
);

// Keep Glisse's material and press physics while Radix owns popup semantics,
// focus restoration, collision handling and keyboard selection.
export const GlassButton = forwardRef<HTMLButtonElement, ButtonProps>(function GlassButton(
  { className, tint = "#173c5a", variant, icon, destructive, children, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plain = (
    <Button
      ref={ref}
      {...props}
      variant={destructive ? "destructive" : variant === "filled" ? "default" : "outline"}
      className={cn("aura-plain-button", className)}
    >
      {icon}
      {children}
    </Button>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialButton
        ref={ref}
        tint={tint}
        variant={variant}
        icon={icon}
        destructive={destructive}
        className={cn("aura-glass aura-glass-button", className)}
        {...props}
      >
        {children}
      </MaterialButton>
    </Suspense>
  );
});

export const GlassSurface = forwardRef<HTMLDivElement, GlassProps>(function GlassSurface(
  { className, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plain = <div ref={ref} className={cn("aura-plain-surface", className)} {...props} />;
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialSurface ref={ref} className={cn("aura-glass", className)} {...props} />
    </Suspense>
  );
});
