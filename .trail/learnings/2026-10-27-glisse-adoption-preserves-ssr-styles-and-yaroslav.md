---
title: Glisse adoption preserves SSR styles and assessment boundaries
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - package-lock.json
  - package.json
  - src/components/LanguageSwitcher.tsx
  - src/components/auth/StudentLinkPage.tsx
  - src/components/portal/CalendarSubscription.tsx
  - src/components/portal/CoursePortalFinance.tsx
  - src/components/portal/NotificationCenter.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/routes/login.tsx
---

## Decided
The student Glisse integration imports glisse/styles.css explicitly so the server-rendered page receives the base styles before client-side initialization. Aura's scoped overrides follow it. No data-glisse-backdrop markers are added, avoiding opt-in subtree-copy refraction on non-Chromium browsers.

## Tried and ruled out
The branch-wide trail check produced 20 keyword conflicts in already-existing docs/glisse-ui-assessment-2026-10-27.md and docs/performance-audit/glisse-measurements-2026-10-27.json. These describe limitations and historical measurements; the current UI changes do not edit those documents, reintroduce their rejected approaches, or claim those measurements validate the integration. Record this distinction in the integration commit rather than rewriting past learnings or assessment evidence.

## Watch out
The package also injects CSS at runtime; application overrides must remain specifically scoped and must not depend solely on utility class ordering. Actual build and browser validation of the new integration remains with the user by explicit request.
