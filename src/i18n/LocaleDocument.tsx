import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { useLocale } from "./LocaleProvider";
import { locales, portalLocale } from "./locales";
import { shellMessages } from "./shell-messages";

export function LocaleDocument() {
  const { locale: preference } = useLocale();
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
    if (title) document.title = `${shellMessages[title][locale]} — Aura Academy`;
  }, [locale, path]);
  return null;
}
