---
title: Analytics RUP conversion uses official USD bridge
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/lib/analytics/api.ts
  - src/lib/analytics/rates.test.ts
  - src/lib/analytics/rates.ts
  - supabase/functions/admin-analytics/handler.ts
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
---

## Decided
The owner chose a verified RUP source after the live ledger's EUR/RUB/RUP request failed. Frankfurter returns 422 for RUP. Fetch the dated official USD/RUP quote from Bank of Pridnestrovie server-side behind active-admin authorization, then combine it with Frankfurter USD cross-rates. Never send RUP to Frankfurter or substitute RUB. Existing decimal precision, full-coverage validation and seven-day freshness checks remain in force. Identify both sources in the conversion caption.

## Tried and ruled out
A generic retry cannot repair an unsupported currency. Do not hard-code the observed 16.1 RUP/USD as a perpetual rate, silently omit RUP, or expose a partial combined financial total. Fail closed if the official dated quote cannot be parsed or is stale.

## Watch out
One target unit is quoted in source units: convert each saved minor-unit amount to major units, divide by that quote, then sum before display rounding. For target EUR, RUP-per-EUR equals RUP-per-USD times USD-per-EUR. For target RUP, source-per-RUP equals source-per-USD divided by RUP-per-USD. Official HTML can change, so parsing is narrow and guarded. Actual screens remain with the owner.
