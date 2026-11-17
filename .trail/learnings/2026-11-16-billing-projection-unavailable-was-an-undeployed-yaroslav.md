---
title: Billing projection unavailable was an undeployed analytics backend
author: Yaroslav
date: 2026-11-16
branch: main
touches:
  - src/lib/analytics/report.ts
---

## Decided
On November 16 the production admin-analytics Edge Function was still version 3 and its bundled report.ts contained no billingProjection. Deployed version 4 through Supabase with only src/lib/analytics/report.ts replaced by the repository version; preserved all other deployed files and verify_jwt=true. The existing frontend now receives the projection field.
## Tried and ruled out
A frontend Unavailable guard only prevents a crash; it does not complete a server-calculated feature. No extra frontend fallback, schema change, domain reconciliation update or client-side financial calculation was needed.
## Watch out
Verified deployed report source matches the repository and status is ACTIVE. All 15 report/handler tests passed. An authenticated live request using the existing audit admin returned integer projection totals covering delivered billed totals. No customer browser session was inspected; refresh analytics to replace cached older responses. Deploy backend changes alongside frontend features that consume new response fields.
