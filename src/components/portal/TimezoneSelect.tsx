import { usePortalI18n } from "@/i18n/PortalI18n";
import { timezoneChoices } from "@/lib/course-platform/timezones";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { useStudentGlass } from "./StudentPortalShared";

export function TimezoneSelect({
  value,
  onChange,
  localZone,
  label,
  id,
}: {
  value: string;
  onChange: (zone: string) => void;
  localZone: string;
  label: string;
  id?: string;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const choices = timezoneChoices(value, localZone).map((zone) => ({
    value: zone,
    label: `${zone.replaceAll("_", " ")}${zone === localZone ? tr(" — your device") : ""}`,
  }));

  if (glass) {
    return (
      <GlassClassSelect
        id={id}
        label={tr(label)}
        value={value}
        onValueChange={onChange}
        options={choices}
      />
    );
  }

  return (
    <select
      id={id}
      aria-label={tr(label)}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
    >
      {choices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}
