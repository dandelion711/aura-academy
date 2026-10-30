import { GlassButton, GlassSurface } from "./portal-glass";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";
import { SelectItem, SelectScrollDownButton, SelectScrollUpButton } from "./select";
import { cn } from "@/lib/utils";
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
