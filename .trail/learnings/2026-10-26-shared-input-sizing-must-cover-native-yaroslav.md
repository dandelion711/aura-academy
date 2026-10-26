---
title: Shared input sizing must cover native controls and form wrappers
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - package.json
  - scripts/test-public-loading-browser.mjs
  - scripts/test-pwa-experience.mjs
  - scripts/test-teacher-cohorts-browser.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/student-homework-widget.css
  - src/components/pwa/InstallGuide.tsx
  - src/components/pwa/PortalStartup.tsx
  - src/components/pwa/PwaSettingsDialog.tsx
---

## Decided
Mobile overflow can originate in native select intrinsic widths and fieldset minimum-content sizing, not only shared Input components. Added shrinkable form/fieldset/label defaults and editable control minimum/maximum inline sizes in the CSS base layer. Shared Input, Textarea and SelectTrigger also get width utilities; date/time/datetime-local controls use the existing Safari reset beyond cohort setup. Isolated Chromium/WebKit fixtures reproduced overflow before and passed at 320–1440px after; actual cohort creation details/students passed expanded mobile WebKit checks.

## Tried and ruled out
Do not hide overflow on the page as a substitute for fixing control sizing. Existing 16px font protection already handles focus zoom. Keep explicit max-width utilities functional and exclude checkboxes/radios/ranges/hidden controls. Profile workflow test timed out waiting for Sign out; teacher workflow later failed its billing-refresh assertion, so neither is a complete passing workflow result.

## Watch out
Physical-device keyboard and native picker behavior remain unverified. Very narrow columns may fit but truncate date values; stack fields when full values must remain readable. Branch-wide trail check flagged other workspace changes (payment, calendar, PWA/performance); none of the input-layout files were flagged. Preserve that concurrent work and resolve those flags in its own scope.
