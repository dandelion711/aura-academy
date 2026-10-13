# Homework statement timeout — fixed 13 October 2026

The reported `Homework: canceling statement due to statement timeout (57014)` originated in the authenticated homework read, not missing homework records or a client timeout. The initial investigation is in [the startup investigation](portal-startup-load-investigation-2026-10-12.md).

## Cause

`private.course_lesson_visible()` checks authoritative session assignments for every candidate homework/lesson row. The teacher branch looks up `private.course_platform_uuid(r.id) = p_lesson`. The existing `(kind, id)` primary key cannot index this transformed identifier, so it repeatedly scans session records and hashes their IDs. The homework security-invoker view evaluates lesson permissions both in a policy subquery and in its lesson join, multiplying this work.

The visible staff result grew beyond the 500-row pagination boundary. The two sequential pages repeat permission evaluation and sorting, including the final page that returns only three rows. Under load, the query hit the database statement timeout and prevented staff startup and refresh workflows from completing.

## Released change

Added a partial expression index:

```sql
create index course_platform_session_lesson_idx
  on private.course_platform_records (private.course_platform_uuid(id))
  where kind = 'sessions';
```

Local migration: `supabase/migrations/20261013153923_optimize_homework_session_visibility.sql`.
Applied to the live Aura University Supabase project at approximately **23:42 China time, 13 October**, with hosted migration version `20261013154201` / name `optimize_homework_session_visibility`.

This is a database fix used by the existing website. No frontend release is required. No RLS function, policy, grant, timeout setting, homework record, or pagination behavior was changed. Complete homework histories continue to load.

## Verification

Live query checks used an active profile's JWT claims and `SET LOCAL ROLE authenticated` inside read-only transactions, ending with rollback. They exercised the same fields, ordering, limit, and offset as the application's homework read.

| Query | Before | After | Returned rows |
| --- | ---: | ---: | ---: |
| Teacher first page | 3,218 ms | 618 ms | 500 |
| Teacher second page | 3,216 ms (12 October investigation) | 610 ms | 3 |
| Admin first page | 306 ms (12 October investigation) | 299 ms | 500 |

The same-day first-page teacher comparison shows an **81% reduction** in database execution time. The two teacher pages now take **1.23 seconds combined**, excluding browser/network overhead. First-page shared-buffer hits dropped from 94,771 to 29,806. The session lookup now uses `Index Scan` on `course_platform_session_lesson_idx`; a direct lookup completed in 0.355 ms.

Both teacher pages and all role parity checks completed with a stricter **2-second statement timeout**. Four additional teacher page checks were dispatched in parallel under the existing eight-second limit; each completed in 601–724 ms. These are controlled SQL checks, not end-to-end browser timing or a high-concurrency capacity test.

Before/after ordered-row checksums matched for the live administrator, teacher, and sampled student: respectively 503, 503, and 36 visible rows. This confirms unchanged results for those accounts.

Added `supabase/tests/homework_visibility_performance_test.sql` with a fixture exceeding 500 visible homework rows. Its 16 assertions cover both pages, assigned versus unassigned teacher sessions, cancelled lessons, student privacy, unenrolled students, reassignment, inactive teachers, and private/anonymous access. This fixture verifies correctness across the page boundary; live query plans verify performance.

Validation completed:

- Full isolated SQL suite: **843 assertions across 27 files**, including the new test and existing access/history/workflow tests.
- Both pagination unit tests pass, including completeness beyond the page limit and refusal to return partial history after a later-page failure.
- Security advisors: four findings before and after, with no new findings.
- `git diff --check` passes.

The existing advisor findings are outside this index change: RLS-enabled tables without policies, existing executable security-definer functions, and Auth leaked-password protection. See [Supabase database advisories](https://supabase.com/docs/guides/database/database-advisors).

The fix addresses the demonstrated timeout cause without increasing the timeout or bypassing permissions. Further changes to defer homework history from startup would be a separate frontend improvement; they are not necessary to activate this database fix.
