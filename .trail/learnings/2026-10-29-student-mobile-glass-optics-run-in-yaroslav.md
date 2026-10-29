---
title: Student mobile glass optics run in a worker and portal catalogs load by locale
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/compare-glisse-performance.mjs
  - scripts/test-widget-navigation-browser.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/pwa/InstallGuide.tsx
  - src/components/pwa/PwaSettingsDialog.tsx
  - src/components/pwa/PwaUi.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass.css
  - src/i18n/LocaleProvider.tsx
---

## Decided
Keep the unpushed glass design and all existing local overview edits. MaterialSurface now uses GlassPanel: the Glisse 0.4.3 pixel math and PNG encoding run in a dedicated OffscreenCanvas worker, while DOM/SVG setup stays small on the main thread. Keep the upstream MIT notice. Cache up to 24 unused/recent lens dimensions, retain mounted lenses, debounce resizes, and fall back to original Glass if worker support fails or live backdrop-copy/rim behavior requires it. Chromium gets the same SVG filter; other engines keep Glisse's unmarked-backdrop blur/rim behavior.
Split full Russian and Chinese portal catalogs into dynamic imports. usePortalCatalog suspends on a cached promise; a lightweight preparation registration lets LocaleProvider load before committing/saving a manual selection. Failed downloads retain the current language and expose the existing translated retry message. Delayed loads do not remount the workspace. Keep all direct PWA translator consumers behind the same readiness hook; synchronous non-React callers must explicitly await loadPortalCatalog.
## Tried and ruled out
Do not disable the glass design, replace real Glisse menus, mount interactive children inside a material Suspense fallback, lower optical pixel density, or patch node_modules to improve scores. Production tests compare generated displacement/rim pixels with installed upstream Glisse at 390/320/768px @2x and cover worker errors and absent Worker support. Explicitly seed AURA_COMPARE_LOCALE (default en) in audits: the previous October 29 GitHub comparison relied on Chrome language detection, and baseline/local supported different locales, so those old scores are not a language-controlled benchmark.
## Watch out
The old navigation suite expected white gutters, a constant document scroll height despite live widget resizing, and a fully opaque contact shadow until cleanup. Align it with the already-unpushed tinted scene and fading-shadow behavior, while retaining width/footprint checks and adding a shadow-fades-before-cleanup assertion. The old white assertion failed on the pre-optimization build too. Updated navigation passes 200 checks. Chromium menus, wallpaper transitions, Chinese persistence and Chromium/WebKit overview matrices pass. Unit tests pass 560; typecheck and both production builds pass. Full lint retains the pre-existing domain.ts:164 no-explicit-any error; changed-source lint has no errors. Real-device GPU/installed-PWA/backend behavior remains outside these fixture tests. Nothing is pushed or deployed in this optimization task.
