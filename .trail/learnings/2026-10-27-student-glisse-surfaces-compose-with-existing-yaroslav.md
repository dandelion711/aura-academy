---
title: Student Glisse surfaces compose with existing popup behavior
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
Pin Glisse 0.4.3 and compose its Button and Glass components in src/components/ui/portal-glass.tsx with Radix popup and select primitives. The student workspace opts into glass language, account and notification menus; staff chrome keeps its existing components. The shared login and student-link sign-in buttons also use Glisse. Student billing has two implementations, CourseBilling and BillingView; both class selectors and PerformanceView use GlassClassSelect. Shared student previews inherit these class controls while keeping their existing read-only identity and permissions.

## Tried and ruled out
Glisse was not indexed in Context7; use its official source and published types for its APIs. Its standalone Menu only exposes action entries, so compose Glass with existing Radix menus and selectors to retain popup positioning, focus restoration, notification status/error content, and selection semantics. Do not globally replace shared staff controls or alter notification, authentication, calendar or billing operations for a visual change.

## Watch out
Glisse injects its own CSS and follows system dark mode by default; explicit aura-glass light tokens keep these surfaces consistent with the current portal, including portaled content. Override legacy opaque popup/sidebar backgrounds with scoped selectors. Preserve 44px targets, reduced-motion handling and reduced-transparency styling. The user explicitly reserved validation for themselves on this task: no build, typecheck, lint, automated tests or browser checks were run. All UI behavior and browser rendering still need their validation.
