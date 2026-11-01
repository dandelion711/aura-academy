# Cohort data cleanup inventory — review only

Reviewed November 1, 2026. Live example: **汉语教程A班第一次上2026**, the only cohort currently marked finished. No application behavior or production data was changed.

## Scope and counting

Reviewed live public/private database tables and views, foreign-key relationships, course-engine record types, JSON references (including financial-event legs, audit commands, notification targets/event keys, report snapshots and draft payloads), file-reference fields, current loaders and the existing finished-cohort cleanup. Counts describe this cohort, not the whole database. Zero means this cohort has no matched records, not that the type is unsupported.

Engine records and SQL projections often represent the same activity. Counts must not be added as unique lessons or payments. Views are computed results, not separate stored copies. ID-reference matching finds linked audit/events without assuming the cohort_id column is populated; references can span multiple cohorts.

“Possible cleanup” below is an option for the owner, not an approved action. Archiving privately and loading only when history is opened differs from permanent deletion.

## Review inventory

| Record family | Live example | Possible treatment for review | What depends on it |
|---|---|---|---|
| Cohort header, dates, status, subjects, manager IDs, grading-feature settings | 1 engine course + 1 SQL class; 1 class-subject link; 0 grading rows | Keep a small searchable header; consider loading detailed configuration only on demand | History navigation, permissions, certificates and reports |
| Timetable plans, schedule slots, exceptions and change requests | 1 engine plan; 0 SQL class/subject slots; 0 changes | Archive expired configuration after final reconciliation | Reopening, historical reconstruction, teacher access through plans |
| Student enrollments, pauses and teacher membership | 1 engine enrollment + 1 SQL enrollment; 1 class-teacher link; 0 legacy billing pauses | Keep minimal membership/access references; archive detailed history only with access replacement | Student/teacher authorization and history access |
| Teaching assignments | 1 | Archive with lesson history, preserving teacher and rate references | Lesson attribution and earnings |
| Delivered lessons and their teacher links | 35 engine sessions + 35 SQL lessons + 35 lesson-teacher links | Possible private archive/on-demand history; current cleanup deliberately retains them | Attendance, homework, finances, calendar, performance, certificates |
| Unused past planned/cancelled lessons | 0 eligible | Existing cleanup already handles these and linked unused forecasts | Protected learning or financial evidence excludes a lesson |
| Attendance | 35 SQL rows; attendance also embedded in all 35 engine sessions | Archive only as learning history, not as empty slots | Scores, tuition exceptions and historical evidence |
| Homework | 35 completed rows; no saved author/note on these imported-style rows | Archive completed history if chosen; status is evidence even without author/note | Homework history and performance |
| Assignments and student submissions, text, feedback and file links | 0 + 0 | Expire unused drafts or archive completed work and attachments | Student work and grading evidence |
| Monthly classwork and subject performance | 0 legacy monthly_classwork; 1 subject_performance | Archive older raw scores if published history remains independently usable | Performance recalculation and report editing |
| Legacy aggregate performance | 0 | Recompute only if every input and rule is retained; otherwise archive | Overall historical scores |
| Monthly report headers, published versions, reconciliation history | 1 header + 1 published version; 0 reconciliations | Older superseded versions are a separate retention choice; this cohort has only its latest version | Published historical evidence; legacy reports may include multiple cohorts |
| Course assessment results, feedback and evidence URLs | 1 | Private archive/on-demand retrieval possible | Exam results, certificate issue/verification |
| Grading weights | 0 | Preserve alongside historical assessments if archiving | Meaning of historical grades |
| Teacher evaluations, submission routing and receipts | 0 in each of 3 tables | Expire unused submission plumbing; archive submitted evaluations if retained | Evaluation eligibility, one-time submission semantics, historical feedback |
| Certificates, evidence rows, verification and revocation metadata | 1 unrevoked certificate + 1 evidence row | Keep public verification metadata accessible; archive supporting detail only if verification still works | Existing credential verification and later revocation |
| Certificate examination/verification requests | 0 | Retention choice for closed requests and requester details | Previous requests and staff decisions |
| Cohort announcements | 0 | Expire old notices or archive for history | Historical communication; shared announcements need separate ownership |
| Tuition agreements and student discounts | 1 engine term; 0 SQL cohort_student_billing | Archive together with financial history; avoid removing while balances use them | Charges, pricing explanations, historical recalculation |
| Tuition obligations | 35 committed: 32 active, 3 inactive; no invoices/manual overrides/adjustments | Review 3 inactive obligations separately as potentially superseded history; preserve settled explanations and references | Shared student balances, receipts, corrections and coverage |
| Financial events: receipts/refunds/reversals/chargebacks/transfers/opening balances | 5 settled receipts; 0 other types; 0 SQL payments | Retain authoritative ledger; archive UI detail only with balance-safe access | Shared wallets and cross-cohort allocations; these 5 events have only this cohort's legs |
| Student lesson charge/coverage records | 0 stored legacy charges; 0 coverage view rows | Rebuild only if required immutable pricing and payment inputs remain | Legacy payment allocation and locked prices |
| Teacher rates and payroll forecasts/earnings/adjustments/approvals/payouts | 0 engine rates/earnings; 0 SQL cohort rates; lesson teacher snapshots still exist | Remove unused forecasts under current rules; settled payroll requires retained accounting history | Amounts owed/paid and rate snapshots |
| Course change/audit commands | 52 ID-linked entries | Move old detail out of routine loading if desired, with separate searchable archive and replay/idempotency protection | Existing command detection, historical reconstruction, immutable audit rules |
| Legacy course-notification delivery outbox | 46: 41 superseded, 5 delivered; 0 pending | Strong candidate for owner review: archive terminal records or remove them from routine responses | Compatibility/history; current code no longer creates course-change notifications |
| Portal notifications | 1 monthly-report notification, already read, unresolved | Expire/archive old read notices; retain report itself | Notification history and event deduplication |
| Web-push delivery jobs | 0 linked | Completed/terminal jobs are time-based retention candidates | Retry leases, delivery history and deduplication |
| Lesson calendar revisions | 35 | Review retention when lessons are archived; consider retaining calendar cancellation/revision tombstones | Calendar clients' stable event identity, modification tracking and cancellations |
| Schedule-change audit and lesson-cancellation audit | 0 + 0 | Archive after operations finish | Historical changes and conflict/idempotency checks |
| Course command drafts and cohort setup drafts | 0 + 0; both stores also empty globally | Expire abandoned drafts after a chosen period; preserve intentional resumable work | Resume setup, pending edits; setup drafts may have no published cohort ID |
| Live exam sessions, rosters/settings and diagnostic events | 0 sessions + 0 events | Terminal sessions/logs are retention candidates; respect existing exam expiry and media teardown | Exam history, troubleshooting and provider resources |
| Live exam access grants | 0 | Expire only after session/media closure | Current exam authorization and revocation |
| Recovery batches and deprecated row payloads | 1 batch with 74 before and 74 after records; 0 archived SQL rows | Separate retention decision for recovery snapshots, including status-only batches | Recovery and auditability; already excluded from ordinary site snapshots |
| Attached/uploaded files and evidence links | Certificate/assessment/submission file-reference fields have 0 nonempty links; storage.objects globally empty; cohort/lesson meeting URLs empty | Review orphaned assets independently from records when uploads exist | URLs can refer to external providers; deleting a DB row does not delete a remote file |
| Browser-side retry/session data | Cannot count from database; exam-event session outbox exists in code | Age-based pruning; do not clear unsent current work | Queued exam events; current client limits to 500 and discards retry items older than 30 days on refresh |

## Loading and existing cleanup

The course snapshot includes active engine collections, including audit and outbox records; it does not exclude an entire finished cohort. Server-side authorization filters responses by role. The administrator retains the full engine state, while student/teacher responses are narrower. SQL-backed learning, certificates and reports have separate loaders. Membership/access tables and engine records cannot be independently removed without checking these readers.

The finish cleanup selects non-delivered sessions with no attendance, null actual duration and no protected learning/financial evidence. It also removes related unused tuition/payroll forecasts and uncommitted future monthly obligations. Private batches preserve before/after engine context and deletion triggers capture departing relational rows. This cohort has no qualifying unused lessons.

Live deletion-capture triggers currently cover lessons, attendance, lesson_homework, lesson_teachers, student_lesson_charges and private.lesson_cancellation_audit. The later private.lesson_calendar_versions table is a lesson child but has no such capture trigger. If recoverable cleanup is broadened to archive lessons or must restore calendar metadata, explicitly cover that table rather than assuming every future child is already captured.

Only stored source records are cleanup targets. The live attendance register returns 0 while source attendance has 35: its joins require a currently active enrollment without left_at. That is a view eligibility difference, not evidence that attendance was removed.

## Shared records outside cohort ownership

Do not select these merely because one associated cohort finished:

- Student/teacher/admin profiles, authentication accounts and sessions.
- Student-wide billing_accounts, shared wallets, unassigned payments and financial events spanning cohorts.
- Teacher-wide teacher_payment_profiles and teacher_created_students provenance.
- Global subjects, room/resource definitions, certificate templates and language dictionaries.
- Student-wide calendar-feed credentials, login links and PWA handoff records.
- Web-push subscriptions, global announcements, job run logs and service configuration (course maintenance, notification/exam jobs).
- Global course revision and financial closed-through state.

These can have their own retention rules. Removing them as cohort data can affect other cohorts or account access.

## Exact SQL relation inventory

All counts below were read from the live database. Views are labeled and are not additional stored records.

| Relation | Rows for this cohort | Storage |
|---|---:|---|
| `private.deprecated_cohort_batches` | 1 | Stored table |
| `private.deprecated_cohort_rows` | 0 | Stored table |
| `private.lesson_calendar_versions` | 35 | Stored table |
| `private.lesson_cancellation_audit` | 0 | Stored table |
| `private.live_exam_events` | 0 | Stored table |
| `private.live_exam_grants` | 0 | Stored table |
| `private.live_exams` | 0 | Stored table |
| `private.schedule_change_audit` | 0 | Stored table |
| `private.student_billing_pauses` | 0 | Stored table |
| `private.teacher_evaluation_courses` | 0 | Stored table |
| `private.teacher_evaluation_receipts` | 0 | Stored table |
| `public.announcements` | 0 | Stored table |
| `public.assignment_submissions` | 0 | Stored table |
| `public.assignments` | 0 | Stored table |
| `public.attendance` | 35 | Stored table |
| `public.certificate_evidence` | 1 | Stored table |
| `public.certificates` | 1 | Stored table |
| `public.class_enrollments` | 1 | Stored table |
| `public.class_schedule_slots` | 0 | Stored table |
| `public.class_subjects` | 1 | Stored table |
| `public.class_teachers` | 1 | Stored table |
| `public.classes` | 1 | Stored table |
| `public.cohort_report_versions` | 1 | Computed view |
| `public.cohort_student_billing` | 0 | Stored table |
| `public.cohort_teacher_payment_rates` | 0 | Stored table |
| `public.course_assessments` | 1 | Stored table |
| `public.course_grading` | 0 | Stored table |
| `public.examination_requests` | 0 | Stored table |
| `public.lesson_attendance_register` | 0 | Computed view |
| `public.lesson_homework` | 35 | Stored table |
| `public.lesson_homework_register` | 35 | Computed view |
| `public.lesson_teachers` | 35 | Stored table |
| `public.lessons` | 35 | Stored table |
| `public.monthly_classwork` | 0 | Stored table |
| `public.monthly_report_reconciliations` | 0 | Stored table |
| `public.monthly_report_versions` | 1 | Stored table |
| `public.monthly_reports` | 1 | Stored table |
| `public.payments` | 0 | Stored table |
| `public.performance` | 0 | Stored table |
| `public.schedule_changes` | 0 | Stored table |
| `public.student_lesson_charges` | 0 | Stored table |
| `public.student_lesson_coverage` | 0 | Computed view |
| `public.subject_performance` | 1 | Stored table |
| `public.subject_schedule_slots` | 0 | Stored table |
| `public.teacher_evaluations` | 0 | Stored table |
| `public.teaching_assignments` | 1 | Stored table |

## Exact engine collection inventory

These live inside private.course_platform_records as JSON records. Linked counts include direct course_id and matching embedded identifiers.

| Collection | Linked records |
|---|---:|
| `courses` | 1 |
| `plans` | 1 |
| `sessions` | 35 |
| `enrollments` | 1 |
| `terms` | 1 |
| `obligations` | 35 |
| `events` | 5 |
| `rates` | 0 |
| `earnings` | 0 |
| `resources` | 0 |
| `audit` | 52 |
| `drafts` | 0 |
| `outbox` | 46 |

## Verification limits

Read-only live schema/count/reference checks and targeted code review were performed. No cleanup, restores, uploads or production writes were performed. External file providers, historic records already deleted before the current database state, and every user's browser-local data were not independently inventoried. Counts are a point-in-time review, not a claim that all application screens were tested.

Source anchors: src/lib/course-platform/domain.ts:166 (collections), :765 (balances), :3027 (retired notification queue compatibility); src/lib/course-platform/finished-deprecation.ts:4 (existing cleanup); src/lib/portal-api.ts:720 and :950 (loaders); src/lib/exams/local-store.ts:92 and :127 (event retry data); supabase/migrations/20261026164321_recoverable_finished_cohort_deprecation.sql:38 (capture triggers). Live pg_catalog and information_schema establish deployed tables, views, triggers and constraints.
