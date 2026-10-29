---
title: Widget springs must settle below visible viewport precision
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/lib/widget-navigation-motion.ts
---

## Decided
Tighten widget zoom and travel spring precision from 0.001 to 0.00001. Their values are normalized across a viewport, so the old stopping tolerance left the final visible closing source about 0.1–0.25 CSS pixels away from the live tile. Removing it snapped text and icons to their resting coordinates.
## Tried and ruled out
The Homework trace showed matching tile dimensions and child layouts; a layout rewrite was unnecessary. The new closing regression failed at x=852.85895 versus 853 before the tolerance change, then passed with every bound and text/icon edge within 0.02 CSS pixels.
## Watch out
Focused synthetic Chrome opening/closing checks cover 1440x900, 390x844 and 844x390, plus the script's teacher launch probes. This is not every widget or physical Safari certification. More precise settling extends the spring's near-invisible tail. Concurrent scene work committed the regression script while this fix was in progress; the spring change is committed separately. Branch-wide trail check's historical report conflicts remain unrelated.
