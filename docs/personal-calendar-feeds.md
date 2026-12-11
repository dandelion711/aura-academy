# Live lesson calendar subscriptions

Students and teachers can open **Attendance → Subscribe to calendar** and enable a personal feed. The dialog offers **Add to calendar** (`webcal:`, opening the device's default calendar app) and a copyable subscription URL for Google Calendar, Outlook, and other compatible apps. It has no download, one-off event creation, or file-import action. Calendar subscriptions are read-only; the calendar app controls refresh timing.

## Production activation — 27 October 2026

The backend is deployed to the Aura University Supabase project (`vwazzlonsewdakxmqirg`):

- Applied `20261018130127_student_calendar_feeds.sql`; migration history matches the checked-in version. All 398 existing lessons received calendar version records, and both new private tables have RLS enabled.
- Configured `CALENDAR_FEED_SIGNING_KEY` with 32 cryptographically random bytes. The value was uploaded from a temporary file with owner-only permissions, then the file was removed. No secret value is stored in Git or deployment notes.
- Deployed `calendar-feed` version 3 with platform JWT verification disabled and application authentication intact. Other Edge Functions were not redeployed.
- Fixed the management root check to accept the runtime path `/calendar-feed` as well as the public `/functions/v1/calendar-feed` path. Supabase strips the public prefix before forwarding requests; the previous comparison returned 404 before authentication. Feed subpaths remain ineligible for management requests.

Live HTTP verification used two temporary, unenrolled student accounts, including one read-only audit account. Verified authenticated enable/status, stable subscription URLs, unauthenticated retrieval of a signed empty calendar, ETag revalidation (304), tamper rejection (404), revocation even with a cached ETag (404), a new URL after re-enabling, unauthenticated management rejection (401), and audit mutation rejection (403). Both temporary accounts and their feed records were removed afterward. Existing student enrollments and lesson schedules were not changed.

Local verification passed eight handler tests, 31 isolated database assertions, Deno type checking, targeted lint, and formatting checks. The database cancellation fixture now uses an administrator's explicit cancelled outcome: the newer teacher-cancellation command requires a replacement, which the fixture's bounded enrollment cannot cover. Production checks confirmed that only the service role can call the two calendar RPCs. Security advisors reported no calendar-related findings; the project's 18 unrelated advisory notices remain outside this deployment's scope ([Supabase advisor guidance](https://supabase.com/docs/guides/database/database-linter)).

This activation deploys the backend only. It does not publish a frontend build or establish real Apple/Google/Outlook polling behavior. Native calendar refresh and deletion reconciliation still require device/provider testing.

## Daily refresh and one-hour reminders — 27 October 2026

Deployed as `calendar-feed` version 4 with the reminder migration recorded as `20261027043325`. Nine handler tests and 31 database assertions pass. Live checks confirmed daily metadata in the delivered calendar, unchanged credential lifecycle protections, and cleanup of the temporary probe accounts. Alarm structure is verified locally; actual device notification delivery is not yet tested.

The feed now suggests daily polling with `REFRESH-INTERVAL;VALUE=DURATION:P1D` and `X-PUBLISHED-TTL:P1D`, replacing the earlier 15-minute hints. These are advisory, not a way to set Apple Calendar's Auto-refresh menu from a URL. An existing Apple subscription showing one week must be changed in Calendar: control-click the calendar → Get Info → Auto-refresh → Every day. Apple controls actual refresh behavior ([Apple refresh settings](https://support.apple.com/guide/calendar/refresh-calendars-icl1024/mac), [RFC 7986](https://www.rfc-editor.org/rfc/rfc7986.html#section-5.7)).

Each lesson includes one `VALARM` with `ACTION:DISPLAY` and `TRIGGER;RELATED=START:-PT1H`. The trigger is relative to the lesson start, so moving a lesson also moves its reminder once the calendar refreshes. The calendar app schedules the alert locally; this does not create another Edge Function call, scheduled job, email, or web-push delivery per lesson. The reminder migration advances existing event revisions and modification times once, keeping event UIDs and subscription URLs unchanged so clients can apply the new alarms.

Recipients must allow calendar notifications. On Mac, keep the subscription's Remove Alerts and Ignore alerts options off; on iPhone, enable Event Alerts for that calendar. These controls and device notification permissions cannot be forced by the feed ([Apple subscription options](https://support.apple.com/en-sa/guide/calendar/icl32362/mac), [iPhone calendar alerts](https://support.apple.com/en-lamr/guide/iphone/iph3d1110d4/ios)). Daily polling can leave same-day schedule changes stale; the reminder follows the latest event the calendar has fetched.

### Supabase resource impact

Each calendar fetch invokes one Edge Function, reads the student's current schedule through one RPC, formats the feed, and calculates its ETag. Returning 304 saves the response payload, but still requires the invocation, database read, and formatting. This preserves immediate revocation checks. There is no per-student background worker.

After the reminder update, the two calendar tables occupy 163,840 bytes (160 KiB), including indexes, for 398 tracked lessons and one subscriber at the time of measurement. One live `EXPLAIN ANALYZE` measured 84.646 ms execution time with cached database blocks; that is a single observation, not a CPU-utilization benchmark, latency guarantee, or monthly usage measurement.

For 100 independently fetched subscriptions over 30 days:

| Polling interval | Calendar invocations/month | Share of 500,000 free invocations |
| ---------------- | -------------------------: | --------------------------------: |
| Daily            |                      3,000 |                              0.6% |
| Hourly           |                     72,000 |                             14.4% |
| Every 15 minutes |                    288,000 |                             57.6% |

The free plan includes 500,000 Edge Function invocations, 5 GB egress, and a 500 MB database. Quotas are shared with the rest of the organization's usage. Independent devices/providers, manual refreshes, retries, and subscription-management calls may increase requests. Invocation counts are not a percentage of available shared database CPU; actual capacity also depends on the rest of the app ([Supabase invocation usage](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations), [plan quotas](https://supabase.com/docs/guides/platform/billing-on-supabase)).

## Deployment

1. Apply the checked-in `student_calendar_feeds` migration through the usual database migration workflow.
2. Generate a dedicated random secret with at least 32 bytes of entropy, for example `openssl rand -hex 32`. Store it as the **server-side Edge Function secret** `CALENDAR_FEED_SIGNING_KEY`. Never put it in a `VITE_` variable, the frontend environment, or Git.
3. Deploy `calendar-feed`. Its `verify_jwt = false` setting is intentional: management POSTs verify the signed-in user through Auth; calendar GETs verify their own feed signature and check current database access. Existing Supabase backend credentials are used only inside the function.
4. Deploy the frontend normally. Subscription links are served on the app's own domain via `/calendar/<token>.ics` (proxying to the `calendar-feed` Edge Function), while existing `/functions/v1/calendar-feed/...` links continue to work.

The function fails closed with HTTP 503 when its signing secret is missing or too short. Keep the signing secret stable across deployments. Changing it invalidates every existing subscription URL; students will need to copy their current link and subscribe again. It does not require changing their Aura password or signing in to Apple through Aura.

## Data and access

The private feed table contains a random feed ID and its owning student, with one active feed per student. The URL combines that ID with an HMAC-SHA256 signature using a dedicated domain prefix. The raw bearer URL and signing secret are not stored in the database. Authenticated status requests reconstruct the same URL so reopening the dialog does not invalidate subscriptions.

Only active student and teacher accounts can manage feeds. The handler derives the owner from verified Auth, ignoring any caller-supplied identity. Audit accounts can read status but cannot enable or revoke feeds; the database repeats this restriction. Both database RPCs are restricted to the service role. Anonymous and normally authenticated callers cannot bypass signatures by invoking the RPC directly.

Every calendar request checks the live feed record, profile role/status, and Auth ban status before returning data or honoring an ETag. Disabling a feed deletes its identifier, immediately preventing future authorized fetches. Re-enabling creates a new identifier and URL. A student who signs out of Aura can still receive calendar updates. Copies already stored by calendar providers cannot be remotely erased by revocation.

Feed URLs are bearer credentials. Do not send them to analytics or log complete requests in application code. Configure infrastructure logging/redaction and retention appropriately; the token is in the URL path. Anyone holding a valid link, including a calendar provider fetching on the student's behalf, can read that student's exported schedule.

## Schedule behavior

The feed reads course-generated lessons from the same authoritative session records and portal projection used by the attendance views. For students, its participation predicate matches `participates()` / `portalLessons()`: enrollment start/end dates and pauses, plus retained attendance history. For teachers, it exports non-cancelled lessons in non-draft cohorts where the teacher is assigned (`session.teachers`), matching `filterCourseState()`. The database integration test compares results with the actual frontend predicates and engine-generated state. Legacy-only cohorts are not added because the current portal replaces them with course-engine sessions.

Exported information is limited to lesson title, class name, start/end time, persistent event identity, and event revision. Attendance marks, staff notes, finances, student identifiers, and meeting credentials are excluded.

- One standalone `VEVENT` per generated, non-cancelled lesson, with a stable mapped lesson UUID as UID.
- Lesson edits/moves update the same UID. Database triggers persist increasing revisions and modification times for lesson changes and class-name edits.
- Cancelled/deleted lessons disappear from the complete feed snapshot. Replacements have separate identities.
- All generated eligible lessons are included, with no export-specific rolling window. Future coverage follows the course engine's existing generation/renewal horizon.
- UTC instants, escaped text, CRLF, and UTF-8 line folding follow iCalendar conventions. Each event includes a one-hour display reminder; there are no meeting invitations.
- Responses use private caching with mandatory revalidation and content-based ETags. Access is checked before `304`; upstream errors return an error, never a successful empty calendar.
- The daily refresh properties are advisory. They do not force Apple, Google, or Outlook to refresh on that schedule.

This implementation provides live subscription actions only. An open calendar feed must remain retrievable by calendar apps, so it cannot prevent a recipient or their calendar provider from independently saving/exporting information already received.

## Verification

```sh
npm run test:calendar
npm run test:calendar:browser
deno check supabase/functions/calendar-feed/index.ts
```

The browser test intercepts all backend traffic and covers desktop and narrow phone layouts, persistent URLs, the Apple subscription scheme, copying the live URL, disabling, cancellation, and recovery. Like existing browser scripts, it accepts `AURA_PLAYWRIGHT_PATH`, `AURA_CHROME_PATH`, and `AURA_TEST_URL`.

Before claiming device-level compatibility, subscribe from a real iPhone/Mac and verify create, move, cancellation/deletion, restoration, and provider refresh latency. Repeat lifecycle tests in Google and Outlook. Automated tests validate feed responses and the app flow; they cannot establish each provider's polling or deletion reconciliation behavior. See [research and official sources](personal-calendar-feeds-research.md).
