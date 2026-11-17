---
title: "Monthly admin analytics separates billing, earnings and recorded payments"
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - src/components/portal/StaffPortal.tsx
  - supabase/config.toml
  - docs/admin-analytics-implementation.md
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
  - docs/exam-ui-screenshots/07-student-camera-setup.png
---

## Decided
The owner refined analytics to prioritize monthly student billing and teacher payments, allow a custom period, and optionally convert all financial figures at current reference rates. Implement a separate active-admin-only read endpoint over the retained ledger. Keep earned-by-lesson-date, receipt-by-date and payment-by-audit-recording-date separate. Compute authoritative complete-ledger balances before filtering and deduplicate shared student/currency wallets. Use Glisse controls with classic alternatives and lazy feature/CSS/chart loading; skip staff history/homework reads on Analytics.

## Tried and ruled out
Do not treat paid-to-date on a lesson as cash paid during the selected period, sum currencies before conversion, apply historical FX when the requested mode is current-rate estimates, or display a partial combined total when a currency has no fresh rate. Do not infer completion from seeded homework statuses. Do not change ledger data or existing financial formulas to produce analytics. New endpoint and client changes are local; no production deployment is included.

## Watch out
The user explicitly reserved actual desktop/phone screen checks for themselves on this task; verification is under the hood only. Tests cover money, dates/timezones, missing rates, permission checks, pagination, and startup bundle isolation. Client search normalization must match server normalization or response-key checks reject valid results with whitespace. Current unpaid/funded balances are not historical month-end snapshots. Full TypeScript retains unrelated ExamMedia maxBitrate and StudentExamSetup unused VideoOff errors. Trail check can lexically flag retained safety rules: authoritative wallets, current/history load isolation, native classic controls and no inferred homework completion remain intentional.
