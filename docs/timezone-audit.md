# Website timezone audit — 6 October 2026

The live database stores actual moments with timezone-aware timestamps. Most student views already convert them to the browser/device timezone. This audit found and fixed exceptions. The frontend release and notification migration are now deployed to production.

## Live database verification

Read-only queries against the configured Supabase project confirmed:

- Database timezone: `UTC`.
- 65 timestamp columns across application base tables use `timestamp with time zone` (`timestamptz`).
- Zero `timestamp without time zone` columns in `public` or `private`, including views.
- All 208 persisted course session `startsAt` values include `Z` or an explicit offset.
- All 274 persisted audit `at` values include `Z` or an explicit offset.
- Before rollout, the homework notification trigger embedded a Dubai calendar date in its message text. The deployed migration now carries the lesson timestamp and subject separately.

## Storage and display rules

| Data                                                                                                                                                        | Storage                                                             | Display / interpretation                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actual lessons, deadlines, submissions, attendance, announcements, report publication, certificate issuance/revocation, notification activity and push jobs | `timestamptz`; course JSON instants use ISO strings with `Z`/offset | The browser converts the instant to its local timezone. Course editing/review may use an explicitly selected and labeled zone.                                                                                                           |
| Recurring schedule definitions                                                                                                                              | Weekday, wall-clock time and IANA timezone                          | Each occurrence resolves with the timezone's offset for that lesson date, including daylight saving. A recurrence is not a single timestamp.                                                                                             |
| Birthdays, enrollment boundaries, course dates, report months, billing/closing dates and certificate document dates                                         | Calendar dates / date strings                                       | Preserve the calendar date. Do not turn these into UTC instants that move to another day for some students.                                                                                                                              |
| Course financial receipt accounting dates                                                                                                                   | Calendar dates; command audit stores the actual operation timestamp | Preserve the entered accounting date. The legacy payment table's `paid_at` is a timestamp and displays locally. Date-only legacy payment entry still explicitly uses Dubai midnight; it does not claim to capture an exact payment time. |

Student schedules, attendance/homework calendars, coverage calendars, reports, announcement times and certificate activity were inspected. Existing course lesson creation/editing resolves wall-clock inputs into UTC instants and rejects nonexistent or ambiguous daylight-saving times unless an explicit valid offset is provided. Course calendar dates and accounting policy zones are deliberately separate from the student's display zone.

## Changes

- Preview lessons, homework and teacher earnings now resolve course recurrence times into UTC timestamps. Previously, preview homework/earnings emitted timezone-less strings, and upcoming preview lessons interpreted the course clock time in each viewer's zone.
- Payment history now formats `paid_at` in the viewer's timezone instead of forcing Dubai.
- Shared date formatting preserves date-only values in all zones and converts actual timestamps locally. This is used by student overview, billing, payment workspace and course finance views.
- Preview billing preserves ISO calendar coverage dates rather than parsing them as UTC and extracting a possibly different local date.
- The student overview's next lesson clock includes a timezone label.
- Homework notification presentation formats the saved lesson instant in the viewer's locale and timezone.
- `supabase/migrations/20261006095554_timezone_safe_homework_notifications.sql` adds the lesson instant and subject to generated notification payloads and repairs existing homework notifications while preserving IDs, timestamps, read/resolved state and navigation targets. It retains the trigger's existing authorization checks and restricted access. Backfill does not update `resolved_at`, so it does not enqueue new push messages. Current device push notifications use generic privacy-preserving text and do not display a fixed lesson date.

## Validation

- `npm test`: 303 passing tests.
- `npm run test:db`: 533 passing SQL assertions, including schema timestamp types and generated homework payloads.
- `npm run test:db -- --timezone-upgrade`: 5 passing assertions against existing pre-migration notifications.
- 20 timezone regression tests pass in each process timezone: `UTC`, `America/Los_Angeles`, `Asia/Kolkata`, `Pacific/Kiritimati`. Cases include midnight/date boundaries, date-only preservation, daylight-saving gaps/repeated hours, winter/summer offsets and recurrence across a DST transition.
- `npx tsc --noEmit`: passed.
- ESLint for the changed JavaScript/TypeScript files: passed.
- `npm run build`: passed.
- `git diff --check`: passed.

Database migrations and upgrade behavior were tested in isolated PGlite. Initial live database inspection was read-only; the tested notification migration was subsequently applied with user authorization. A browser UI run was not performed; Playwright is not installed in this workspace. Authenticated browser and physical-device checks remain separate from the source/database and release verification below.

## Release status

Production rollout completed on 6 October 2026:

- Application commit: `579f94d` (`Fix timezone display and simplify PWA updates`), including all pending PWA changes.
- Cloudflare Worker: [Aura Academy](https://aura-academy.yaroslav-dolzhenkov.workers.dev).
- Active version: `eb3943a9-6e37-480c-a32b-3d1be760ea1d`, receiving 100% of production traffic.
- Hosted migration: `20261006095554_timezone_safe_homework_notifications`; the local filename matches the migration version assigned by Supabase.
- Post-migration SQL confirms the notification trigger includes `lesson_starts_at`, has no fixed Dubai date, and remains non-executable by `anon` and `authenticated`. Database timezone is UTC and there are still zero naive timestamp columns.
- Live `/`, `/login`, `/courses?lang=en`, `/portal` and `/verify/example` returned HTTP 200; an unknown route returned 404.
- All 75 public release assets matched the build byte for byte, including the service worker and frontend bundles. Wrangler confirms the version is active.
- Security advisors match the pre-deployment baseline, with no new findings: private tables intentionally have no client policies, existing public/authenticated privileged RPCs remain flagged, and leaked-password protection remains disabled. Advisor references: [RLS policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [anonymous RPC execution](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated RPC execution](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

No existing lesson timestamp needed conversion. This release updates the active Cloudflare site; the separate Yandex frontend was not part of this rollout.

References: [PostgreSQL date/time types](https://www.postgresql.org/docs/current/datatype-datetime.html), [Supabase database timezone configuration](https://supabase.com/docs/guides/database/postgres/configuration).

## Follow-up: one cohort timezone

Every timetable, recurring rule and lesson now uses its cohort's single IANA timezone. Guided setup and lesson editing have no independent timezone selector. Viewing remains local to the viewer/device; choosing another display zone does not change editing inputs, calendar agreements or the stored meeting instant. Changing the cohort timezone converts all rule/lesson metadata, including history, into that zone. Existing booked timestamps are preserved by default, with explicit exceptions for seasonal offset differences and bookings that cross the regular calendar boundary. Keeping future wall-clock times requires choosing that option in the reviewed cohort timezone change.

The former Dubai rules in `汉语教程A班` were converted to Shanghai: Tuesday **20:00**, Friday **18:30**. All four legacy rule versions and 39 lesson timezone overrides were repaired. The live mismatch count is now zero. Hashes of every booked timestamp and financial record are identical before and after the migration; no lesson was rescheduled. The SQL commit guard rejects stale or forged timetable/lesson timezone overrides and hidden recurrence display zones.

A repeat-every-two-or-more-weeks rule containing weekdays that cross into different repeat weeks must first be split into separate weekday timetables before changing its timezone. The engine rejects that ambiguous conversion rather than changing its cadence silently.

Validation for this change:

- 309 unit tests; 540 SQL assertions; 13 legacy-data migration assertions; 43 course persistence assertions.
- 5,000 randomized commands verify financial conservation, settled history and safe retries.
- Browser checks pass for guided setup, historical changes, mobile layouts, student and teacher portals, and lesson editing after changing the viewing timezone. Playwright came from the bundled Codex runtime; all backend requests in those browser tests were intercepted.
- Read-only simulation against the live snapshot preserved all 208 booked lesson instants and statuses, all 448 financial records, and generated zero extra lessons on renewal.
- TypeScript, production build and whitespace checks pass. Changed-file ESLint passes with the existing `no-explicit-any` and `prefer-const` findings excluded; those baseline findings were not introduced by this change.
- Hosted migration: `20261006102959_single_cohort_timezone`; authenticated course service version 11 and maintenance service version 9 deployed with their existing authentication settings.

The single-timezone application commit `f794bf7` was pushed to `main`. Manual frontend deployment `f5082dc4-322b-4239-bafc-06cb08190b4a` completed; a subsequent untagged deployment `7b19f497-9398-4fd3-9110-56ea9a0fc559` became active immediately afterward. Its published bundles contain the single-cohort timezone controls and server guard, and all 47 referenced JavaScript assets returned 200. Local byte matching did not apply to this separately built version. Five public pages returned 200 and an unknown route returned 404. Both Edge Functions reject unauthenticated requests with 401. Security advisor categories remain the same; performance advisors report existing [unindexed foreign keys](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys) and [unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index).

The timezone-change checkbox now defaults to **Preserve booked meeting times**, and its old reference to a retained recurrence timezone has been removed. Browser coverage verifies this default as well as canonical lesson inputs after changing the display timezone.
