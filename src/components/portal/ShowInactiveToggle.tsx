import { useId } from "react";
import { GlassSwitch } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useStudentGlass } from "./StudentPortalShared";

export function ShowInactiveToggle({
  records,
  checked,
  onChange,
}: {
  records: "students" | "cohorts";
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const switchId = useId();
  const label = tr(records === "students" ? "Show inactive students" : "Show inactive cohorts");

  if (glass) {
    return (
      <div className="inline-flex min-h-11 items-center gap-3 rounded-xl px-2">
        <GlassSwitch
          id={switchId}
          checked={checked}
          onCheckedChange={onChange}
          aria-labelledby={`${switchId}-label`}
        />
        <label
          id={`${switchId}-label`}
          htmlFor={switchId}
          className="cursor-pointer select-none text-sm font-medium text-slate-700"
        >
          {label}
        </label>
      </div>
    );
  }

  return (
    <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-sm font-medium text-slate-700">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute left-2 z-10 h-6 w-10 cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none relative h-6 w-10 shrink-0 rounded-full bg-slate-300 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white peer-checked:bg-[#173c5a] peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-600 peer-focus-visible:ring-offset-2"
      />
      {label}
    </label>
  );
}
