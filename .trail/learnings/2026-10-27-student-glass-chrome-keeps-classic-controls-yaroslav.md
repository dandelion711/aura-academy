---
title: Student glass chrome keeps classic controls and stable popup geometry
author: Yaroslav
date: 2026-10-27
branch: codex/student-glass-polish
touches:
  - scripts/glisse-browser-fixture.mjs
  - scripts/test-glisse-browser.mjs
  - scripts/test-widget-navigation-browser.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/CoursePortalFinance.tsx
  - src/components/portal/NotificationCenter.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/components/ui/portal-glass.tsx
---

## Decided
Student controls now share an appearance seam in use-portal-appearance.ts. Glass is the default; classic retains the solid toolbar/sidebar, shared plain buttons, Radix menus and native class selection, with no visible settings toggle yet. setPortalAppearance is ready for that later control. The optional portal-glass-material module loads only after the browser preference resolves; fresh classic browser sessions request no material module. Glass chrome uses a floating location capsule and account controls over a tinted canvas, with the current screen on its own row below 480px. The back arrow sits outside the expanding widget window, and performance plus both billing selectors belong to their heading rows.

## Tried and ruled out
Do not anchor popups to the spring-transformed visual button: fractional bounding boxes make the popup chase the press. Keep the native button stationary and reflect Glisse's spring scale/translation onto its inset face without React frame updates. Do not add body scrollbar compensation when the root already reserves a stable gutter. Preserve the root gutter and suppress the redundant student body margin during Radix scroll locking. For real gutter tests, remove Playwright's default --hide-scrollbars argument and force an actual styled scrollbar; otherwise an overlay-only test can miss the issue. Capture ephemeral snapshot headings when mounted rather than waiting for them after a short animation ends.

## Watch out
Chrome checks cover 1440/768/390/320px and classic 1440/320px, including spring motion with stable anchor/popup positions, native scrollbar layout, immediate back hit testing and inline selectors. The nine-control suite and 199-assertion navigation suite provide separate workflow coverage. Typecheck, targeted lint, 553 unit tests and both deployment builds pass. WebKit's authenticated synthetic page did not become usable in either appearance; public login rendered, but authenticated DOM evaluation stalled after a profile response. This is unresolved, not Safari certification. Synthetic CORS responses now list Authorization/client headers explicitly, so future best-practice audits will not reproduce the old harness's wildcard-header warning. The branch-wide trail check still reports historical assessment/report keyword matches; those observations do not restore any rejected production behavior.
