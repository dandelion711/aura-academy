import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Button as GlisseButton, Glass, type ButtonProps, type GlassProps } from "glisse";
import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";
import { DropdownMenuContent } from "./dropdown-menu";
import { SelectItem, SelectScrollDownButton, SelectScrollUpButton } from "./select";
import { cn } from "@/lib/utils";
import "glisse/styles.css";
import "./portal-glass.css";

// Keep Glisse's material and press physics while Radix owns popup semantics,
// focus restoration, collision handling and keyboard selection.
export const GlassButton = forwardRef<HTMLButtonElement, ButtonProps>(function GlassButton(
  { className, tint = "#173c5a", ...props },
  ref,
) {
  return (
    <GlisseButton
      ref={ref}
      tint={tint}
      className={cn("aura-glass aura-glass-button", className)}
      {...props}
    />
  );
});

export const GlassSurface = forwardRef<HTMLDivElement, GlassProps>(function GlassSurface(
  { className, ...props },
  ref,
) {
  return <Glass ref={ref} className={cn("aura-glass", className)} {...props} />;
});

export const GlassDropdownContent = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof DropdownMenuContent>
>(function GlassDropdownContent({ children, className, ...props }, ref) {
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
