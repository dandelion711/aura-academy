# Learning center startup slowdown — 12 October 2026

Investigated the live website and shared Supabase backend for slow teacher/admin sign-in and page refresh. Times below use Asia/Shanghai (UTC+8) unless specified. Application code, database schema, records, and deployments were not changed.

## Finding

The blocking homework read is the clearest bottleneck. Staff startup waits for `loadStaffData()` and `loadCourses()` together (`src/components/portal/StaffPortal.tsx:1691`). `loadStaffData()` fetches the entire accessible `lesson_homework_register`, sorted by lesson date, through sequential 500-row pages (`src/lib/portal-api.ts:740`, `src/lib/pagination.ts:5`). It does this before showing the overview, even when the user has not opened homework.

Live successful staff reads returned 484 rows yesterday. Today the result reached 503 rows, requiring a full first page followed by a second request for three rows. Each request repeats the expensive permission checks, joins, and sort. The first logged successful 500-row page was at **18:56:23 on 12 October**; its second page followed at 18:56:28. This threshold amplifies today's slowdown; it does not explain earlier slow requests by itself.

## Historical evidence

Read-only Supabase log queries covered separate calendar days, 10–12 October. The 12 October window contains data available at investigation time (approximately 23:10), not a completed day. Staff reads were separated from student reads using the actual `student_id=eq.` filter, and authenticated request subjects were mapped to profile roles without recording identifiers here.

| Homework request | 11 October | 12 October |
| --- | ---: | ---: |
| Admin median, per request | 1,243 ms | 1,602 ms |
| Admin 95th percentile, per request | 1,756 ms | 2,608 ms |
| Admin observed requests | 99 | 74 |
| Teacher median, per request | No comparable sample | 3,996 ms |
| Teacher 95th percentile, per request | No comparable sample | 7,311 ms |
| Teacher observed requests | No comparable sample | 408 |
| Teacher HTTP 500 responses | No comparable sample | 9 |

Teacher/admin combined successful homework reads had a median of 1,235 ms yesterday and 3,810 ms today. **That combined comparison is affected by the different mix of roles and must not be presented as a like-for-like teacher regression.** Student-filtered homework reads remained fast today (248 ms median).

Today's PostgreSQL logs included 12 statement-timeout messages. Nine teacher homework requests returned HTTP 500 near eight seconds. These are consistent with query timeouts; the aggregated logs do not establish an individual trace correlation for each timeout.

The course-platform Edge Function was materially less affected: current version 19 had 295 successful requests, a median of 1,524 ms and a 95th percentile of 3,005 ms. Yesterday's version 12 had a median of 1,393 ms and a 95th percentile of 2,031 ms. These include multiple actions, not solely startup loads.

## Read-only reproduction

Executed the same homework fields, ordering, limit and offset against the live view in read-only transactions, using an active teacher's claims and the `authenticated` database role. This exercises RLS rather than measuring privileged reads. Transactions ended with rollback.

| Query | Returned rows | PostgreSQL execution time |
| --- | ---: | ---: |
| Teacher first page, LIMIT 500 | 500 | 3,291 ms |
| Teacher second page, LIMIT 500 OFFSET 500 | 3 | 3,216 ms |
| Admin first page, LIMIT 500 | 500 | 306 ms |

The two teacher pages account for **6.51 seconds of database execution**, before browser/network overhead. This is a query reproduction, not an end-to-end browser startup measurement.

The teacher first-page plan reported about 92,291 shared-buffer hits, with no physical reads. It evaluated 535 underlying homework rows to produce 503 visible, non-cancelled results. The permission subquery against `lessons` executed 535 times, and the outer lesson join executed another 535 times. Approximately 2.20 seconds were spent reaching the homework rows, growing to 3.28 seconds after the lesson join.

`private.course_lesson_visible()` is applied to homework, the lesson permission subquery, and joined lessons. Its teacher branch searches private session records using `private.course_platform_uuid(r.id) = p_lesson`. The live database has no expression index for this lookup: the existing `(kind, id)` index does not directly index the transformed UUID. The function also checks teacher membership in session JSON. The definition matches the longstanding lifecycle migration, rather than a newly introduced policy from 11–12 October.

Current counts: 535 homework rows, 325 lessons/sessions, eight courses, and 1,596 private course-platform records. These are modest volumes; the repeated authorization work makes them expensive.

## Other checks and limits

- The custom-domain `/portal` document returned HTTP 200 in 1.09 seconds in one network sample. Its live staff JavaScript chunk returned HTTP 200 in 1.16 seconds. These samples do not establish historical browser performance or rule out slower network routes.
- Ordinary browser visits to the Workers hostname gained a client redirect to `aura-academy.uk` on 12 October. This adds navigation work for old bookmarks, but the database slowdown also applies when opening the custom domain directly.
- The staff startup's blocking data reads and pagination predate the reported regression. Recent changes do not replace the startup loader.
- No authenticated end-to-end browser timing history was available. Logs include development/test activity, and per-request statistics are not per-visit timings. There is no comparable teacher sample on 11 October.
- The increased admin per-request latency and newly required second page are supported by logs. Teacher slowness is independently reproduced today. The precise cause of any earlier teacher per-page change cannot be established from this evidence alone.

## Recommended fix

1. Optimize the existing teacher visibility lookup while preserving its permissions. A candidate is a partial expression index on `private.course_platform_uuid(id)` for records where `kind = 'sessions'`. Verify its actual plan and timings, plus teacher/student isolation, before deployment. Also examine repeated lesson-policy evaluation and cache row-independent role checks per statement.
2. Remove the complete homework history from the initial overview dependency. Load homework when required, or load a bounded summary initially and paginate history in its view. Preserve complete-history behavior and refresh correctness.
3. Verify both roles at the 499/500/501-row boundary with authenticated browser timings. Check that the overview becomes usable promptly and homework remains complete.

The Supabase and Supabase Postgres best-practices skills informed the investigation. The recommendations are not implemented or benchmarked fixes.

Follow-up: the missing session lookup index was deployed and verified on 13 October. See [the homework timeout fix](homework-timeout-fix-2026-10-13.md) for release details, before/after timings, and access checks.
