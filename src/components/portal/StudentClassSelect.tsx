import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** One presentation for student class filters; callers retain selection and routing. */
export function StudentClassSelect({
  id,
  label,
  value,
  onValueChange,
  options,
  placeholder,
  className = "",
}: {
  id?: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={!options.length}>
      <SelectTrigger
        id={id}
        aria-label={label}
        className={`student-glass-control student-glass-select ${className}`}
      >
        <SelectValue placeholder={placeholder ?? label} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="student-glass-menu student-glass-select-menu"
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} textValue={option.label}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
