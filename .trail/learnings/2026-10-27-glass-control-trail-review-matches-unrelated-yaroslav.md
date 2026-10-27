---
title: Glass control Trail review matches unrelated glow and earlier reports
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - src/components/LanguageSwitcher.tsx
  - src/components/auth/StudentLinkPage.tsx
  - src/components/portal/CalendarSubscription.tsx
  - src/components/portal/CoursePortalFinance.tsx
  - src/components/portal/NotificationCenter.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/routes/login.tsx
  - src/styles.css
  - src/components/portal/StudentClassSelect.tsx
---

## Decided
For the student glass-control change, retain the new CSS dimensions. The required trail check reports lexical matches rather than a conflict with the existing card glow geometry. The control shadow uses 22px as a blur radius, and selectors use 18px padding; these are not the mobile card glow border radius. The existing glow and widget-card rules are unchanged.

## Tried and ruled out
The branch-wide check also includes the previously committed docs/glisse-ui-assessment-2026-10-27.md and docs/performance-audit/glisse-measurements-2026-10-27.json. Do not rewrite those earlier reports to silence keyword matches. Comparing this change with HEAD isolates the unrelated 22px/18px match in the new control CSS.

## Watch out
Document the lexical review exceptions in the UI commit message. This repository-note review is not an application test: the user retained build, lint, typecheck, tests and browser verification for this task.
