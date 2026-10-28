import { translations } from "./translations";
import { useLocale } from "./LocaleProvider";

// Existing marketing consumers keep their API; locale-only UI imports LocaleProvider.
export { I18nProvider } from "./LocaleProvider";

export function useI18n() {
  const preference = useLocale();
  return { ...preference, t: translations[preference.locale === "zh" ? "en" : preference.locale] };
}
