---
title: Homework attention rim follows responsive card corners
author: Yaroslav
date: 2026-10-19
branch: main
touches:
  - package.json
  - scripts/test-public-loading-browser.mjs
  - scripts/test-pwa-experience.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/student-homework-widget.css
  - src/components/pwa/InstallGuide.tsx
  - src/components/pwa/PortalStartup.tsx
  - src/components/pwa/PwaSettingsDialog.tsx
  - src/components/pwa/PwaUi.tsx
---

## Decided
The homework attention rim must inherit the card's responsive border radius. Pass border-radius: inherit through the widget-content and button wrappers, then inherit on portal-homework-glow. The card uses 18px below 640px and 22px above that breakpoint.

## Tried and ruled out
Keeping the glow at a fixed 22px makes its curve detach from the 18px mobile card edge. The shared LoadingShine CSS does not need modification.

## Watch out
The preview homework data may contain only completed records, so it may not mount LoadingShine. For local visual checks, mount the existing decorative markup on the preview card without changing account data. Browser checks confirmed matching radius and identical outer bounds at widths 390, 639, 640, and 1440, with reduced motion preserved. Branch-wide trail check flags unrelated existing changes in package.json, public-loading/PWA scripts, and supabase/config.toml; this CSS fix does not edit or reverse those decisions.
