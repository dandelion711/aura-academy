import { timezoneChoices } from "@/lib/course-platform/timezones";
export function TimezoneSelect({
  value,
  onChange,
  localZone,
  label,
}: {
  value: string;
  onChange: (zone: string) => void;
  localZone: string;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
    >
      {timezoneChoices(value, localZone).map((zone) => (
        <option key={zone} value={zone}>
          {zone.replaceAll("_", " ")}
          {zone === localZone ? " — your device" : ""}
        </option>
      ))}
    </select>
  );
}
