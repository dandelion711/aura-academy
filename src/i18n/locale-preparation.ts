import type { Locale } from "./locales";

// The lightweight provider must not import the full portal translation module.
let prepare: ((locale: Locale) => Promise<void>) | undefined;
export function registerLocalePreparation(loader: NonNullable<typeof prepare>) {
  prepare = loader;
}
export function prepareLocale(locale: Locale) {
  return prepare?.(locale);
}
