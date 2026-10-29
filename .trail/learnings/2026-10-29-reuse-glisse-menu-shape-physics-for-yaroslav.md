---
title: Reuse Glisse Menu shape physics for the overview return capsule
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glass-polish-browser.mjs
  - scripts/test-location-capsule-browser.mjs
  - scripts/test-widget-navigation-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalLocationCapsule.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/student-navigation.ts
  - src/components/ui/portal-glass.css
  - src/hooks/use-portal-location.ts
---

## Decided
The user identified Glisse's documented Menu expansion as the desired motion reference for the dynamically sized overview return control. This supersedes the earlier overview-return-capsule note's 220ms WAAPI approach. Glisse 0.4.3 Menu uses unit-mass shape springs with stiffness 600/damping 46 to expand and 900/57 to contract. PortalLocationCapsule adapts these exact coefficients through the already installed React Spring runtime (tension/friction), retargeting width and height on its isolated decorative face. This keeps the rounded glass ends round and preserves native text and back navigation. The Glisse Menu component itself would introduce unrelated dropdown behavior; its createSpring helper is private.

## Tried and ruled out
Looking only at Glass's public div props misses the reusable motion design inside Menu. Consult Menu's upstream source and the installed version before concluding Glisse has no relevant resize animation. The initial transform-only fixed-duration interpolation is superseded by the user's Menu reference.

## Watch out
The broader navigation browser test selected the first aria-haspopup menu control even when it was the hidden desktop mobile-menu button with a zero-size rectangle. Select a visible control for toolbar hit testing. Increasing startup wait time does not repair this selector. The standard vite preview command also fails for the default Cloudflare build because it expects dist/server/server.js; this is a preview setup failure, not a navigation result. Focused Chromium tests use the running development server and synthetic preview data.
