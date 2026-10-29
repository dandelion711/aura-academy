---
title: Safari chrome blue bands are outside wallpaper overscan
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - src/components/ui/portal-glass.css
---

## Decided
A user screenshot shows solid blue behind the iPhone status bar and Safari address control, while the webpage wallpaper fills the area between. Extending the student fixed pseudo-element by 20vmax does not by itself paint the wallpaper into Safari-owned chrome. The current student glass rules set the document canvas to #0756bd, and Safari may use a solid extension there. WebKit describes solid tint extensions around viewport-constrained elements: https://bugs.webkit.org/show_bug.cgi?id=301756

## Tried and ruled out
Do not claim fixed-element overscan alone fixes Safari browser chrome, or claim a page can force its background image into the browser-owned bars. The page already has viewport-fit=cover. Apple's black-translucent status bar setting applies to Home Screen standalone mode, not the Safari tab shown in the screenshot; changing it globally would affect other screens without fixing that browser tab.

## Watch out
Actual Safari rendering varies by version and browser layout. Physical iPhone testing is needed to evaluate any alternative tint, safe area or installed-app change. Keep separate user modifications in portal-glass.css untouched.
