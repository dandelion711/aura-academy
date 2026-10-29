import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { defaultLocale, resolveLocalePreference, type Locale } from "./locales";
import { prepareLocale } from "./locale-preparation";

type I18nContextValue = {
  locale: Locale;
  setLocale: (l: Locale) => Promise<void>;
};

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "gou-locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(defaultLocale);
  const selection = useRef(0);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* Browser language detection still works when storage is unavailable. */
    }
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
    if (!selection.current)
      startTransition(() => setLocaleState(resolveLocalePreference(saved, languages)));
  }, []);

  const setLocale = (l: Locale) => {
    const request = ++selection.current;
    const commit = () => {
      if (request !== selection.current) return;
      // Keep the current page mounted while optional UI finishes loading.
      startTransition(() => setLocaleState(l));
      try {
        localStorage.setItem(STORAGE_KEY, l);
      } catch {
        /* Session-only preference. */
      }
    };
    const prepared = prepareLocale(l);
    if (prepared) return prepared.then(commit);
    commit();
    return Promise.resolve();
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
