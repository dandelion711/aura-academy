# Website timezone audit — 6 October 2026

The live database stores actual moments with timezone-aware timestamps. Most student views already convert them to the browser/device timezone. This audit found and fixed exceptions in the workspace; the frontend release and notification migration have not been deployed.

## Live database verification

Read-only queries against the configured Supabase project confirmed:

- Database timezone: `UTC`.
- 65 timestamp columns across application base tables use `timestamp with time zone` (`timestamptz`).
- Zero `timestamp without time zone` columns in `public` or `private`, including views.
- All 208 persisted course session `startsAt` values include `Z` or an explicit offset.
- All 274 persisted audit `at` values include `Z` or an explicit offset.
- The current homework notification trigger embeds a Dubai calendar date in its message text. The migration below corrects that remaining live behavior.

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

Database migrations and upgrade behavior were tested in isolated PGlite. Live database inspection was read-only. A browser UI run was not performed; Playwright is not installed in this workspace. Live UI verification after release remains separate from the completed source/database audit.

## Release status

Deploy the frontend and apply the notification migration together. Until then, live homework notification text still contains the fixed Dubai date, and the live frontend retains the identified preview/payment display behavior. No existing lesson timestamp needs conversion.

References: [PostgreSQL date/time types](https://www.postgresql.org/docs/current/datatype-datetime.html), [Supabase database timezone configuration](https://supabase.com/docs/guides/database/postgres/configuration).
