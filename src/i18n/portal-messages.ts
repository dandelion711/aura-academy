import en from "./portal/en.ts";
import { defaultLocale, locales, type Locale } from "./locales.ts";
import { formatPortalCount } from "./portal-counts.ts";
import { registerLocalePreparation } from "./locale-preparation.ts";

export type PortalMessage = keyof typeof en;
export type PortalCatalog = Record<PortalMessage, string>;
export type MessageValues = Record<string, string | number | null | undefined>;
export const portalCatalogs: Partial<Record<Locale, PortalCatalog>> & { en: PortalCatalog } = {
  en,
};
const pendingCatalogs = new Map<Locale, Promise<void>>();

/** English is immediately available; fetch other full catalogs only when selected. */
export function loadPortalCatalog(locale: Locale): Promise<void> {
  if (portalCatalogs[locale]) return Promise.resolve();
  const pending = pendingCatalogs.get(locale);
  if (pending) return pending;
  const load = locale === "ru" ? import("./portal/ru.ts") : import("./portal/zh.ts");
  const result = load.then(
    (module) => {
      portalCatalogs[locale] = module.default;
    },
    (error) => {
      pendingCatalogs.delete(locale);
      throw error;
    },
  );
  pendingCatalogs.set(locale, result);
  return result;
}
registerLocalePreparation(loadPortalCatalog);

/** English source messages are stable catalog keys; unknown server messages fall back verbatim. */
export function translatePortal(
  locale: Locale,
  message: string | null | undefined,
  values: MessageValues = {},
) {
  if (message == null) return "";
  const catalog = portalCatalogs[locale] ?? portalCatalogs[defaultLocale] ?? en;
  const template = Object.hasOwn(catalog, message) ? catalog[message as PortalMessage] : message;
  return template.replace(/\{([\w]+)\}/g, (placeholder, key: string) =>
    Object.hasOwn(values, key) ? String(values[key] ?? "") : placeholder,
  );
}

export { portalLocale } from "./locales.ts";

export function formatPortalNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(locales[locale].intl, options).format(value);
}

/** Keep recurrence grammar together; Russian needs more than a fixed plural suffix. */
export function formatPortalRecurrence(locale: Locale, every: number) {
  if (every === 1) return translatePortal(locale, "Weekly");
  if (locale === "ru") {
    return translatePortal(locale, "Interval: {value0}", {
      value0: formatPortalCount(locale, "weeks", every),
    });
  }
  return translatePortal(locale, "Every {value0} weeks", {
    value0: formatPortalNumber(locale, every),
  });
}

/** Unknown technical failures must not become the task's primary explanation. */
export function portalErrorPresentation(
  locale: Locale,
  error: string,
  fallback = "Could not complete this action. Try again.",
) {
  const catalog = portalCatalogs[locale] ?? en;
  // Errors may already have been translated by a caller.
  if (Object.hasOwn(catalog, error)) return { message: translatePortal(locale, error) };
  if (Object.values(catalog).includes(error)) return { message: error };
  // Preserve known validation instructions wrapped by PortalRequestError.
  const unwrapped = error
    .replace(
      /^(?:Courses|Student portal|Staff portal|Session|Attendance|Homework|Certificates): /,
      "",
    )
    .replace(/ \((?:HTTP \d{3}|[A-Z0-9_]+)\)$/, "");
  if (Object.hasOwn(catalog, unwrapped))
    return { message: translatePortal(locale, unwrapped), details: error };
  const amount =
    /^Enter a non-negative amount with up to (\d+) decimal places for ([A-Z]{3})$/.exec(unwrapped);
  if (amount)
    return {
      message: translatePortal(
        locale,
        "Enter a non-negative amount with up to {digits} decimal places for {currency}",
        { digits: formatPortalNumber(locale, Number(amount[1])), currency: amount[2] },
      ),
    };
  return { message: translatePortal(locale, fallback), details: error };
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
