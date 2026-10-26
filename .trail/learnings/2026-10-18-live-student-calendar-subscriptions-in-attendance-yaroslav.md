---
title: Live student calendar subscriptions in attendance
author: Yaroslav
date: 2026-10-18
branch: main
touches:
  - src/components/portal/CalendarSubscription.tsx
  - src/components/portal/StudentPortal.tsx
  - src/lib/calendar-subscription.ts
  - supabase/functions/calendar-feed/handler.ts
  - supabase/functions/calendar-feed/calendar.ts
  - supabase/functions/calendar-feed/index.ts
  - supabase/migrations/20261018130127_student_calendar_feeds.sql
  - docs/personal-calendar-feeds.md
---

## Decided
Attendance offers a live, read-only per-student calendar subscription only: Apple webcal action plus copyable HTTPS URL, with no one-off event or file download UI. The calendar-feed Edge Function signs a persistent random feed ID with a dedicated CALENDAR_FEED_SIGNING_KEY; the database stores only its owner and ID. Verified Auth controls management. Feed GETs verify HMAC and current database access before returning calendar data or 304. Audit account mutations are denied in both the handler and service-only RPC. Enrollment boundaries, pauses, and retained attendance history match participates/portalLessons. Persistent event revisions follow lesson edits and class-name changes. All eligible generated lessons form a complete snapshot, so moved and removed events reconcile without an export-specific date window.

## Tried and ruled out
A downloaded .ics snapshot does not keep updating. Browser-session JWTs cannot support unattended calendar fetching. A status request must never silently enable or rotate an existing feed. No calendar-specific OAuth or writable calendar account is needed. The branch-wide trail check currently flags pre-existing changes in scripts/test-public-loading-browser.mjs and scripts/test-pwa-experience.mjs; this calendar change does not edit those files or reverse those learnings.

## Watch out
Production activation requires the migration, calendar-feed deployment, and a stable server-only signing secret; rotating the secret invalidates existing URLs. Revocation stops future fetches but cannot erase provider caches. Feed URLs are bearer credentials, including in infrastructure request logs. Native Apple/Google/Outlook polling and deletion reconciliation still require real-client testing. Automated coverage includes signed URL lifecycle, ETag revocation, privacy, engine-projected participation, UTF-8 iCalendar serialization, and intercepted desktop/phone UI flows. trail check without explicit file paths omits untracked additions.
