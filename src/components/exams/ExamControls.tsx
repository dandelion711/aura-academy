import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Input, Switch } from "glisse";
import { GlassButton, GlassSurface } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import "glisse/styles.css";

export function ExamButton({
  className = "",
  type = "button",
  ...props
}: ComponentProps<typeof GlassButton>) {
  return (
    <GlassButton
      {...props}
      type={type}
      tint="#ffd29c"
      variant={className.includes("exam-primary") ? "filled" : "glass"}
      className={`exam-glass-button ${className}`}
    />
  );
}
export function ExamMaterial() {
  const enabled = usePortalMaterialEnabled();
  const anchor = useRef<HTMLSpanElement>(null);
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSurface(anchor.current?.closest<HTMLElement>(".exam-dialog, .exam-workspace") ?? null);
  }, []);
  return (
    <>
      <span ref={anchor} hidden />
      {enabled &&
        surface &&
        createPortal(<GlassSurface aria-hidden="true" className="exam-material" />, surface)}
    </>
  );
}
export function ExamInput(props: ComponentProps<typeof Input>) {
  const enabled = usePortalMaterialEnabled();
  const { onValueChange, ...native } = props;
  return enabled ? (
    <Input {...props} className={`exam-glass-input ${props.className ?? ""}`} />
  ) : (
    <input {...native} onChange={(event) => onValueChange?.(event.target.value)} />
  );
}
export function ExamSwitch({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  label: string;
}) {
  const enabled = usePortalMaterialEnabled();
  return enabled ? (
    <Switch
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className="exam-glass-switch"
    />
  ) : (
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onCheckedChange(event.target.checked)}
      aria-label={label}
    />
  );
}
export function ExamSelect({
  name,
  value,
  defaultValue,
  onValueChange,
  label,
  options,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  label: string;
  options: { value: string; label: string }[];
}) {
  const [local, setLocal] = useState(defaultValue ?? options[0]?.value ?? "");
  const selected = value ?? local;
  return (
    <>
      <GlassClassSelect
        value={selected}
        onValueChange={(next) => {
          setLocal(next);
          onValueChange?.(next);
        }}
        options={options}
        label={label}
        className="exam-glass-select"
      />
      {name && <input type="hidden" name={name} value={selected} />}
    </>
  );
}
