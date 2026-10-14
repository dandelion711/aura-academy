# Staff workspace loading investigation — 14 October 2026

Follow-up: background homework loading and database permission caching are now implemented. See [the follow-up and final timings](homework-background-loading-2026-10-14.md). The measurements and remaining opportunities below describe the earlier investigation.

Investigated the remaining teacher/admin loading delay after the homework visibility index fix. The frontend changes below are local; no website, Edge Function, or database changes were deployed during this investigation.

## Redundant work removed

`StaffPortal` included the active section, selected cohort and cohort tab in the dependency list for its full workspace-loading effect. Each navigation reloaded the accessible homework history, student/teacher directories, classwork and announcements, plus the course-platform snapshot. The refreshed results were discarded if another navigation happened while the request was pending, but the backend still performed that work.

The effect now refreshes for account/role changes, notification-provider data invalidations, and explicit save/retry invalidations. Existing focus, visibility, reconnect, notification and periodic refresh behavior remains. Navigation uses the already loaded workspace. Homework writes continue to update the current register locally.

Admin startup also requested legacy data unused by the managed portal:

- The nested `classes` response and entire `lesson_attendance_register` were immediately replaced by `portalClasses(snapshot)` and `portalAttendance(snapshot)`.
- Teacher payment profiles, cohort teacher rates and paginated lesson earnings were used only by the legacy payments fallback. The managed portal renders `CourseEarnings` from the authoritative snapshot, and its overview also uses that snapshot.
- Student billing-account/cohort-billing joins were unused by the managed student directory, which already links users to the course account.

`loadStaffData` now accepts an explicit `courseManaged` option so admins skip these five request paths and the billing joins. The default legacy loader retains its behavior. Student/teacher profiles, homework, classwork and announcements still load normally, with the same RLS and history pagination.

This reduces backend requests and contention. It does not justify adding together the latency of the removed requests: the loader dispatched them concurrently.

## Remaining startup cost

Read-only queries against the hosted database used active profile claims and `SET LOCAL ROLE authenticated`, matching the application's selected fields, order and 500-row pagination. Transactions ended with rollback. These are SQL execution timings, not browser startup timings.

| Role    | Page   | Rows | Execution time |
| ------- | ------ | ---: | -------------: |
| Teacher | First  |  500 |         605 ms |
| Teacher | Second |    3 |         606 ms |
| Admin   | First  |  500 |         281 ms |
| Admin   | Second |    3 |         284 ms |

Both teacher pages still total approximately 1.21 seconds in PostgreSQL before network/transport overhead. The two admin pages total approximately 0.56 seconds. The second page repeats essentially the same permission evaluation and sorting despite returning only three rows. All three additional page checks completed under a two-second statement timeout.

Hosted GET logs for the requested 14 October China-time window (00:00–16:00; only events available at query time) contained 74 unfiltered homework requests: median origin time 1,182 ms, 95th percentile 2,102 ms, and zero HTTP 5xx responses. These are mixed staff roles and development/test traffic; they are not a like-for-like role benchmark or complete-visit measurement. The broader rolling 24-hour window overlaps the period before the previous index fix, so its slow requests/timeouts must not be attributed to the post-fix state.

The remaining opportunities are:

1. **Remove complete homework history from the overview's startup dependency.** The overview does not consume homework, but `loadStaffData` still waits for it. A separate loader needs explicit loading/error/retry behavior and must reconcile refreshed homework with the current course snapshot, including cancellations and enrollment changes. It must preserve full history and avoid displaying a partial history after a later-page failure.
2. **Reduce repeated database authorization work.** The teacher plan evaluates the homework lesson-policy subquery 535 times and the outer lesson lookup another 535 times. Row-independent role checks are still evaluated in row filters. Supabase documents statement-scoped caching for row-independent permission functions, but row-dependent permission checks cannot simply be cached. Any change needs role-isolation and permission-parity testing before deployment. See [Supabase RLS performance recommendations](https://supabase.com/docs/guides/database/postgres/row-level-security#rls-performance-recommendations).
3. **Shorten the course-platform load waterfall.** After authentication, profile validation and the state snapshot, the Edge Function loads people, then identities, then meeting URLs in sequential 200-session batches. People and identities are independent; meeting URL batches can also use bounded concurrency after identities resolve. No end-to-end speedup was measured for this candidate, and the function was left unchanged.
4. **Separate student chart dependencies from the staff bundle.** The production client build emitted a shared `HomeworkTracker` chunk of 577 kB (164 kB gzip), imported by the staff bundle. That shared module also exports `StudentHomeworkHistory` and imports the Recharts-based `StatusMixChart`, although the staff tracker does not render that chart. Splitting the student history into a separate module would let staff avoid those chart dependencies. The chunk also contains other shared code; its entire size cannot be attributed to Recharts. The main client chunk is also large at 1,101 kB (314 kB gzip), so cold-download/parse costs warrant a separate bundle audit.

## Verification

The intercepted browser test is available through:

```sh
AURA_TEST_URL=http://127.0.0.1:8083 \
AURA_PLAYWRIGHT_PATH=/path/to/playwright \
node --experimental-strip-types scripts/test-learning-portals.mjs --staff-loading
```

It exercises teachers and admins with 503 homework rows. It checks that section/cohort/tab navigation makes no additional full-workspace requests, all five discarded legacy request paths and billing joins are absent, the final homework page is visible and editable, focus refresh still reads both pages, a second-page failure preserves the loaded register, and explicit retry reads the complete history again. Development-mode assertions account for React StrictMode's mount-effect replay.

Both role checks pass. The existing lesson-cancellation browser scenario also passes, covering the teacher overview, teaching pages, payments, reviewed attendance/cancellation changes and mobile layout. Sixteen focused unit tests for history pagination, refresh coalescing, authenticated reads and snapshot adaptation pass. ESLint passes on all three changed code/test files.

The final full unit run passes all 454 tests. The production build succeeds. An initial run found a failure and TypeScript errors in concurrent currency/setup edits outside this change; those edits were subsequently corrected in the shared working directory by other ongoing work and were not modified as part of this investigation.
