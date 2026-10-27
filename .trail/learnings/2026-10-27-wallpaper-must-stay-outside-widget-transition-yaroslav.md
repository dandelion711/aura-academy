---
title: Wallpaper must stay outside widget transition canvases
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - src/hooks/use-widget-navigation.ts
  - src/styles.css
  - scripts/test-widget-wallpaper-browser.mjs
---

## Decided
The student wallpaper is a permanent fixed shell layer. A transparent --portal-app-canvas lets the widget transition host, overview backdrop, mask, and page reveal that same artwork. The navigation hook detects this canvas token, omits the temporary depth scrim, and fades overview content over spring progress 0.06–0.22 before workflow content starts appearing at 0.22. On dismissal hide only the live overview while its inert snapshot owns the transition, then restore its original inline style on completion, reversal, resize, or interruption. Staff and reduced-transparency/increased-contrast canvases keep their previous opaque behavior.

## Tried and ruled out
The earlier wallpaper learning said to keep transition canvases opaque. The user reported visible disappearance/reappearance, and the hook's pale canvas layers explained it: they cover the wallpaper during motion and disappear at cleanup. Supersede that specific recommendation with transparent student transition layers. Fading overview content late (0.46–0.82) exposed overlapping overview/workflow text through the transparent page; fading it before workflow reveal avoids that ghosting. Do not duplicate, scale, or reload wallpaper inside snapshots.

## Watch out
The regression script exercises synthetic student Homework opening/closing at desktop, portrait, and landscape sizes, plus reversal, resize interruption, reduced motion, and reduced transparency. It samples every animation frame for canvas opacity, steady wallpaper geometry and image, and the text handoff. This is Chrome validation, not physical-device or Safari performance certification. Branch-wide trail check still flags 20 lexical conflicts in historical Glisse assessment/performance files; these changes leave those documents unchanged and do not reintroduce their rejected approaches.
