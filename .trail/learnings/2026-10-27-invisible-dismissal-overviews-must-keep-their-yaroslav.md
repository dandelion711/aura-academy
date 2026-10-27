---
title: Invisible dismissal overviews must keep their hit targets
author: Yaroslav
date: 2026-10-27
branch: codex/student-glass-polish
touches:
  - src/hooks/use-widget-navigation.ts
  - scripts/test-widget-navigation-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
---

## Decided
When a wallpaper-backed widget dismisses, set the live overview opacity to zero while the inert snapshot paints the return. Keep its hit targets available so clicking a widget reverses dismissal. Restore the original inline style on disposal. The wallpaper regression checks live opacity zero; navigation checks reopening during dismissal and the greeting in both the live DOM and snapshot.

## Tried and ruled out
Using visibility:hidden prevented duplicate overview paint but also removed pointer hit targets. The existing reversal regression then timed out trying to reopen a widget during dismissal. Matching workflow gutters to the outer workspace color is an outdated test expectation after the white-widget-interior change: assert the widget's white interior while the separate wallpaper test verifies the transparent snapshot host.

## Watch out
Live overview innerText is not a stable visibility-independent assertion during dismissal. Compare textContent and the visible snapshot greeting, then verify the live page is restored after settlement. Keep snapshots inert and hidden from assistive technology; do not make snapshot copies interactive to work around the hit-target problem. Trail check's historical-report lexical matches do not invalidate this targeted interaction fix.
