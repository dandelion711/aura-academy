---
title: Calendar daily hints and one-hour reminders stay client-controlled
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - supabase/functions/calendar-feed/calendar.ts
  - supabase/functions/calendar-feed/handler.test.ts
  - supabase/migrations/20261027043325_calendar_daily_refresh_and_reminders.sql
  - docs/personal-calendar-feeds.md
---

## Decided
The feed now suggests daily refresh instead of 15 minutes and embeds one DISPLAY VALARM per lesson, triggered one hour before its start. The user requested daily refresh and one-hour calendar notifications. These reminders run in the calendar app, with no new per-lesson Supabase job or invocation. Existing lesson calendar revisions and modification times were advanced once through a migration so current subscribers can receive the new alarm while preserving UIDs and URLs. The calendar-feed backend is deployed as version 4; the signing key was preserved.

## Tried and ruled out
The webcal URL and REFRESH-INTERVAL metadata cannot force Apple's Auto-refresh selection or override notification permissions. A subscription that displays one week needs its calendar setting changed by the recipient. Mac Remove Alerts/Ignore alerts and iPhone Event Alerts also control delivery. Invocation allowance percentages are not percentages of database CPU capacity. A 304 still performs the schedule RPC and serialization, saving payload bandwidth rather than removing database work. No new server push scheduler is needed for calendar reminders.

## Watch out
The free plan's 500,000 monthly invocations are shared across the organization. At 100 independent subscriptions, daily/hourly/15-minute polling gives 3,000/72,000/288,000 monthly invocations before other usage or retries. One observed live database read took roughly 85 ms; this is not a CPU benchmark or a latency guarantee. Live checks verify the daily feed metadata and credential lifecycle; local tests verify the alarm structure, escaped content, and start-relative trigger. Native Apple notification firing and refresh timing remain unverified. Daily refresh can leave same-day timetable changes stale. Concurrent student-shell UI changes are outside this backend-only commit, and no push is authorized.
