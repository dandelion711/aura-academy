import { useId, useState } from "react";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { GlassButton, GlassInput } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { generateStudentPassword } from "@/lib/student-credentials";
import { useStudentGlass } from "./StudentPortalShared";

export function StudentPasswordField({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className={`block text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-800"}`}
      >
        {tr("Password")}
      </label>
      <div className="mt-2 flex min-w-0 items-center gap-2">
        {glass ? (
          <>
            <GlassInput
              id={id}
              size="lg"
              className="min-w-0 flex-1 font-mono"
              type={visible ? "text" : "password"}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              minLength={8}
              required
              disabled={disabled}
              value={value}
              aria-describedby={`${id}-hint`}
              onValueChange={onChange}
            />
            <GlassButton
              type="button"
              size="md"
              disabled={disabled}
              onClick={() => setVisible(!visible)}
              className="aura-glass-icon min-h-11 w-11 shrink-0"
              aria-label={tr(visible ? "Hide password" : "Show password")}
              icon={
                visible ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )
              }
            />
            <GlassButton
              type="button"
              size="md"
              disabled={disabled}
              onClick={() => onChange(generateStudentPassword())}
              className="aura-glass-icon min-h-11 w-11 shrink-0"
              aria-label={tr("Generate another password")}
              title={tr("Generate another password")}
              icon={<RefreshCw size={18} aria-hidden="true" />}
            />
          </>
        ) : (
          <>
            <input
              id={id}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              type={visible ? "text" : "password"}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              minLength={8}
              required
              disabled={disabled}
              value={value}
              aria-describedby={`${id}-hint`}
              onChange={(event) => onChange(event.target.value)}
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => setVisible(!visible)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-sky-600"
              aria-label={tr(visible ? "Hide password" : "Show password")}
            >
              {visible ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(generateStudentPassword())}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-sky-600"
              aria-label={tr("Generate another password")}
              title={tr("Generate another password")}
            >
              <RefreshCw size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <p
        id={`${id}-hint`}
        className={`mt-2 text-xs leading-5 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
      >
        {tr("A strong password is generated for you. You can edit it; use at least 8 characters.")}
      </p>
    </div>
  );
}
