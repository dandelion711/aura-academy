import { lazy, Suspense } from "react";
import type { SelectItem } from "glisse";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import { cn } from "@/lib/utils";
import "./portal-glass.css";

const MaterialSelect = lazy(() =>
  import("./portal-glass-material").then((module) => ({ default: module.MaterialSelect })),
);

export interface GlassClassSelectProps {
  id?: string;
  name?: string;
  required?: boolean;
  "aria-describedby"?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectItem[];
  label: string;
  placeholder?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
}

export function GlassClassSelect({
  id,
  name,
  required,
  "aria-describedby": ariaDescribedBy,
  value,
  onValueChange,
  options,
  label,
  placeholder,
  className,
  size,
  disabled,
}: GlassClassSelectProps) {
  const materialEnabled = usePortalMaterialEnabled();
  const isDisabled = Boolean(disabled) || !options.length;
  const needsPlaceholder =
    !options.length ||
    (Boolean(placeholder) && value === "" && !options.some((option) => option.value === ""));
  const resolvedItems: SelectItem[] = needsPlaceholder
    ? [{ value: "", label: placeholder ?? label, disabled: true }, ...options]
    : options;

  const classic = (
    <select
      id={id}
      name={name}
      required={required}
      aria-label={label}
      aria-describedby={ariaDescribedBy}
      value={options.length ? value : ""}
      onChange={(event) => onValueChange(event.target.value)}
      disabled={isDisabled}
      className={cn(
        "aura-classic-select h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm",
        className,
      )}
    >
      {resolvedItems.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  );

  if (!materialEnabled) return classic;

  return (
    <Suspense fallback={classic}>
      <MaterialSelect
        id={id}
        name={name}
        required={required}
        aria-label={label}
        aria-describedby={ariaDescribedBy}
        items={resolvedItems}
        value={options.length ? value : ""}
        onValueChange={onValueChange}
        disabled={isDisabled}
        size={size}
        className={cn("aura-glass aura-glass-select", className)}
      />
    </Suspense>
  );
}
