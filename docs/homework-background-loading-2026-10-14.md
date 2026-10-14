# Homework loading and permission caching — 14 October 2026

The remaining delay was primarily avoidable query work. The app read 503 homework rows in two sequential 500-row requests, repeating authorization, joins and sorting for the second request. Inside each request, lesson, cohort and subject permission helpers repeatedly inspected the same identities and memberships.

This was not evidence that upgrading the plan was necessary. [Supabase's compute documentation](https://supabase.com/docs/guides/platform/compute-and-disk) lists shared CPU for both free Nano and paid Micro instances. Smaller instances can affect throughput and latency, but the changes below improve the existing database without a compute upgrade. These SQL measurements do not establish how much latency capacity or network routing adds under production concurrency.

## Database change, applied to the hosted project

Three local migrations record the deployed changes:

- `20261014052836_staff_homework_history_rpc.sql` adds `public.staff_homework_history()`. It returns one JSON array containing the complete ordered register, avoiding API row limits and repeated page work. It uses `SECURITY INVOKER`, checks the current profile is active staff, and selects only the existing fields from the security-invoker homework view. Anonymous execution is revoked. Students continue to use their own filtered history path.
- `20261014054019_cache_homework_lesson_visibility.sql` computes authoritative lesson scope once per statement and converts the teacher homework permission subquery from a per-record lookup into a reusable set of eligible lessons. The write `WITH CHECK` continues to use the existing row helper.
- `20261014054634_cache_cohort_read_permissions.sql` evaluates the existing cohort-membership/history and subject-assignment helpers once per cohort/subject. The read policies reuse those permitted IDs for the joined rows. All helper functions are private, identity-bound, have empty search paths, and deny anonymous execution. Membership/history rules themselves are unchanged.

The caches last for one SQL statement, rather than being stored in JWT claims, browser state or a persistent table. Every new statement recalculates them, so reassignment and enrollment changes take effect immediately. Supabase documents this [statement-scoped RLS optimization](https://supabase.com/docs/guides/database/postgres/row-level-security#rls-performance-recommendations).

| Complete staff history | Before: two pages | After: one RPC, median of three final checks |
| ---------------------- | ----------------: | -------------------------------------------: |
| Teacher, 503 rows      |          1,211 ms |                                       100 ms |
| Admin, 503 rows        |            565 ms |                                        66 ms |

Final teacher samples: 111.8, 98.6 and 100.2 ms. Final admin samples: 66.8, 65.5 and 66.2 ms. Earlier post-change checks were 99.2 and 68.5 ms respectively. All checks used the same active-role samples, authenticated database role and read-only transactions ending with rollback. The old two-page measurements are from the preceding investigation on the same database and data; this is a controlled SQL comparison, not an end-to-end browser or load-test benchmark. The complete-history reduction is approximately 92% for teachers and 88% for admins, excluding network overhead.

Before and after both permission migrations, ordered result counts and hashes matched for **all 19 hosted profiles**, including teachers, admins and students. Role isolation, bounded enrollment history and cancellation filters remain in force. Security advisor categories/counts were unchanged, with no new findings. The cached read policies also benefit the old homework and attendance views immediately; the one-request path is used by the new frontend.

## Frontend change, implemented locally

The core workspace and homework now start loading independently. The overview, cohort list, attendance and other loaded sections can appear without waiting for homework.

Needs attention shows “Checking homework…” until the history is available and never displays “Everything is done” while that check is pending or failed. Past incomplete/below-expectations homework in active cohorts appears as a homework follow-up group. Evaluation loading remains independent.

The homework page and embedded cohort homework show an explicit initial loading state, or a failure with a homework-specific retry. Refreshes retain the loaded register, identify that it is updating and offer retry on failure. A homework retry does not reload the entire workspace.

An earlier in-flight read cannot overwrite a mark saved after that read began. Independently loaded history is reconciled with the latest attendance/cohort snapshot, so late homework cannot restore a cancelled lesson or an ineligible enrollment. Navigation still uses the loaded workspace instead of downloading it again.

The pending states are localized in English/Russian and use live status text/`aria-busy`. Static placeholders reserve space without introducing continuous animation. Desktop/mobile pending screenshots were inspected.

The database changes are live. The frontend changes require the next frontend release.

## Validation

- The isolated database suite passes **866 assertions across 28 files**. The new homework RPC suite includes 1,275 teacher rows and 1,300 admin rows, exact field/order parity, anonymous/student/paused-account rejection, unassigned teachers, immediate reassignment and cached-helper equivalence to the original rules. Existing historical enrollment, attendance, write-permission and cohort suites pass.
- Teacher/admin intercepted browser checks hold the homework response while the overview renders. They cover pending widget/page states, full 503-row history, navigation without reloads, initial/refresh failure, independent retry, late responses after saved marks, cancelled lessons, mobile width and Russian pending copy.
- The earlier full unit run passes 457 tests; subsequent checks cover localization, TypeScript, lint and the production build.

Browser scenario:

```sh
AURA_TEST_URL=http://127.0.0.1:8083 \
AURA_PLAYWRIGHT_PATH=/path/to/playwright \
node --experimental-strip-types scripts/test-learning-portals.mjs --staff-loading
```
