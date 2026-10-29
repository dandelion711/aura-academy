/** Add a locale here and register its portal catalog in portal-messages.ts. */
export const locales = {
  en: { label: "English", intl: "en-GB" },
  ru: { label: "Русский", intl: "ru-RU" },
  zh: { label: "简体中文", intl: "zh-CN" },
} as const;
export type Locale = keyof typeof locales;
export const defaultLocale: Locale = "en";
export function portalLocale(locale: Locale, role?: string, learningPortal = false): Locale {
  return learningPortal && role !== "student" && role !== "teacher" ? defaultLocale : locale;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(locales, value);
}

/** Explicit choices take priority over the browser's ordered language preferences. */
export function resolveLocalePreference(saved: unknown, languages: readonly string[]): Locale {
  if (isLocale(saved)) return saved;
  for (const language of languages) {
    const base = language.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}
