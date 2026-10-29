---
title: Back island uses one native stretch control
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-location-capsule-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalLocationCapsule.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
---

## Decided
The user clarified that Glisse stretch, like hover, must affect the entire back-navigation island. Render the arrow and label inside one GlassButton. MaterialButton reflects this control's existing Glisse scale/translation onto its capsule ancestor, moving the glass and all content together. Other controls retain their stationary popup-anchor behavior.

## Tried and ruled out
Separate arrow and label buttons give the arrow its own spring gesture. Moving only the decorative face would leave the content behind. Do not measure the island's transformed bounding rectangle for text resizing: measure its natural CSS dimensions, with zero size when hidden.

## Watch out
Clear capsule transforms when the interactive control unmounts on return to overview. Reduced-motion CSS suppresses whole-island transforms. Chromium gesture checks cover presses originating on both arrow and label, plus the existing 320/390/768/1440 text-sizing and keyboard-return matrix.
