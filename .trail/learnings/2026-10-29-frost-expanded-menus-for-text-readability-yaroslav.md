---
title: Frost expanded menus for text readability
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glisse-menus-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/lib/widget-wallpaper.ts
  - src/styles.css
  - scripts/.tmp-shared-tint-browser.mjs
---

## Decided
At the user's request, increase the expanded student menu material's light tint from 50% to 72% and blur from 12px to 24px. Keep the real Glisse Glass lens inside Menu's morphing surface. The stronger frost reduces wallpaper detail and color behind menu text.

## Tried and ruled out
The earlier 50% tint and 12px blur preserved too much background for the user's preferred readability. This tuning supersedes those numeric values in the prior expanded-menu learning, not its Glass integration.

## Watch out
Keep tests aligned with the new material values. Accessibility overrides still target .aura-menu-material. Do not include concurrent wallpaper and heading edits when committing the shared CSS.
