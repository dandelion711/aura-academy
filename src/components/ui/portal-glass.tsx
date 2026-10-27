import { forwardRef, lazy, Suspense, type ComponentPropsWithoutRef } from "react";
import type { ButtonProps, GlassProps } from "glisse";
import { usePortalAppearance, usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import { Button } from "./button";
import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";
import { DropdownMenuContent } from "./dropdown-menu";
import { SelectItem, SelectScrollDownButton, SelectScrollUpButton } from "./select";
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

export const GlassDropdownContent = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof DropdownMenuContent>
>(function GlassDropdownContent({ children, className, ...props }, ref) {
  const appearance = usePortalAppearance();
  if (appearance === "classic")
    return (
      <DropdownMenuContent {...props} ref={ref} className={className}>
        {children}
      </DropdownMenuContent>
    );
  return (
    <DropdownMenuContent {...props} ref={ref} asChild className={cn("aura-glass-menu", className)}>
      <GlassSurface>{children}</GlassSurface>
    </DropdownMenuContent>
  );
});

export function GlassClassSelect({
  value,
  onValueChange,
  options,
  label,
  placeholder,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const appearance = usePortalAppearance();
  if (appearance === "classic")
    return (
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        disabled={!options.length}
        className={cn(
          "aura-classic-select h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm",
          className,
        )}
      >
        {!options.length && <option value="">{placeholder ?? label}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={!options.length}>
      <SelectPrimitive.Trigger asChild aria-label={label}>
        <GlassButton className={cn("aura-glass-select", className)}>
          <SelectPrimitive.Value placeholder={placeholder ?? label} />
          <SelectPrimitive.Icon asChild>
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
          </SelectPrimitive.Icon>
        </GlassButton>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content asChild position="popper" sideOffset={8} collisionPadding={12}>
          <GlassSurface className="aura-glass-menu aura-glass-options">
            <SelectScrollUpButton />
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectPrimitive.Viewport>
            <SelectScrollDownButton />
          </GlassSurface>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
