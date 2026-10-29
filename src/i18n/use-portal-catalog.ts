import { use } from "react";
import { loadPortalCatalog, portalCatalogs } from "./portal-messages";
import type { Locale } from "./locales";

/** Let the existing Suspense boundary hold the page until its language is ready. */
export function usePortalCatalog(locale: Locale) {
  if (!portalCatalogs[locale]) use(loadPortalCatalog(locale));
}
