import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { defaultLocale, resolveLocalePreference, type Locale } from "./locales";

type I18nContextValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
};

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "gou-locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(defaultLocale);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* Browser language detection still works when storage is unavailable. */
    }
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
    setLocaleState(resolveLocalePreference(saved, languages));
  }, []);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  };

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useLocale must be used within I18nProvider");
  return ctx;
}
