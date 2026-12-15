import { GlassInput, GlassSegmentedControl, GlassSwitch } from "@/components/ui/portal-glass";
import type { InputProps } from "glisse";

export function AnalyticsInput(props: InputProps) {
  return <GlassInput {...props} />;
}

export function AnalyticsSegments({
  value,
  onChange,
  items,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  items: { value: string; label: string }[];
  label: string;
}) {
  return (
    <GlassSegmentedControl
      aria-label={label}
      value={value}
      onValueChange={onChange}
      items={items}
    />
  );
}

export function AnalyticsSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return <GlassSwitch checked={checked} onCheckedChange={onChange} aria-label={label} />;
}
