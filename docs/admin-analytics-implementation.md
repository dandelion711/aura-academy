# Admin analytics implementation

Admin navigation now includes **Analytics** (`/portal?view=analytics`). It opens the current calendar month and supports previous/next month, a month picker, and an inclusive custom period of up to 366 days. A cohort filter includes retained finished/archived cohorts.

## What is implemented

- Four financial totals: student payments after refunds/reversals, committed tuition billed, committed teacher earnings by lesson date, and teacher payments by recording date.
- Overview: daily cash movement (weekly buckets for periods longer than 62 days), current unpaid/unfunded amounts for the period, lesson delivery, and attention indicators.
- Student and teacher registers: searchable, server-paginated 25 rows per page, one row per person/original currency. Summary totals remain independent of register search.
- Insights: attendance and register completeness, missing marks, absences/excused marks, cancelled lessons, enrollment starts, recorded administrative changes, teacher workload, current overdue tuition, and shared prepaid wallets.
- CSV summary and complete filtered register exports. Multi-page exports reject ledger revision changes instead of quietly mixing snapshots. Names are escaped against spreadsheet formulas; original currencies and conversion metadata remain available.
- Glisse buttons, segmented controls, menus, inputs, and switches, plus existing cohort selectors. Classic appearance retains native controls. Financial cards use quiet translucent surfaces; charts do not animate on each filter update. A narrow-screen section selector is implemented.

## Money and date definitions

Amounts stay in integer minor units until display. Currency conversion respects each currency's decimal precision. Committed tuition uses obligation dates; teacher earnings use cohort-local lesson dates. Student receipts use their saved dates. Teacher payment commands use the administrator's device timezone, shown in the report definitions and CSV.

An earning and a payment are distinct: paying in November for an October lesson increases November's **Teacher payments**, not November's **Teacher earnings**. Advances count as payments; recoveries subtract from them. Opening balances and internal transfers do not count as cash receipts. No net-profit claim is made: overhead, fees and taxes are not in the ledger.

Unpaid/unfunded/overdue/prepaid figures describe the current ledger, not reconstructed historical month-end balances. Wallet allocation is calculated over the complete retained ledger before cohort/date filtering. Shared wallets are counted once per student/currency. A filtered cohort's shared wallet may also fund other cohorts.

Missing attendance is unknown, never an absence. Expected marks use dated enrollments and pauses. Excused marks are excluded from the attendance-rate denominator. Scheduled durations are identified when actual durations are absent. Automatically seeded homework status is not treated as verified completion.

## Currency conversion

**One currency** fetches the latest published Frankfurter v2 reference rates on demand, including when viewing historical periods. These are current-rate estimates, not historical bookkeeping or bank settlement rates. The interface shows the rate date(s). Requests contain only currency codes, never amounts or identities; browser credentials and referrers are omitted.

Rates are validated for currency, direction, positivity, uniqueness, completeness, valid dates and freshness (maximum seven days), then cached for 15 minutes. A missing/unsupported currency, stale response or request failure leaves original amounts visible with a retry action; no partial converted total is presented. Refresh also refreshes rates. No exchange rates or converted values modify saved financial records.

## Loading and access

`StaffPortal` lazy-loads Analytics. The feature has its own CSS chunk and lazy chart chunk. Opening it skips the staff workspace/history and homework reads. Queries are cancelled when superseded; register search is debounced and matching responses cached in the mounted page for 30 seconds. Leaving the page drops its financial cache. Chart bucket counts and rendered register rows are bounded.

The new `admin-analytics` Edge Function validates the caller using Auth and checks the current profile's active admin role before loading financial records. It uses the existing private snapshot and authoritative balance engine; it adds no tables, migrations or ledger writes. Only aggregate data, cohort labels, workload and one register page reach the client; raw audit entries and ledger state are not returned. JWT verification remains enabled.

This first implementation calculates reports from the full retained ledger on the server. It does not make database loading proportional to one page. A synthetic run with 300 cohorts, 600 students, 2,400 lessons and 4,800 charges took approximately 74 ms for balances and 24 ms for aggregation locally, returning a 29 KB report rather than a 3.57 MB raw ledger. These are local synthetic timings, not production latency guarantees. Database reads/profile resolution and network time are additional.

## Release and validation

Feature commit `0189d0cece34ceff54a0971551bb053f1c725f9c` was deployed on November 3, 2026. The production site at `https://aura-academy.uk` reports this exact commit. Cloudflare Worker version: `57e288b2-6f7e-4b0e-a5c6-b9ac04612437`. The new `admin-analytics` Edge Function is ACTIVE at version 1 in the existing Aura University project, with JWT verification enabled and all relative dependencies included. No database migration was required. Deployment used the existing Cloudflare account directly. The final build was made from a clean archive of the feature commit to exclude concurrent local edits; older unpublished Git commits were not pushed as part of the release. Production build-info and Analytics asset hashes match that isolated build.

Verified under the hood:

- 592 automated tests pass, including 13 new analytics/rate/authorization cases and 312 existing course-ledger cases.
- Production client/server build passes.
- `deno check --no-config supabase/functions/admin-analytics/index.ts` passes.
- Targeted lint passes for the new analytics files.
- `node scripts/test-analytics-loading.mjs` verifies that Analytics and its chart are absent from the staff startup static-import graph, with a separate CSS chunk and guards for unrelated staff reads.
- Full TypeScript check reports two pre-existing exam errors: `ExamMedia.tsx` is missing `maxBitrate`; `StudentExamSetup.tsx` has unused `VideoOff`. No analytics errors were reported.

Live HTTP verification confirms: missing/invalid tokens return 401; existing student and teacher audit accounts return 403; the existing active admin audit account receives a valid report with paged rows and no raw state/audit; invalid periods return 400. Production Analytics JS, CSS and chart assets return 200 with the expected content types. Test sign-in sessions were signed out afterward.

The user reserved desktop and phone screen checks for themselves. No browser, screenshot, visual or real-device checks are claimed. Cold-storage deprecated cohorts and erased records are excluded; this report covers the retained course ledger.

## Delivered-lesson reporting correction (November 3)

The owner chose confirmed delivered lessons only. Student lesson/hour charges now use the surviving delivered session's date, rather than the obligation's earliest/purchase date or its funded/committed flag. Teacher earnings also require a delivered session. Planned lessons remain excluded even if prepaid or their scheduled time has passed. Replacement chains attribute an obligation once. The overview chart now plots daily student lesson charges and teacher earnings; receipts and recorded payouts retain their separate cards/register columns.

The new Lesson activity register provides one row per lesson and original currency, with cohort, subject, local time, student charges, current payment coverage and teacher earnings. It supports search, server pagination and complete CSV export. Daily sums and monthly cards use the same source rows. Two RUB 1500 charges produce RUB 3000 on that lesson date.

Monthly, package and whole-course student purchases remain separate under Insights → Financial context. Their complete purchase price is not duplicated on each lesson or assigned an invented per-lesson split. This correction changes analytics interpretation only; the canonical ledger, payment events and shared-wallet allocation are unchanged.
