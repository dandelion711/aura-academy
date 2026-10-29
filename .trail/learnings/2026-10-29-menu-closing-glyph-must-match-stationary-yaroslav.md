---
title: Menu closing glyph must match stationary trigger
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glisse-menus-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/styles.css
  - scripts/.tmp-desktop-tint-browser.mjs
---

## Decided
Keep action-menu trigger scale and translation stationary so its independent Button press spring cannot move the destination during Menu's closing crossfade. Share horizontal padding with the morph glyph, including the account trigger's asymmetric padding, and match its foreground color.
## Tried and ruled out
Changing Menu's spring timing cannot correct a mismatch between the glyph and trigger coordinate systems. Keep the existing Glisse Menu and its Glass lens.
## Watch out
The browser regression compares neutral glyph-child geometry with trigger-child geometry within 0.6 CSS pixels. This checks the handoff destination, not physical device frame rate. Allow the JavaScript morph to settle before selecting locale rows. Branch-wide trail check reports historical assessment/performance document conflicts unrelated to this CSS fix; no rejected production behaviors are restored.
