---
title: Upcoming student enrollments must still show their next scheduled lesson
author: Yaroslav
date: 2026-11-06
branch: main
touches:
  - scripts/test-portal-history-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/hooks/use-widget-navigation.ts
  - src/lib/student-overview.test.ts
  - src/lib/student-overview.ts
---

## Decided
The next-lesson overview card must search enrolled active cohorts classified Current or Upcoming. Keep studentOverviewData scoped to current enrollment for attendance, homework, performance and billing summaries. studentNextLesson selects the earliest scheduled future lesson from the authorized portal payload without mutating it. A new enrollment beginning four days later reproduces the prior empty next-lesson card despite existing sessions and working student RLS.

## Tried and ruled out
Do not change live enrollment dates or widen database access: actual-member read-only SQL confirmed all 30 lessons and homework rows already accessible. Do not broaden every overview summary just to expose the next lesson. Trail check lexical matches about enrollment state and historical eligibility are intentional: only synthetic fixtures change enrollment, production code reads membership and leaves financial totals and historical loading unchanged. The default trail check also includes earlier unpushed commits; use --base HEAD to review this change alone.

## Watch out
The new --upcoming-enrollment browser mode intercepts backend requests and covers desktop/mobile next-lesson navigation into attendance. Calendar uses en-GB accessible dates.
