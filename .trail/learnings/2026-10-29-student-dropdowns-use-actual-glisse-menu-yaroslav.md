---
title: Student dropdowns use actual Glisse Menu
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glass-polish-browser.mjs
  - scripts/test-glisse-browser.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/NotificationCenter.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass.css
  - src/components/ui/portal-glass.tsx
  - scripts/test-glisse-menus-browser.mjs
  - src/components/ui/portal-action-menu.tsx
---

## Decided
At the user's explicit request, the student glass language, notification, account and mobile-navigation action menus now render Glisse 0.4.3 Menu itself. This supersedes the earlier guidance to use only Radix dropdowns with a Glass wrapper. PortalActionMenu shares the entry model and a lazy native fallback; MaterialMenu supplies scroll/resize dismissal, arrow-key entry, typeahead and Tab behavior around Glisse's own shape morph, drag highlighting, actions and focus restoration. Classic and staff menus retain their prior components. Class comboboxes still use Radix Select because they represent a selection rather than an action menu.

## Tried and ruled out
Glisse Menu accepts action entries and separators, not arbitrary popup children. Keep profile metadata, notification status/error text in disabled informational entries, and give Retry its own action instead of nesting a button inside a menu item. Keep the existing notification read/retry/navigation and sign-out handlers. Constrain menu width to the viewport space available at its aligned trigger edge; shifting the card independently would detach the morph from its origin. On touch, bypass Glisse's pointer-capture scrub gesture inside the menu so long lists scroll natively; regular click activation still selects entries.

## Watch out
The focused Chromium fixture matrix covers 1440/768/390/320px, English/Russian switching, typeahead, Escape/Tab, outside click, scroll dismissal, notification reads, account settings, mobile navigation, reduced motion, classic 1440/320px, a short-screen long inbox and error/retry/empty states. These checks do not certify physical Safari or device frame rate. Previous tests that assert Radix popup geometry for the language control must now assert Glisse surface morphing; class-select anchors remain stationary. Seed the English locale before legacy login tests rather than assuming Chrome's language. The branch-wide trail check still reports historical assessment/performance prose; this user-authorized Menu migration does not restore those rejected production behaviors.
