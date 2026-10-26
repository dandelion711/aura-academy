---
title: Keep login catalogs and locale state outside portal and marketing bundles
author: Yaroslav
date: 2026-10-18
branch: main
touches:
  - scripts/test-public-loading-browser.mjs
  - scripts/test-pwa-experience.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/pwa/InstallGuide.tsx
  - src/components/pwa/PortalStartup.tsx
  - src/components/pwa/PwaSettingsDialog.tsx
  - src/components/pwa/PwaUi.tsx
  - src/components/pwa/PwaUiLoader.tsx
  - src/context/PwaProvider.tsx
  - src/i18n/I18nProvider.tsx
---

## Decided
Login now uses a dedicated 40-message English/Russian catalog and LoginErrorMessage, checked against the existing portal translations. Shared locale preference and its provider live in LocaleProvider.tsx; locale-only consumers use useLocale. Marketing consumers retain useI18n from I18nProvider.tsx, which adds the marketing catalog only where used. Both hooks use the same context. Production login modulepreloads fell from 15 to 12 requests, 1121006 to 772254 raw bytes, and 322688 to 236646 independently gzipped bytes. PWA configuration discovery waits for a restored real account; signed-out/preview subscription cleanup does not wait for a push key.

## Tried and ruled out
Do not lazily load the full portal error component on failed login: diagnostics must work without another download while offline. Do not remove session restoration or startup animation to improve the entry score; this change preserves those behaviors. Do not let a browser fixture overwrite its initial locale on every navigation when testing persistence: initialize storage only when no saved preference exists.

## Watch out
The small login catalog intentionally duplicates existing wording and has parity/source-coverage tests to catch drift. Keep root, language selector, and locale-only PWA/startup consumers on LocaleProvider or the marketing catalog returns to initial loading. The push test removes the compiled public key and asserts zero requests before sign-in and exactly one afterward; do not weaken its fixture assertion. trail check reports lexical false positives in synthetic browser tests: waiting for hydration is test synchronization, not a production login gate; signed-out login checks are intentional; fake RPC/Auth replies do not change permissions or production data. Explain these matches if committing. Measurements and validation are in docs/performance-audit/login-performance-improvements-2026-10-18.md; local Lighthouse comparisons do not certify deployed CI scores.
