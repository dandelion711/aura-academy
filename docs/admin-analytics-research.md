# Aura admin analytics: research and implementation proposal

Researched 2 November 2026. This is a proposal, not an implemented feature or a live-data audit. Repository code, migrations, team learnings, current vendor documentation, and version-specific library documentation were inspected. No production data was queried and no dashboard was deployed. Labels below are design suggestions, not final localized product copy.

## Recommendation

Add an admin-only **Analytics** destination alongside the existing portal sections. Its job is to explain how Aura is doing across time and across cohorts, and identify the records an administrator should investigate. Cohort management remains the place to change enrollment, schedules, lessons, and billing.

The page should answer: Are students continuing? Are they learning? Is teaching being delivered and recorded? What is happening to tuition and teacher costs? Are Aura's supporting workflows working?

Use a small overview and five detailed sections: **Students, Learning, Teaching, Money, Platform**. This allows broad coverage without placing every possible metric on the first screen. All proposed thresholds are configurable starting points, not established Aura policy.

## What other services do, and what applies to Aura

| Service                                                                                                                                                                                                   | Observed approach                                                                                                                                                                                   | Adaptation for Aura                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Thinkific Analytics](https://support.thinkific.com/hc/en-us/articles/360040037093-Thinkific-Analytics)                                                                                                   | Separates enrollments, revenue, orders, and engagement; combines headline measures, charts, filters, detailed records, and exports.                                                                 | Separate domains under one Analytics destination; make the same date and cohort selection apply throughout. Avoid duplicating enrollment administration.                                                          |
| [Teachable course reports](https://support.teachable.com/en/articles/11682570-course-reporting-tools) and [student progress](https://support.teachable.com/en/articles/11682571-student-progress-reports) | Moves between aggregate course completion, quiz performance, video engagement, and individual student progress. Some metrics depend on explicit completion actions or hosted video instrumentation. | Connect aggregate results to Aura's existing student views. Do not invent video viewing or lesson-completion metrics from attendance.                                                                             |
| [Moodle Analytics](https://docs.moodle.org/501/en/Analytics)                                                                                                                                              | Supports static concern rules as well as trained models, and associates insights with suggested actions. Explains the difference between action logs and learning evidence.                         | Start with transparent rules such as repeated missed lessons. Show the reason and supporting records rather than an unexplained risk score.                                                                       |
| [PostHog funnels](https://posthog.com/docs/product-analytics/funnels) and [retention](https://posthog.com/docs/product-analytics/retention)                                                               | Defines ordered conversion steps, start/return events, conversion windows, and incomplete periods; permits inspection of the underlying users.                                                      | Use funnels only where Aura has real timestamps. Distinguish continued enrollment, attended learning, and portal usage. Shade incomplete weeks rather than treating them as failures.                             |
| [Stripe balance reporting](https://docs.stripe.com/reports/balance)                                                                                                                                       | Separates summary reconciliation from itemized records and distinguishes financial categories and currencies.                                                                                       | Separate cash receipts, tuition charges, prepaid funds, and teacher liabilities. Every total must reconcile to its contributing records. This is a reporting reference, not a recommendation to integrate Stripe. |

These are observed product patterns; the proposed Aura design is an inference from them and Aura's own data model. There is no need to copy another service's full dashboard or add its SDK to deliver the first version.

## What cohort management already exposes

`AdminCohortWorkspace.tsx:212` defines Overview, Students, Timetables, Lessons, Billing, and History. The directory already shows current and all-date enrollment counts and attention conditions such as missing students, missing timetables, and lessons awaiting confirmation. The workspace exposes individual records and financial administration.

Therefore, plain counts of cohorts, a second roster, a timetable editor, or another receipt list offer limited additional value. Analytics adds **time series, cross-cohort comparison, distributions, continuity, workflow coverage, and evidence-based exception lists**. Its drill-downs should open the existing destination wherever that destination already supports the task.

## Data readiness and proposed metric catalogue

Readiness means a source exists in the checked-in implementation; it does not establish production completeness. All items require new aggregation and access-controlled delivery. Historical coverage needs separate verification.

| Section  | Metrics and views                                                                                                                                                  | Readiness and qualifications                                                                                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Students | Unique students enrolled during a period; starts, exits, returns and pauses; students attending at least one lesson; time from enrollment to first attended lesson | Dated enrollments and attendance exist. Deduplicate students across simultaneous cohorts. Enrollment start is not account creation or first login.                                                                                                                               |
| Students | Continued-enrollment matrix by starting month; attended-learning retention; progression to a later cohort or level                                                 | Feasible from retained dated records after validating history. A cohort finishing is not automatically student dropout. Progression is an observed transition, not proof of academic advancement.                                                                                |
| Students | Students needing attention: repeated absences, downward attendance, low latest published assessment, no future enrollment after a finished cohort                  | Rule-based and explainable. Require enough eligible lessons and expose the evidence. Proposed example: two consecutive recorded absences; missing marks remain unknown. Follow-up ownership and resolution history would need new storage.                                       |
| Learning | Attendance trend and distribution; present/late/absent/excused mix; register completeness                                                                          | Existing sessions and attendance. Include only elapsed, eligible lessons and enrollment dates; handle pauses, replacements, and cancellations. Keep missing marks visible.                                                                                                       |
| Learning | Homework status distribution; problem homework by subject; teacher review coverage                                                                                 | Status data exists, but automatically seeded rows default to completed. A defensible review rate needs explicit review provenance. Do not label the raw status mix as verified completion or on-time submission.                                                                 |
| Learning | Published monthly classwork trends; midterm/final score distributions; paired student score change; assessment coverage                                            | Existing subject performance, assessments, report versions, grading, and learning feature settings. Exclude unavailable components and drafts. Pair like-for-like students and display sample size; score change is not automatically learning gain.                             |
| Learning | Certificate issuance and revocation trends; eligible students awaiting certificates; assessment-to-certificate pipeline                                            | Existing assessments/certificates support much of this. Eligibility needs an agreed rule. Full stage durations require timestamps not present on every assessment field.                                                                                                         |
| Teaching | Delivered hours, learner-hours, planned versus actual minutes, past lessons awaiting confirmation, cancellations and replacement coverage                          | Existing sessions, actual minutes, attendance and predecessor chains. Label fallback durations as scheduled minutes. Deduplicate replacement chains.                                                                                                                             |
| Teaching | Workload by teacher, subject and weekday; attendance marking coverage; monthly report submission/publication backlog                                               | Existing teacher assignments, teacher-specific minutes and report metadata. Co-teaching must use each teacher's minutes. Backlog is measurable now; timeliness needs agreed deadlines and dependable completion timestamps.                                                      |
| Teaching | Anonymous evaluation distributions for attitude/content/methodology/outcomes; midterm versus final; response coverage                                              | Anonymous answer data and separate completion receipts exist. Answers describe a cohort/component, not necessarily one teacher. Never join answers to student identity or infer the respondent from order/time. Small-group suppression is a proposed additional safeguard.      |
| Money    | Settled external receipts, refunds/reversals/chargebacks, net cash movement, paying students, receipt concentration                                                | Existing financial events. Classify source-linked corrections and internal transfers with the ledger's semantics; do not count a movement and its correction twice. Separate currencies and date bases.                                                                          |
| Money    | Committed tuition charges, current receivables, overdue aging, prepaid funds, upcoming payment coverage                                                            | Existing obligations and authoritative balances. Forecast obligations are separate from committed charges. Historical balances require calculation as of a date or stored snapshots; filtering today's balance by date is invalid.                                               |
| Money    | Committed teacher costs, approved/unapproved amounts, unpaid earnings, tuition-versus-teaching-cost comparison                                                     | Existing earnings and rates. Show earned cost separately from payment. Call any comparison a teaching contribution estimate only after agreeing the tuition recognition method; rent, tax, platform fees and other overhead are not included.                                    |
| Platform | Monthly report workflow coverage; notification creation/read/resolution; push jobs accepted/failed/skipped, retries and backlog; last scheduled job run            | Notifications, report versions, private push jobs and a notification-health helper exist. New narrowly scoped admin endpoints are required. Push acceptance is not device delivery or reading; notification read is not proof of comprehension.                                  |
| Platform | Live-exam volumes, ended/cancelled mix, device/network incidents and affected sessions                                                                             | Real backend data exists despite the client filename `local-store.ts`. Raw exams and cascading diagnostics expire after about 30 days. Persist approved aggregates before cleanup for longer-range comparisons. Device events alone do not prove misconduct or cause of failure. |
| Platform | Course change activity by action type, reconciliation issues and pending operational work                                                                          | Course state includes audit records, drafts and outbox status. Command volume describes recorded work, not productivity or portal usage. Outbox state alone does not establish delivery-latency history.                                                                         |

### Metrics requiring new tracking or external sources

- Daily/weekly portal users, login frequency, sessions, feature adoption, devices and browsers: add a minimal usage-event pipeline with a defined meaningful-activity event. Existing audit commands are not a substitute.
- Invitation → first login → first payment → first attended lesson: instrument missing stages and choose an entry population and conversion window; until then show only the supported enrollment/attendance stages.
- Homework submitted on time, review turnaround, content downloads and video watch time: require assignment/submission/view events and timestamps. An updated homework status is not a student submission.
- Enrollment exit reasons, genuine dropout, intervention effectiveness and re-enrollment intent: add structured reason and follow-up records.
- Teacher utilization percentage and cohort seat fill: require staff availability/contracted hours and a cohort seat-capacity model. Resource capacity alone does not define cohort capacity.
- Acquisition channels, lead conversion, campaign ROI, customer acquisition cost: require lead/source attribution, campaign spend and public-site events.
- True net profit, bank reconciliation, realized lifetime value and provider fees: require additional accounting inputs and agreed rules. Historical tuition received is not a complete lifetime-value forecast.
- Uptime, page-load percentiles, application error rates and infrastructure spending: require runtime monitoring/provider data; local test results do not supply production history.

## Metric definitions that must be settled before UI work

1. **Population:** show unique people versus student-cohort memberships explicitly. Current account status, enrollment participation and cohort lifecycle are different dimensions. Historical metrics retain students/cohorts later made inactive; current operational lists can use the familiar inactive toggle. Display population rules alongside each metric.
2. **Attendance:** primary rate = present plus late divided by recorded, non-excused attendance opportunities for eligible elapsed delivered lessons. Display excused count separately, plus recording coverage = all recorded marks divided by all eligible opportunities. A missing mark is never silently an absence or a success. An alternate scheduled-opportunity rate must be named separately.
3. **Continuity:** continued enrollment means the student remains enrolled in any selected qualifying cohort at the measurement point, excluding pauses according to the displayed rule. Learning retention means the same student attends in a later defined period. Neither means portal use. Mark incomplete periods and exclude them from completed-period comparisons.
4. **Learning results:** use submitted/published results and the cohort's enabled components and grading weights. Normalize evaluation categories against their actual maxima (20/20/40/20), not as four equally scaled raw values. Missing scores are unknown, not zero. Do not rank teachers by raw grades across different subjects and levels.
5. **Finance:** preserve integer minor units and currency-specific precision. Count a shared student wallet once per student/currency. Reuse the existing balances engine; do not rebuild it from filtered rows. Cash receipt, tuition charge, allocated credit, prepaid funds and recognized revenue are distinct concepts. Funds may have cohort provenance but shared coverage; explain attribution and include an unassigned category where needed.
6. **Time:** use half-open date intervals and one explicit reporting timezone for trend buckets. Preserve cohort-local enrollment/billing dates rather than mechanically converting date-only fields. Published monthly reports currently use Asia/Dubai period boundaries; respect those existing periods and disclose that basis.
7. **Comparison:** show percentage-point changes for rates, percentage changes for quantities, and no percentage delta from a zero baseline. Compare complete equal-length windows or clearly label month-to-date comparisons. Weight school-wide rates by opportunities, not by an average of cohort percentages.
8. **Coverage:** every metric includes its denominator/sample size, source coverage, definition version, and time basis. No rows, unavailable source, partial history and failed request must have different states.

## How the UI should look

### Overall character

Use Aura's existing portal shell and navigation. Add Analytics near Overview for administrators. Keep its content as calm and legible as the cohort management tables: white or existing theme surfaces, slate text, navy/sky emphasis, fine borders and generous rounded corners. Reuse the current font, icon set, action styles, filter controls and status vocabulary. Do not introduce a separate visual identity.

At a desktop content width around 1,200px, use 24–32px outer spacing, a 28–32px page title, 14–16px body text and 28–32px tabular headline values. Use the existing theme tokens rather than freezing those source colors into a new light-only page. Chart plots should be opaque and uncluttered; the existing shell may retain its own material treatment.

### The first screen

At the top left, **Analytics**, followed by a short description of the selected scope. At the right, **Export** and a quiet refresh control. Under the title: date range, comparison period, reporting timezone, and **More filters** for cohort, language, level and teacher where applicable. Currency appears in money views. A compact status line reports freshness and any incomplete coverage.

Below this, a single section switcher: Overview / Students / Learning / Teaching / Money / Platform. In narrower layouts use a labeled section picker rather than squeezing six labels into unreadable tabs.

The overview starts with four quiet, equal-width summaries: **Students attending**, **Attendance**, **Tuition received**, **Reports awaiting publication**. Each has one large value, one denominator or scope line, a comparison and a small contextual trend where useful. If multiple currencies are selected, financial summaries show separate amounts instead of an invented combined total.

Below, a two-thirds-width trend chart sits beside a one-third-width **Needs attention** list. The chart defaults to weekly attended students and offers a local measure switch. Each attention row contains a concrete reason, affected count, age where reliable and an action to inspect evidence. Example scenarios, not live findings: repeated recorded absences, missing report subjects, or past lessons still awaiting confirmation. Avoid a single opaque health score.

The next row holds a broad comparison table. Columns can include cohort, enrolled students, attendance with coverage, latest published score, report progress and current overdue tuition. The selected section changes the relevant columns. Numeric cells align right; secondary information stays muted; sorting and row opening work like cohort management. Initially show a manageable number of rows with pagination.

```text
Existing Aura portal navigation
┌───────────────────────────────────────────────────────────────────┐
│ Analytics                                      Export    Refresh │
│ [Date range] [Compare] [Reporting timezone] [More filters]         │
│ Updated … · historical coverage …                                │
│ Overview  Students  Learning  Teaching  Money  Platform            │
│                                                                   │
│ Students attending │ Attendance │ Tuition received │ Reports due  │
│ value + context    │ value + n  │ per currency     │ backlog      │
│                                                                   │
│ Attended students over time                 │ Needs attention     │
│ weekly trend + comparison                   │ reason → evidence   │
│                                             │ reason → evidence   │
│                                                                   │
│ Compare cohorts                                                  │
│ Cohort │ Students │ Attendance + coverage │ Results │ Report state│
└───────────────────────────────────────────────────────────────────┘
```

### Detail sections and interaction

Students opens with continuity trends and a retention matrix: starting months down the left, later weeks/months across the top, each cell showing a percentage and a student count. Use one intensity scale; hatch or label periods that have not elapsed. Distinguish these analytical starting groups from Aura's teaching cohorts.

Learning uses attendance lines, score distributions and a matrix of cohort/subject against reporting period. Teaching uses horizontal workload bars, report backlog and anonymous evaluation distributions. Money uses separate cash and charge charts, an overdue-aging bar chart and currency-specific reconciled tables. Platform uses a compact workflow table with status, last success, failure/backlog counts and links to operational evidence.

Clicking a chart point or summary opens a focused evidence view with the active date and filters preserved. It shows what contributed, what was excluded, and a table of relevant records. A subsequent action opens the existing student preview, attendance/performance workspace or cohort billing area. Read-only analytics must retain staff authentication and must not impersonate a student. Back returns to the same analytical selection.

Use ordinary line/bar charts, zero baselines for bars, consistent 0–100% axes for rate comparisons and direct labels. Provide a table alternative, keyboard interaction, visible focus, non-color status cues and useful empty/error states. Apple's [Charting data](https://developer.apple.com/design/human-interface-guidelines/charting-data) recommends simple charts with progressively revealed detail; apply its general principles to this web portal, not native macOS conventions.

At phone width, filters wrap into a compact control row, summaries become a 2×2 grid and charts stack above attention rows. Provide mobile record cards for evidence tables; keep essential controls reachable without hover. Avoid automatic number counting, chart entrance flourishes or motion whenever a filter changes.

### What to reuse

- `PortalShell`, existing navigation and portal detail/back behavior.
- Cohort management `DataTable`, `SearchPicker`, existing action styles, inactive toggles, formatting and status badges where they fit.
- The installed Recharts 2.15.x library and existing chart wrappers; no second chart library is needed. Existing `StatusMixChart` disables unnecessary chart animation.
- Existing student previews and management destinations for evidence/actions.

The current `DataTable` filters and paginates an in-memory array. Reuse it for bounded comparison/evidence results; it is not already a server-paginated analytics grid. Large drill-downs need a server-paging adapter or a separate controlled wrapper.

## Implementation approach

### Recommended structure

1. Add an isolated analytics workspace with lazy-loaded section components, a typed filter model and URL-persisted selection. Admin navigation and server authorization must both enforce access.
2. Add a dedicated read-only analytics endpoint using the existing authenticated Edge Function pattern. Validate the session and the active admin profile before privileged queries. Do not load analytics as part of every student's or teacher's startup, and do not send the entire private state to the browser.
3. Return compact aggregates and separately paginated evidence. The response includes generation time, course revision where applicable, reporting timezone, definition version and source coverage. Initial infrastructure can be Supabase/Postgres plus shared TypeScript calculations; an external warehouse is unnecessary until profiling justifies it.
4. Reuse `balances` and shared enrollment/date/feature rules in pure metric functions. Use SQL aggregates for relational learning/workflow records; do not independently recreate the financial allocation algorithm in SQL.
5. Resolve engine IDs to projected database UUIDs through the existing identity mapping. Pre-aggregate each source at its natural grain before combining it; joining receipts, attendance, teacher assignments and evaluations directly can multiply totals.
6. Give each metric its own supported dimensions. A teacher filter may scope taught lessons but must not silently allocate an anonymous cohort evaluation or a shared wallet to one teacher. Indicate when a filter does not apply.
7. Start with on-demand bounded queries and a short-lived admin-scoped cache. Invalidate relevant data after mutations; expose refresh and source timestamps. Cross-domain reads can race, so report their read boundaries and retry revision-sensitive calculations when necessary.
8. Add daily or monthly aggregates only after representative query measurements. Financial as-of snapshots and expiring exam summaries are separate, justified persistence needs. Version definitions, make aggregation idempotent and handle corrections, reversals, late marks, revocation and cohort recovery.

Supabase's [function security guidance](https://supabase.com/docs/guides/database/functions) and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) apply. Prefer invoker views for caller-scoped reads. Any privileged helper needs explicit authorization, restricted execute grants and a fixed search path; hiding a navigation item is insufficient. Private operational stores should stay private behind narrow projections. Service keys never belong in the browser.

Recharts [2.15.4 accessibility documentation](https://github.com/recharts/recharts/blob/v2.15.4/storybook/stories/API/Accessibility.mdx), checked through Context7, supports an explicit accessibility layer for supported categorical horizontal charts with tooltips. It is not a blanket accessibility guarantee: provide summaries/table alternatives and test the actual chart interactions.

### History, privacy and data-quality work

- The current portal has current/history read scopes. Requesting history is necessary but not sufficient: recoverably deprecated cohort records live in private cold storage and are excluded from normal snapshots and public projections. Define a deduplicated historical projection that includes the desired archived evidence without restoring it into active operations. Check missing/deleted data before promising all-time trends.
- Retain existing inactive-person/cohort visibility conventions for operational lists, but keep historical populations stable. Preserve authoritative financial balances before applying display filters.
- Keep anonymous evaluation answers separate from completion receipts. Suppress small-sample breakdowns (proposed initial threshold: fewer than five responses) and prevent filters/exports from undoing suppression. Never manufacture teacher-level attribution from a cohort-level answer.
- Keep raw exam diagnostics on their current retention policy. Save only justified summaries for long-range reporting, not indefinite device/student logs.
- Exclude demo, synthetic audit and staff-preview activity from any future usage events. Track a small explicit set of events rather than recording every input, message or page content.
- Export must use the same authorization, population, filters, currency and definition as the screen. Include coverage metadata, escape CSV formula cells and avoid exposing suppressed or unnecessary personal data.

## Delivery sequence and verification

**First release:** definitions and historical-coverage check; overview; attendance/marking coverage; report backlog; cross-cohort comparison; settled receipts by currency; current overdue tuition; evidence links and CSV. Include a limited Platform status view where existing data is dependable. This establishes useful administration without speculative tracking.

**Second release:** continuity/retention, published learning outcomes, certificate pipeline, workload, anonymous evaluation summaries and deeper operational diagnostics. Add a historical projection and as-of financial snapshots where needed; validate cohort-finish/recovery behavior before presenting all-time figures.

**Third release:** explicit portal usage/onboarding events, submission/review timing, intervention tracking and retained exam summaries. Add acquisition/accounting/provider integrations only if the intended administrative decisions justify them.

Before implementation is accepted, test meaningful cases: one student in multiple cohorts; pauses and date boundaries; finished and recoverably deprecated history; inactive accounts; partial attendance; generated homework defaults; disabled scoring; co-teaching; replacement chains; refunds/transfers/mixed currencies; shared wallets; anonymous small groups; expired exams; more than one API page; denied student/teacher requests; stale/partial/error responses; export reconciliation. Exercise each built screen on desktop and phone, including keyboard and chart alternatives. Shared-component tests alone do not verify every analytics section.

No application tests were run for this research-only document. Production record completeness, query latency, actual UI rendering and deployed permissions remain unverified.

## Repository evidence

- `src/components/portal/cohort-admin/AdminCohortWorkspace.tsx:188–225`: populations and existing sections; `:257–350`: directory/search/filter behavior.
- `src/components/portal/cohort-admin/DataTable.tsx:30–105`: reusable table contract and client-side filtering/paging.
- `src/components/portal/StaffPortal.tsx:1998–2034`: role-dependent navigation.
- `src/lib/course-platform/domain.ts:15–190`: courses, sessions, enrollment, finance, audit and outbox; `:748–920`: account summaries and authoritative shared-wallet allocation.
- `supabase/functions/course-platform/index.ts:39–175`: authenticated profile check, privileged snapshot, scoped reads and identities.
- `src/lib/portal-api.ts:743–855`: current/history learning reads and homework RPC.
- `src/lib/notifications.ts:84–117`: report versions and progress.
- `src/lib/certificates/domain.ts:21–97,114–167,194–242`: assessments, grading, certificates and evaluation categories.
- `src/lib/certificates/api.ts:48–79`: staff/admin workspace sources.
- `src/lib/course-platform/learning-features.ts:1–32`: optional scoring components.
- `supabase/migrations/20260905155648_cohort_subject_model.sql:243–259` and `20261017160916_cohort_learning_features.sql:103`: generated completed homework rows.
- `supabase/migrations/20261010134629_anonymous_teacher_evaluations.sql:7–45`: separate identity receipts, anonymous answers and admin-only reads.
- `supabase/migrations/20261026164321_recoverable_finished_cohort_deprecation.sql:1–28,131–141`: cold historical storage and restricted export.
- `supabase/migrations/20261102034746_portal_history_read_scope.sql`: explicit history reads.
- `supabase/migrations/20261004100943_pwa_web_push.sql:22–35,140–149`: private push-job status/retries.
- `supabase/migrations/20260907073116_notification_delivery.sql:358–371`: private admin-authorized notification health helper.
- `src/lib/exams/local-store.ts:64–84`, `supabase/migrations/20261030035439_live_exam_backend.sql:1–15,59`, and `20261030040732_live_exam_retention_guards.sql:8–12`: real exam backend, retention and cascading diagnostic cleanup.

Relevant earlier team findings: Yaroslav's 26 October learnings on inactive-account visibility, shared prepaid balances and staff student previews. They constrain population, finance and drill-down proposals; they do not constitute analytics implementation approval.
