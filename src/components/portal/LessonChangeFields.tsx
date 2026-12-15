import { useId } from "react";
import { CalendarClock, CalendarX2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { GlassInput } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useStudentGlass } from "./StudentPortalShared";

export type LessonChangeAction = "reschedule" | "cancel";

export function LessonChangeFields({
  action,
  onActionChange,
  date,
  time,
  onDateChange,
  onTimeChange,
  timezone,
  cohortTimezone,
  reason,
  onReasonChange,
  disabled,
  financialReviewAvailable = false,
}: {
  action: LessonChangeAction;
  onActionChange: (action: LessonChangeAction) => void;
  date: string;
  time: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  timezone: string;
  cohortTimezone?: string;
  reason: string;
  onReasonChange: (reason: string) => void;
  disabled: boolean;
  financialReviewAvailable?: boolean;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const id = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-5">
      <fieldset className="min-w-0">
        <legend
          className={`mb-2 text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-700"}`}
        >
          {tr("Choose an action")}
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                value: "reschedule",
                title: "Edit lesson date",
                description: "Move this lesson to a new date and time.",
                icon: CalendarClock,
              },
              {
                value: "cancel",
                title: "Cancel lesson",
                description: "Cancel this lesson and schedule a replacement.",
                icon: CalendarX2,
              },
            ] as const
          ).map(({ value, title, description, icon: Icon }) => (
            <label
              key={value}
              className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sky-700 ${
                action === value
                  ? glass
                    ? "border-[var(--lg-fill)] bg-[var(--lg-highlight)]"
                    : "border-[#173c5a] bg-sky-50"
                  : glass
                    ? "border-[var(--lg-separator)] bg-[var(--lg-within)] hover:border-[var(--lg-fill)]"
                    : "border-slate-200 bg-white hover:border-slate-400"
              } ${disabled ? "cursor-default opacity-60" : ""}`}
            >
              <input
                type="radio"
                aria-label={tr(title)}
                name={`${id}-action`}
                value={value}
                checked={action === value}
                onChange={() => onActionChange(value)}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              />
              <Icon
                aria-hidden="true"
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  value === "cancel"
                    ? glass
                      ? "text-red-500"
                      : "text-red-700"
                    : glass
                      ? "text-[var(--lg-fill)]"
                      : "text-[#173c5a]"
                }`}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-sm font-semibold ${glass ? "text-[var(--lg-foreground)]" : "text-slate-900"}`}
                >
                  {tr(title)}
                </span>
                <span
                  className={`mt-1 block text-sm leading-relaxed ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
                >
                  {tr(description)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                  action === value
                    ? glass
                      ? "border-[var(--lg-fill)] bg-[var(--lg-fill)]"
                      : "border-[#173c5a] bg-[#173c5a]"
                    : glass
                      ? "border-[var(--lg-separator)]"
                      : "border-slate-300"
                }`}
              >
                {action === value && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {action === "reschedule" ? (
        <div
          className={
            glass
              ? "space-y-2 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
              : "space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-4"
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`block min-w-0 space-y-2 text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-700"}`}
            >
              <span>{tr("New lesson date")}</span>
              {glass ? (
                <GlassInput
                  type="date"
                  size="lg"
                  required
                  value={date}
                  onValueChange={onDateChange}
                  className="aura-overlay-input min-w-0"
                />
              ) : (
                <Input
                  type="date"
                  required
                  value={date}
                  onChange={(event) => onDateChange(event.target.value)}
                  className="h-11 min-w-0 rounded-xl bg-white"
                />
              )}
            </label>
            <label
              className={`block min-w-0 space-y-2 text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-700"}`}
            >
              <span>{tr("Start time")}</span>
              {glass ? (
                <GlassInput
                  type="time"
                  size="lg"
                  required
                  value={time}
                  onValueChange={onTimeChange}
                  className="aura-overlay-input min-w-0"
                />
              ) : (
                <Input
                  type="time"
                  required
                  value={time}
                  onChange={(event) => onTimeChange(event.target.value)}
                  className="h-11 min-w-0 rounded-xl bg-white"
                />
              )}
            </label>
          </div>
          <p
            className={`text-xs leading-relaxed ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
          >
            {tr(
              cohortTimezone
                ? "Date and time use your timezone:"
                : "Date and time use the cohort timezone:",
            )}{" "}
            {timezone}.
            {cohortTimezone && (
              <span
                className={`mt-0.5 block text-[11px] ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}
              >
                {tr("Cohort timezone:")} {cohortTimezone}
              </span>
            )}
          </p>
        </div>
      ) : (
        <p
          className={
            glass
              ? "aura-overlay-error rounded-2xl border border-red-500/25 bg-red-500/12 p-4 leading-relaxed"
              : "rounded-2xl border border-red-100 bg-red-50 p-4 text-sm leading-relaxed text-red-800"
          }
        >
          {tr(
            financialReviewAvailable
              ? "The lesson will remain in your history as cancelled. A replacement will be scheduled. Review the effects on student charges and teacher earnings before saving."
              : "The lesson will remain in your history as cancelled. A replacement will be scheduled. Student charges and teacher earnings may change. This preview does not show financial amounts. Check the payment terms before saving.",
          )}
        </p>
      )}
      <label
        className={`block space-y-2 text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-700"}`}
      >
        <span>{tr("Reason")}</span>
        {glass ? (
          <GlassInput
            size="lg"
            required
            maxLength={1000}
            value={reason}
            onValueChange={onReasonChange}
            placeholder={tr("Briefly explain this change")}
            className="aura-overlay-input"
          />
        ) : (
          <Input
            required
            maxLength={1000}
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            placeholder={tr("Briefly explain this change")}
            className="h-11 rounded-xl bg-white"
          />
        )}
      </label>
    </fieldset>
  );
}
