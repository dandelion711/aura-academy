import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useLocale } from "./LocaleProvider";
import { classScheduleSlots, type ClassRecord } from "@/lib/portal-data";
import { locales } from "./locales";
import { usePortalCatalog } from "./use-portal-catalog";
import {
  translatePortal,
  pluralPortal,
  formatPortalRecurrence,
  formatPortalNumber,
  type MessageValues,
} from "./portal-messages";

import { formatPortalCount, type CountNoun } from "./portal-counts";

const PortalLanguageEnabled = createContext(true);
/** Shared learning components stay in English for administrative roles. */
export function PortalLanguageScope({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return (
    <PortalLanguageEnabled.Provider value={enabled}>{children}</PortalLanguageEnabled.Provider>
  );
}
export function usePortalI18n() {
  const { locale: preference } = useLocale();
  const enabled = useContext(PortalLanguageEnabled);
  const locale = enabled ? preference : "en";
  usePortalCatalog(locale);
  return useMemo(
    () => ({
      locale,
      intlLocale: locales[locale].intl,
      tr: (message: string | null | undefined, values?: MessageValues) =>
        translatePortal(locale, message, values),
      recurrenceLabel: (every: number) => formatPortalRecurrence(locale, every),
      number: (value: number) => formatPortalNumber(locale, value),
      scheduleLabel: (cohort: ClassRecord) => {
        const intlLocale = locales[locale].intl;
        const tr = (message: string, values?: MessageValues) =>
          translatePortal(locale, message, values);
        if (cohort.engineId)
          return cohort.nextLessonAt
            ? tr("Next: {value0}", {
                value0: new Date(cohort.nextLessonAt).toLocaleString(intlLocale, {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZoneName: "short",
                }),
              })
            : tr("No upcoming lessons");
        const slots = classScheduleSlots(cohort);
        if (!slots.length) return tr("Schedule not set");
        return [...slots]
          .sort(
            (a, b) =>
              ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7) ||
              a.startTime.localeCompare(b.startTime),
          )
          .map((slot) => {
            const day = new Date(Date.UTC(2026, 0, 4 + slot.dayOfWeek));
            const weekday = new Intl.DateTimeFormat(intlLocale, {
              weekday: "short",
              timeZone: "UTC",
            }).format(day);
            const repeat =
              slot.repeatWeeks && slot.repeatWeeks > 1
                ? ` (${tr("Interval: {value0}", { value0: formatPortalCount(locale, "weeks", slot.repeatWeeks) })})`
                : "";
            return `${weekday} · ${slot.startTime}${slot.timezone ? ` ${slot.timezone}` : ""}${repeat}`;
          })
          .join("  •  ");
      },
      count: (noun: CountNoun, value: number) => formatPortalCount(locale, noun, value),
      plural: (count: number, forms: Parameters<typeof pluralPortal>[2]) =>
        pluralPortal(locale, count, forms),
    }),
    [locale],
  );
}
