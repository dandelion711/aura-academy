---
title: Analytics implementation review preserves financial and access invariants
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - docs/admin-analytics-implementation.md
  - scripts/test-analytics-loading.mjs
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/portal/analytics/AnalyticsControls.tsx
  - src/components/portal/analytics/CashflowChart.tsx
  - src/components/portal/analytics/analytics.css
  - src/lib/analytics/api.ts
  - src/lib/analytics/demo.ts
  - src/lib/analytics/rates.test.ts
---

## Decided
Reviewed the 20 findings from trail check --base HEAD for the monthly analytics implementation. All findings target prose in docs/admin-analytics-implementation.md, not executable changes. Proceed with the change and explain this review in its commit. Preserve the document's accurate definitions and limitations rather than editing terminology to evade the matcher.

## Tried and ruled out
The matched words do not reintroduce filtered-wallet allocation, receipt leakage, mixed currencies, local-only authorization, automatic homework completion, status mutation, deletion, or calendar/student impersonation. The implementation checks the current active admin role on the server, calculates complete-ledger wallets first, filters split receipts by leg, treats payments separately from earnings, and rejects incomplete FX. No exam/video/notification/locale/calendar behavior is changed by the analytics feature.

## Watch out
Under-the-hood tests and the bundle graph pass; screen checks belong to the user for this task. Frontend and the new read-only Edge Function have not been deployed. The report includes retained historical cohorts without expanding initial portal loading; cold-storage data remains excluded. Existing exam TypeScript errors are separately disclosed.
