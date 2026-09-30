import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { useI18n } from "./I18nProvider";
import { locales } from "./locales";
import { portalLocale, translatePortal } from "./portal-messages";

export function LocaleDocument() {
  const { locale: preference } = useI18n();
  const { user } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const locale =
    path === "/guide" ? "en" : portalLocale(preference, user?.role, path === "/portal");
  useEffect(() => {
    document.documentElement.lang = locales[locale].intl;
    const title =
      path === "/portal"
        ? "Learning center"
        : path === "/certificates"
          ? "Certificate portal"
          : path.startsWith("/verify/")
            ? "Verify a certificate"
            : path === "/login"
              ? "Sign in"
              : null;
    if (title) document.title = `${translatePortal(locale, title)} — Aura Academy`;
  }, [locale, path]);
  return null;
}
