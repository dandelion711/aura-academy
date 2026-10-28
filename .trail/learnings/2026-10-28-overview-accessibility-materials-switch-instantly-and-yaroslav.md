---
title: Overview accessibility materials switch instantly and fixtures set their language
author: Yaroslav
date: 2026-10-28
branch: main
touches:
  - scripts/test-widget-navigation-browser.mjs
  - src/components/portal/StudentHomeworkWidget.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - scripts/test-overview-glass-browser.mjs
  - src/components/portal/OverviewWidgetMaterial.tsx
---

## Decided
When reduced transparency or increased contrast selects solid overview cards, disable their CSS transitions as well as hiding the Glisse layer. The production build exposed a brief transparent interval because reduced-motion styles still allowed a background-color transition. The focused regression now requires fully opaque white or dark-blue fills after preference changes.

English-label navigation checks explicitly seed gou-locale=en. The app's default language can otherwise make an account-button locator fail before the intended navigation assertion. Seed preview/auth/language storage only for the application origin. This changes test setup, not product locale behavior.

## Tried and ruled out
Waiting only for matchMedia to report the new preference does not prove the fill is opaque. Two animation frames were insufficient while background-color was still transitioning. Test the actual solid fill and make the accessibility switch immediate.

## Watch out
Trail's branch-wide check matches old assessment/report prose, and its focused check also matches correctly retained rules such as inherited radius and stationary buttons. These are lexical matches: the implementation retains native buttons, isolated decorative material, white expanded workflow interiors, origin-guarded synthetic fixtures, and the existing snapshot timing. Record this interpretation in the commit rather than rewriting historical learnings.
