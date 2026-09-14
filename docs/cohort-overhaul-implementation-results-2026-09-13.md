# Cohort and billing overhaul — implementation results

13 September 2026. This report supersedes the earlier design-only assessment for implementation status.

## Delivery status

The new course workspace is implemented for administrators, teachers and students. Supabase migrations and both backend functions are deployed. The frontend production build passes, but the existing website has **not been published with this frontend change**. Publishing is a separate remaining rollout step.

The user-authorized legacy testing-data reset removed the old cohort, its dependent teaching records, receipts and billing accounts. Three existing portal profiles/login accounts remain. Disposable hosted validation accounts and cohorts were removed. The bulk database benchmark rolled back completely. Final checks found zero cohorts, zero old receipts/accounts and zero new course records. New cohorts should be created through the new workspace after frontend publication.

## What changed

- Physical lessons, student tuition obligations, cash receipts and teacher earnings are separate records. Moving a lesson no longer silently rewrites settled money.
- Timetable and tuition rules have effective intervals. Temporary schedules, per-lesson exceptions, participation pauses, transfers and explicit currency/model conversions have defined commands.
- Administrators can stage several edits, save drafts, review their combined schedule/balance/payroll effects and apply them atomically. Stale previews and altered duplicate requests are rejected while the draft is retained.
- Ordinary editing includes dates, open-ended courses, targets, subjects, rooms, teachers, replacements, splits/merges, pricing, shared receipts, corrections, teacher advances and recovery.
- Existing homework/teaching tools receive relational projections in the same database transaction. Managed cohorts cannot be edited through the old calendar/billing write paths, and the old billing cron cannot create a second ledger.
- Students receive their own account data; teachers receive assigned lessons and their own earnings. An attendance command cannot override the teacher's permitted charging policy. Referenced accounts must be deactivated rather than deleted.
- In-app notices use a durable, deduplicated outbox. An authenticated scheduled service extends open-ended forecasts. Neither mechanism performs bank transactions.

## Verification

| Evidence | Result |
| --- | --- |
| Named A01–J10 acceptance scenarios against the deployed engine's source | 100 passed |
| Additional engine/security regressions | 29 passed |
| Existing portal unit tests | 14 passed |
| Existing SQL assertions | 339 passed |
| New SQL integration assertions | 21 passed |
| Hosted authenticated API checks | 25 passed |
| Hosted projection, notification and row-access assertions | 8 passed |
| Actual-engine randomized sequences | 5,000 attempts: 4,427 accepted; 573 expected validation rejections |
| TypeScript app and Edge Function checks | Passed |
| Production frontend build | Passed; bundle-size warning remains |
| Supabase maintenance endpoint | HTTP 200; last successful run recorded |

Random sequences checked money conservation by currency, immutable settled history, failed-command atomicity, reload and identical retry. Rejections are expected outcomes, not ignored exceptions. This is a finite seeded test set, not proof against every possible combination.

The SQL suite tests a failure partway through relational projection and confirms authoritative data rolls back. It separately tests homework for learners with different joining/leaving dates. Hosted checks exercised real concurrent requests: exactly one conflicting commit succeeded.

### Bulk performance

The actual engine previewed a combined weekday, time, duration and tuition change for 200 students and 40 lessons (8,000 obligations). A representative final local run took 141–148 ms for the combined preview. Snapshot size was approximately 2.52 MB.

A rollback-only benchmark then persisted the same engine-generated workload in the hosted database:

| Operation | Measured time |
| --- | ---: |
| Initial commit, including relational projection | 1,706 ms |
| Combined edit commit | 1,456 ms |
| Database snapshot query | 581 ms |

These are single-run database timings, excluding network transfer and rendering. They do not establish large-school throughput or multi-region latency. The global revision deliberately serializes writes; larger deployments should partition revisions and load data by cohort/account. Archiving currently retains history in the snapshot and is not a storage compaction mechanism.

## Coverage boundaries

All 100 IDs have executable acceptance checks. Monthly subscriptions are also tested independently of lessons. Some original scenarios describe external capabilities. Passing the narrower rule is **not** evidence that those broader integrations exist:

- **E09:** monthly subscriptions now bill calendar participation even without lessons. Any participating portion of a month has one full fee; a full-month participation pause removes it. Proration uses an explicit adjustment. Midmonth price changes affect the next period, and purchase-model conversions use calendar-month boundaries. No automatic bank/card collection is implied.
- **F06/F07:** pending receipts and chargebacks can be recorded/reconciled manually. No bank/card charging, webhook reconciliation or provider dispute submission is connected.
- **J08:** durable in-app notices are implemented and tested. External calendar/email adapters remain outside this implementation.
- Audit retains immutable commands and financial events, not complete before/after snapshots of every mutable entity.
- Browser interaction and visual regression testing were not performed. The new frontend has not been published.

Accordingly, “100 tests passed” should not be described as “all 100 broad scenarios are fully implemented end to end.” The external-service distinctions above remain relevant; manual payment reconciliation and in-app notifications are the configured scope.

## Is this conventional?

Effective-dated agreements, stable lesson identities, explicit adjustments, currency-separated balances, optimistic concurrency and transactional outboxes are established patterns. They are sensible for a teaching portal. The shared TypeScript command engine and globally versioned JSONB storage are this application's particular implementation, not a universal school-management standard. This trades simpler atomic edits for larger snapshots and a single write-serialization point. The earlier industry comparison and primary sources remain in `cohort-proposal-stress-test-2026-09-12.md`.

## Database advisories

The three new private tables intentionally deny direct client access: they have RLS and no client policies. Supabase reports this as informational. Existing warnings remain for seven legacy security-definer RPCs and disabled leaked-password protection; the new service RPCs are not publicly executable. See [Supabase's security-definer guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [password protection settings](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No unrelated account-security settings were changed.

## Reproduce

- `npm run test:all`: application tests, SQL tests, actual-engine integration tests and seeded stress sequences.
- `npm run test:course:benchmark`: local engine benchmark.
- `node --experimental-strip-types scripts/benchmark-course-database.mjs`: prepare rollback-only SQL in `/tmp/aura-course-benchmark.sql`; run only against an empty authorized test workspace.
- `scripts/test-course-platform-live.mjs`: hosted checks using separately provisioned disposable accounts. Credentials are supplied through `AURA_COURSE_TEST_ACCOUNTS` and never printed. This script creates a cohort; cleanup is required afterward.

The legacy reset script is a one-time operation with fixture guards, deliberately excluded from migrations and normal tests.

## A01–J10 traceability

“Passed” below refers to the named actual-engine acceptance check. Supplemental evidence and limitations are listed explicitly.

| ID | Original scenario | Executed check | Additional evidence / boundary |
| --- | --- | --- | --- |
| A01 | Delay course start before teaching begins | Passed: Delay start | Defined engine behavior tested; not a browser end-to-end test. |
| A02 | Move start earlier after some teaching happened | Passed: Earlier start does not invent past delivery | Defined engine behavior tested; not a browser end-to-end test. |
| A03 | Extend regular end date | Passed: Extend end | Defined engine behavior tested; not a browser end-to-end test. |
| A04 | Shorten end after prepayment | Passed: Shorten prepaid course releases credit | Defined engine behavior tested; not a browser end-to-end test. |
| A05 | Keep exactly 20 sessions or 30 teaching hours | Passed: Target sessions and teaching minutes | Defined engine behavior tested; not a browser end-to-end test. |
| A06 | Move weekday across a midweek effective boundary | Passed: Midweek boundary uses actual dates | Defined engine behavior tested; not a browser end-to-end test. |
| A07 | Change timezone or relocate the course | Passed: Timezone wall time or instant is explicit | Defined engine behavior tested; not a browser end-to-end test. |
| A08 | Lesson falls in a DST gap or repeated hour | Passed: DST gap and repeat require valid resolution | Defined engine behavior tested; not a browser end-to-end test. |
| A09 | Cross midnight, month/year end, or leap day | Passed: Leap dates and midnight | Defined engine behavior tested; not a browser end-to-end test. |
| A10 | Open-ended timetable reaches its generated horizon | Passed: Open horizon grows without duplicate identities | Hosted maintenance endpoint and cron verified; renewal is hourly with daily idempotency. |
| B01 | Add a weekly teaching day | Passed: Add weekly day | Defined engine behavior tested; not a browser end-to-end test. |
| B02 | Remove a weekly teaching day | Passed: Remove teaching day retains cancelled records | Defined engine behavior tested; not a browser end-to-end test. |
| B03 | Add/remove a holiday range | Passed: Holiday ends exactly | Defined engine behavior tested; not a browser end-to-end test. |
| B04 | Permanent change overlaps a temporary change | Passed: Temporary plan survives permanent change | Defined engine behavior tested; not a browser end-to-end test. |
| B05 | Pause indefinitely, then resume | Passed: Indefinite pause and explicit resume | Defined engine behavior tested; not a browser end-to-end test. |
| B06 | Weekly becomes alternating weeks, then weekly again | Passed: Alternating anchored weeks | Defined engine behavior tested; not a browser end-to-end test. |
| B07 | One moved/cancelled lesson followed by recurrence edit | Passed: Lesson exception survives plan update | Defined engine behavior tested; not a browser end-to-end test. |
| B08 | Exception now lies outside shortened course/enrollment dates | Passed: Out-of-bounds exception remains visible for resolution | Defined engine behavior tested; not a browser end-to-end test. |
| B09 | New plan duplicates or overlaps another lesson | Passed: New versus new conflicts detected | Defined engine behavior tested; not a browser end-to-end test. |
| B10 | Add one extra non-recurring lesson | Passed: Extra lesson survives renewal | Defined engine behavior tested; not a browser end-to-end test. |
| C01 | Rename cohort, level, subject label, or color | Passed: Rename retains financial identity | Defined engine behavior tested; not a browser end-to-end test. |
| C02 | Archive or reopen a completed cohort | Passed: Archive and reopen retains receipts | Defined engine behavior tested; not a browser end-to-end test. |
| C03 | Duplicate a previous cohort/template | Passed: Clone copies configuration only | Defined engine behavior tested; not a browser end-to-end test. |
| C04 | Add/remove a subject during the course | Passed: Subject retirement is dated | Defined engine behavior tested; not a browser end-to-end test. |
| C05 | Move a lesson to a different subject | Passed: Subject move retains prepaid tuition | Defined engine behavior tested; not a browser end-to-end test. |
| C06 | Split one cohort into two | Passed: Cohort split has explicit membership mapping | Defined engine behavior tested; not a browser end-to-end test. |
| C07 | Merge two cohorts with the same students | Passed: Cohort merge deduplicates participation | Defined engine behavior tested; not a browser end-to-end test. |
| C08 | Split one 60-minute lesson into two 30-minute meetings | Passed: Split preserves single purchase | Defined engine behavior tested; not a browser end-to-end test. |
| C09 | Merge two purchased lessons into one longer meeting | Passed: Merge fulfills both purchases | Defined engine behavior tested; not a browser end-to-end test. |
| C10 | Change physical room/campus/online resource | Passed: Resource capacity and buffers | Defined engine behavior tested; not a browser end-to-end test. |
| D01 | Enroll for the whole cohort | Passed: Whole course enrollment | Defined engine behavior tested; not a browser end-to-end test. |
| D02 | Late join | Passed: Late join excludes earlier lessons | Defined engine behavior tested; not a browser end-to-end test. |
| D03 | Schedule future withdrawal | Passed: Withdrawal has exclusive endpoint | Defined engine behavior tested; not a browser end-to-end test. |
| D04 | Multiple pauses and resumptions | Passed: Repeated pauses retain periods | Defined engine behavior tested; not a browser end-to-end test. |
| D05 | Correct an enrollment date after charges were settled | Passed: Enrollment correction retains settled records | Defined engine behavior tested; not a browser end-to-end test. |
| D06 | Transfer student to another cohort | Passed: Transfer participation and credit atomically | Defined engine behavior tested; not a browser end-to-end test. |
| D07 | Duplicate or overlapping enrollment entry | Passed: Overlapping enrollment rejected | Defined engine behavior tested; not a browser end-to-end test. |
| D08 | Move lesson across a student's join/leave boundary | Passed: Move across enrollment boundary releases charge | Defined engine behavior tested; not a browser end-to-end test. |
| D09 | Excuse one student's absence | Passed: One excusal does not excuse classmates | Defined engine behavior tested; not a browser end-to-end test. |
| D10 | Deactivate/reactivate a student's portal account | Passed: Inactive caller rejected without financial mutation | Defined engine behavior tested; not a browser end-to-end test. |
| E01 | Change cohort default from a date | Passed: Default future price protects history | Defined engine behavior tested; not a browser end-to-end test. |
| E02 | Add/remove an individual fixed-price override | Passed: Individual override removal reveals default | Defined engine behavior tested; not a browser end-to-end test. |
| E03 | Change the next N lessons' price/currency | Passed: Next N scope survives move and renewal | Defined engine behavior tested; not a browser end-to-end test. |
| E04 | Temporary discount, then automatic return to normal | Passed: Temporary price reverts | Defined engine behavior tested; not a browser end-to-end test. |
| E05 | Move prepaid lesson across a price/currency boundary | Passed: Funded purchase crosses currency boundary unchanged | Defined engine behavior tested; not a browser end-to-end test. |
| E06 | Raise price after partial payment | Passed: Partial funding locks unpaid remainder | Defined engine behavior tested; not a browser end-to-end test. |
| E07 | Scholarship/free lesson or missing price | Passed: Zero differs from missing terms | Defined engine behavior tested; not a browser end-to-end test. |
| E08 | Charge different prices for different subjects | Passed: Student-subject specificity | Defined engine behavior tested; not a browser end-to-end test. |
| E09 | Switch to hourly tuition, fixed course fee, package, or subscription | Passed: Explicit conversion supports each purchase basis | Hourly, fixed course, package and independent monthly subscription conversion tested. Fourteen additional tests cover months without teaching, pauses, price/currency boundaries, conversions and closed history. Proration is explicit. |
| E10 | Combine percentage, fixed, and temporary discounts | Passed: Discount percentage then fixed with minor-unit rounding | Defined engine behavior tested; not a browser end-to-end test. |
| F01 | Multiple partial receipts settle one lesson | Passed: Partial receipts sum exactly | Defined engine behavior tested; not a browser end-to-end test. |
| F02 | Deposit exceeds the generated lesson cost | Passed: Overpayment remains credit | Defined engine behavior tested; not a browser end-to-end test. |
| F03 | Pay debt in a previous billing currency | Passed: Old currency remains payable | Defined engine behavior tested; not a browser end-to-end test. |
| F04 | Refund released/unallocated credit | Passed: Refund conserves balance and links source | Defined engine behavior tested; not a browser end-to-end test. |
| F05 | Correct amount/date/reference of a recorded receipt | Passed: Reverse and replace receipt retains original | Defined engine behavior tested; not a browser end-to-end test. |
| F06 | External payment fails or remains pending | Passed: Pending and failed payments never fund tuition | Manual reconciliation of pending/failed receipts. No payment-provider webhook or automatic collection. |
| F07 | Chargeback after lessons were delivered | Passed: Chargeback restores debt without erasing delivery | Manual chargeback accounting; no provider dispute submission or recovery API. |
| F08 | Submit/retry the same receipt twice | Passed: Receipt retries and request misuse | Also verified through hosted API retries and concurrent commits. |
| F09 | One receipt pays several cohorts | Passed: One receipt across cohorts | Defined engine behavior tested; not a browser end-to-end test. |
| F10 | Parent/employer pays for multiple students | Passed: Shared payer allocations cannot over-reverse | Defined engine behavior tested; not a browser end-to-end test. |
| G01 | Cancel without replacement | Passed: Free cancellation retains lesson history | Defined engine behavior tested; not a browser end-to-end test. |
| G02 | Replace one prepaid cancelled lesson | Passed: Prepaid makeup carries original purchase | Defined engine behavior tested; not a browser end-to-end test. |
| G03 | Student late-cancels but teacher remains payable | Passed: Student cancellation can keep teacher payable | Defined engine behavior tested; not a browser end-to-end test. |
| G04 | Teacher fails to attend but students should not pay | Passed: Teacher cancellation can waive both charges | Defined engine behavior tested; not a browser end-to-end test. |
| G05 | Restore cancelled lesson after its credit was refunded | Passed: Restoration after refund creates debt | Defined engine behavior tested; not a browser end-to-end test. |
| G06 | Makeup after regular teaching ends | Passed: Makeup does not extend ordinary series | Defined engine behavior tested; not a browser end-to-end test. |
| G07 | Cancel makeup, replace again, restore original | Passed: Replacement chain cannot double fulfill | Defined engine behavior tested; not a browser end-to-end test. |
| G08 | End course after teacher was already paid for future delivery | Passed: Course shortening cannot erase a future teacher advance | Defined engine behavior tested; not a browser end-to-end test. |
| G09 | Correct completion/attendance after the lesson | Passed: Historical correction needs explicit mode | Defined engine behavior tested; not a browser end-to-end test. |
| G10 | Only part of a lesson was delivered | Passed: Actual duration drives hourly teacher earnings | Defined engine behavior tested; not a browser end-to-end test. |
| H01 | Replace teacher permanently from a date | Passed: Dated permanent replacement | Defined engine behavior tested; not a browser end-to-end test. |
| H02 | One-lesson substitute | Passed: Substitute does not pay outgoing teacher | Defined engine behavior tested; not a browser end-to-end test. |
| H03 | Add a co-teacher partway through | Passed: Co-teacher participation duration | Defined engine behavior tested; not a browser end-to-end test. |
| H04 | Future hourly-rate change | Passed: Future teacher rate | Defined engine behavior tested; not a browser end-to-end test. |
| H05 | Correct historical teacher rate | Passed: Historical teacher correction is an adjustment | Defined engine behavior tested; not a browser end-to-end test. |
| H06 | Edit duration after earnings were approved/paid | Passed: Paid quantity frozen on duration edit | Defined engine behavior tested; not a browser end-to-end test. |
| H07 | End assignment before course end | Passed: Uncovered future teacher flagged | Defined engine behavior tested; not a browser end-to-end test. |
| H08 | Cancel lesson after teacher payout | Passed: Cancellation after payout retains settlement | Defined engine behavior tested; not a browser end-to-end test. |
| H09 | Teacher paid in a different currency from students | Passed: Teacher currency independent | Defined engine behavior tested; not a browser end-to-end test. |
| H10 | Fixed lesson fee, minimum pay, travel fee, or revenue share | Passed: Fee minimum travel and revenue share | Defined engine behavior tested; not a browser end-to-end test. |
| I01 | Backdate a genuine historical correction | Passed: Historical correction remains audited | Defined engine behavior tested; not a browser end-to-end test. |
| I02 | Change tuition after invoice issuance but before payment | Passed: Invoice issuance commits terms | Defined engine behavior tested; not a browser end-to-end test. |
| I03 | Archive course with remaining debt or credit | Passed: Archive retains account balances | Defined engine behavior tested; not a browser end-to-end test. |
| I04 | Edit a lesson in a closed accounting/payroll period | Passed: Closed service period cannot be rewritten | Defined engine behavior tested; not a browser end-to-end test. |
| I05 | Undo an old change after newer edits depend on it | Passed: Compensating edits retain prior audit events | Defined engine behavior tested; not a browser end-to-end test. |
| I06 | Save incomplete edits to an already active cohort | Passed: Preview never mutates live state | Defined engine behavior tested; not a browser end-to-end test. |
| I07 | Publish a draft | Passed: Batch publish commits once | Also verified via SQL atomicity and hosted competing commits. |
| I08 | Audit who changed what and why | Passed: Audit includes actor request reason and time | Immutable command audit with actor/reason/time; not a full before-and-after snapshot archive. |
| I09 | Remove an account/teacher referenced by financial history | Passed: Unknown operation cannot delete history | SQL also rejects deleting an account with financial history; deactivate instead. |
| I10 | Import old coverage without known individual receipts | Passed: Opening balance has provenance distinct from receipts | Defined engine behavior tested; not a browser end-to-end test. |
| J01 | Two admins edit the same cohort | Passed: Stale revision rejected | Defined engine behavior tested; not a browser end-to-end test. |
| J02 | Payment arrives between preview and save | Passed: Receipt invalidates financial preview revision | Defined engine behavior tested; not a browser end-to-end test. |
| J03 | Lesson starts while a preview remains open | Passed: Lesson starting invalidates an unreviewed edit | Hosted competing commits also tested. |
| J04 | Network drops after save; client retries | Passed: Network retry returns same revision | Defined engine behavior tested; not a browser end-to-end test. |
| J05 | Failure halfway through changing lessons and finances | Passed: Failure leaves entire input unchanged | Defined engine behavior tested; not a browser end-to-end test. |
| J06 | Daily generation retries or resumes after outage | Passed: Renewal replay is idempotent | Defined engine behavior tested; not a browser end-to-end test. |
| J07 | Large bulk edit across students and terms | Passed: Bulk edits have a bounded command limit | Actual hosted SQL: 200 students, 40 lessons, 8,000 obligations; results below. |
| J08 | Notification/calendar export fails after save | Passed: Outbox supersedes obsolete notices | Hosted in-app delivery and duplicate suppression verified. External email/calendar export adapters are not implemented. |
| J09 | Admin edits from a stale tab/offline state | Passed: Failed preview preserves draft commands | Hosted stale preview rejected; saved draft survives publication. |
| J10 | Invalid dates, negative amounts, bad currency, or unauthorized edits | Passed: Invalid date currency money and role rejected | Defined engine behavior tested; not a browser end-to-end test. |
