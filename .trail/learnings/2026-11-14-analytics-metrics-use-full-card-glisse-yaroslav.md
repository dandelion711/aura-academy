---
title: Analytics metrics use full-card Glisse buttons and tolerate older reports
author: Yaroslav
date: 2026-11-14
branch: main
touches:
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/portal/analytics/analytics.css
  - scripts/test-analytics-metrics-browser.mjs
---

## Decided
The owner corrected the label-only interaction: all four admin analytics metric cards must be full-surface clickable Glisse widgets, with only Tuition billed toggling the displayed metric. Reuse OverviewWidgetMaterial as pointer-inert decoration behind native buttons; preserve classic and accessibility solid fallbacks. A missing billingProjection from an older backend response displays Unavailable instead of crashing Object.entries. CSV omits absent totals instead of throwing.
## Tried and ruled out
Do not treat a missing projection as zero or substitute delivered billing. Do not put interactive content inside lazy material boundaries. Reviewed the four trail check matches: real shared Glisse decoration, inherited radii and isolated metric styles preserve the cited invariants, with no exam placeholder or workflow gutter changes.
## Watch out
Synthetic Chromium regression checks four Glisse surfaces, card-padding click, keyboard toggle, inert other cards and older/current reports. It does not verify live backend deployment or device optics. A backend without billingProjection still needs updating to supply the actual total.
