import { translations } from "./translations";
import { marketingZh } from "./marketing-zh";
import { useLocale } from "./LocaleProvider";

// Existing marketing consumers keep their API; locale-only UI imports LocaleProvider.
export { I18nProvider } from "./LocaleProvider";

export function useI18n() {
  const preference = useLocale();
  return {
    ...preference,
    t: preference.locale === "zh" ? marketingZh : translations[preference.locale],
  };
}
