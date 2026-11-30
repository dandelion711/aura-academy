import { Input, SegmentedControl, Switch, type InputProps } from "glisse";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import "glisse/styles.css";
export function AnalyticsInput(props: InputProps) {
  const glass = usePortalMaterialEnabled();
  const {
    onValueChange,
    icon: _icon,
    trailing: _trailing,
    clearable: _clearable,
    size: _size,
    ...native
  } = props;
  return glass ? (
    <Input {...props} />
  ) : (
    <input {...native} onChange={(e) => onValueChange?.(e.target.value)} />
  );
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
  const glass = usePortalMaterialEnabled();
  return glass ? (
    <SegmentedControl aria-label={label} value={value} onValueChange={onChange} items={items} />
  ) : (
    <div className="analytics-plain-segments" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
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
  const glass = usePortalMaterialEnabled();
  return glass ? (
    <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
  ) : (
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={label}
    />
  );
}
