---
title: Back navigation hover belongs to the whole island
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
---

## Decided
The user wants hovering either the back arrow or its label to illuminate the entire navigation island, like other glass controls. Apply the existing Glisse active glass color to student-location-material from the capsule hover state, gated to fine hover pointers. Use the shared island for pressed feedback too.

## Tried and ruled out
Do not leave the generic stable-button hover color on the nested arrow face. The capsule-specific transparent-face selector must outrank it, otherwise the arrow lights as a separate little button.

## Watch out
The glass is a decorative child behind native navigation targets. Keep the text-sized spring geometry and navigation handlers unchanged. Focused Chromium checks compare arrow hover, text hover and pointer exit at desktop and phone widths.
