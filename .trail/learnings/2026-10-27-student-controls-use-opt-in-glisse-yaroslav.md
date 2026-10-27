---
title: Student controls use opt-in Glisse-inspired glass surfaces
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
Give the nine requested student controls a Glisse-inspired CSS material: pill controls, translucent rounded menus, bright rims, a floating sidebar, and a filled sign-in action. Keep Radix menu and sheet primitives and the existing navigation indicator. Shared LanguageSwitcher, NotificationBell and NotificationInbox opt in with a glass prop; portalled surfaces carry explicit student classes. Both password and private-link sign-in buttons are styled. StudentClassSelect replaces native selectors in Performance and both Billing implementations while callers retain their values and routing callbacks.

## Tried and ruled out
Glisse is a visual reference, not an installed dependency or a claim of optical refraction. Context7 did not index Glisse, so its official source supplied the reference; Radix documentation was available through Context7. Avoid changing global primitive styling, which would also redesign staff and public menus. Avoid styling only descendants of student-workspace: portalled menus and the mobile sheet render outside it.

## Watch out
CourseBilling is the active course-backed student billing screen; BillingView is the alternate legacy path. Staff student previews reuse student content, so the class selector presentation follows those screens while the outer staff shell retains its appearance and permissions. No backend or authentication changes. Reduced transparency, higher contrast, no-backdrop-filter and reduced motion variants are included. User requested to do checks themselves: no build, typecheck, lint, tests or application browser verification were run for this change. Visual appearance and interactions remain for user review.
