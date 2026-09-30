import en from "./portal/en.ts";
import ru from "./portal/ru.ts";
import { defaultLocale, locales, type Locale } from "./locales.ts";

export type PortalMessage = keyof typeof en;
export type PortalCatalog = Record<PortalMessage, string>;
export type MessageValues = Record<string, string | number | null | undefined>;
export const portalCatalogs: Record<Locale, PortalCatalog> = { en, ru };

/** English source messages are stable catalog keys; unknown server messages fall back verbatim. */
export function translatePortal(
  locale: Locale,
  message: string | null | undefined,
  values: MessageValues = {},
) {
  if (message == null) return "";
  const catalog = portalCatalogs[locale] ?? portalCatalogs[defaultLocale];
  const template = Object.hasOwn(catalog, message) ? catalog[message as PortalMessage] : message;
  return template.replace(/\{([\w]+)\}/g, (placeholder, key: string) =>
    Object.hasOwn(values, key) ? String(values[key] ?? "") : placeholder,
  );
}

export function portalLocale(locale: Locale, role?: string, learningPortal = false): Locale {
  return learningPortal && role !== "student" && role !== "teacher" ? defaultLocale : locale;
}

export function formatPortalNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(locales[locale].intl, options).format(value);
}

export function pluralPortal(
  locale: Locale,
  count: number,
  forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string },
) {
  const category = new Intl.PluralRules(locales[locale].intl).select(count);
  return translatePortal(locale, forms[category] ?? forms.other, {
    count: formatPortalNumber(locale, count),
  });
}
