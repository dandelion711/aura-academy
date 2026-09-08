# Cohort schedule investigation — 7 September 2026

## Scope and verification

Reviewed the portal scheduling UI, API mapping, deployed PostgreSQL function definitions, migrations, billing propagation, teacher earnings, and existing database tests. Production queries were read-only. No application behavior or live data was changed.

The connected Aura University database currently has one cohort, two weekly slots, and 26 lessons, all in the future. The cohort lacks a complete beginning/end date pair. There are no duplicate non-cancelled subject/start combinations and no lessons with multiple teacher records in that snapshot. These checks do not establish whether a timetable matches the real-world agreement or rule out overlaps at different times.

The working directory already contains unrelated edits, including a pending migration removing assignment role/focus. The deployed generator still uses those fields. The scheduling defects below exist in both versions; the existing edits were preserved.

## Findings

### 1. Weekly rules have no effective dates — high priority

`subject_schedule_slots` stores weekday, start time, duration, timezone, and teacher assignment, but no date range or revision history. The UI only adds or deletes slots. The generator applies every slot from the cohort beginning through its end (or a 90-day default).

Adding a second weekly lesson halfway through a dated cohort therefore backfills that weekday before the change. Read-only SQL reproducing the deployed date-generation expression for 3–31 August 2026 produced four Wednesdays. If the second weekly lesson begins on 17 August, only two should exist: 19 and 26 August. The current expression additionally produces 5 and 12 August.

Evidence: `supabase/migrations/20260905155648_cohort_subject_model.sql:81`, `supabase/migrations/20260907104147_excused_billing_and_cohort_dates.sql:136`, `src/components/portal/CohortWorkspace.tsx:500`.

### 2. A time or weekday change can create false historical lessons — high priority

Regeneration only excludes mismatching **future** lessons, but inserts the new pattern across the entire cohort range. Changing a Monday slot from 17:00 to 19:00 retains its old past lessons and inserts new past lessons at 19:00. Uniqueness is based on slot ID plus timestamp, so both are allowed. Deleting/recreating the slot also changes its identity and bypasses that protection.

The same read-only example generated two new 19:00 Mondays before a 17 August effective date. This verified the date expression, not a mutation of actual lesson records.

Billing consumes actual lesson records, and elapsed scheduled lessons appear as earned teacher lessons. False occurrences can therefore affect student charges, coverage dates, teacher earnings, attendance, and homework. This is a confirmed code path, not evidence of existing incorrect charges in the live snapshot.

Evidence: `supabase/migrations/20260907104147_excused_billing_and_cohort_dates.sql:141`, `:159`, `:51`; `src/lib/portal-api.ts:861`.

### 3. Removing a weekly slot deletes future records — high priority

The delete trigger deletes all associated lessons whose start is at or after now, regardless of status. Cascading foreign keys also remove attendance, homework, teacher records, and student lesson charges attached to them. Existing cohort-date edits preserve records, but slot deletion does not offer the same protection.

Evidence: `supabase/migrations/20260905155648_cohort_subject_model.sql:878` and lesson-dependent foreign keys.

### 4. Individual exceptions have no durable recurrence identity

There is a cancellation status, but no schedule UI for “this lesson only”, temporary changes, holiday ranges, or linked makeup lessons. If a cancelled 17:00 occurrence is followed by changing the weekly slot to 19:00, the cancelled row stays cancelled but a new scheduled row at 19:00 is inserted for that date. Thus the cancellation does not carry across the time change. Manually moving a lesson also leaves no original occurrence key to prevent regeneration from restoring its original time.

Deliberate cancellations at the same slot/time do survive cohort boundary regeneration; the existing test correctly covers that narrower case.

### 5. Teacher changes can retain an outgoing teacher's earnings

On a lesson assignment change, `populate_lesson_dependents` inserts the incoming teacher keyed by `(lesson_id, teacher_id)` but does not remove the outgoing teacher. Both can appear in the earnings calculation. No relevant deployed trigger deletes those obsolete teacher rows. Future teacher replacement must distinguish substitution from intentional co-teaching.

Ending a teacher assignment also does not stop the generator from using the slot: the generator does not enforce assignment status/start/end dates. Membership changes mark assignments inactive, without reconciling the timetable.

Evidence: `supabase/migrations/20260906061211_cohort_teacher_payment_rates.sql:149`, `supabase/migrations/20260905155648_cohort_subject_model.sql:788`, `src/lib/portal-api.ts:861`.

### 6. Open-ended schedules can run out

The 90-day horizon is generated on schedule or cohort-date edits. No schedule-generation Cron job was found in the connected database; the checked-in Cron task is for notifications. Without another edit or an external refresh process, the generated timetable can run out. Billing deliberately stops coverage at the last generated lesson, so this also limits projected coverage.

### 7. Timezones are not carried through the schedule UI

The database uses a named timezone, defaulting to Asia/Dubai. Slot queries/mapping omit it, and the weekly plan shows the raw wall-clock time. Student lesson times use the browser timezone without a timezone label. Users elsewhere can see different times between views. PostgreSQL already uses named-zone conversion; the remaining issues are consistent display and an explicit policy for ambiguous/nonexistent local times around daylight-saving changes.

Evidence: `src/lib/portal-api.ts:233`, `src/components/portal/StudentPortal.tsx:328`.

### 8. The model cannot express alternating weeks or detect general overlaps

A rule repeats every week without a recurrence interval or anchor week. There is no break calendar. The slot uniqueness constraint only rejects an identical subject/weekday/start combination; it does not detect overlapping durations, clashes across subjects, or teacher clashes across cohorts.

## Recommended model and user flow

Use dated schedule versions with explicit effective boundaries. Preserve a stable identity for each recurring lesson series and each occurrence independently of its current timestamp.

For the reported examples:

| Period | Schedule |
| --- | --- |
| Through 16 August | Monday 17:00, once a week |
| 17–30 August | Monday and Wednesday 17:00 |
| From 31 August | Monday and Wednesday 19:00 |

Each date must resolve to exactly one applicable schedule version. Store boundaries as half-open intervals internally to avoid overlapping change dates. Retain the same series identity when moving an existing weekly lesson; assign a new identity when adding a second weekly lesson.

Editing should offer **This lesson only**, **From this date onward**, and **For a date range**. A temporary change should automatically resume the prior pattern afterward. Add an explicit historical-correction flow, since automatically refusing all past dates would leave the user's original historical problem unresolved.

Individual exceptions should record the original series/date plus overrides for time, duration, teacher, cancellation, and an optional linked makeup. Regeneration must honor those exceptions and retain existing lesson IDs, attendance, homework, and agreed financial snapshots. Retire obsolete occurrences instead of hard-deleting them. Show the added, moved, and removed lessons and resulting billing effects before saving a historical correction, with an audit reason.

Build the first implementation around dated versions, stable occurrence identities, safe regeneration, and historical corrections. Then add break ranges, substitutions, overlap warnings, explicit timezone labels, and periodic horizon renewal. Alternating-week recurrence can follow when needed. Keep all registers and financial calculations based on those shared generated occurrences.

## Regression cases for implementation

- Increase and decrease weekly frequency from a midweek date without adding lessons before it.
- Change 17:00 to 19:00, weekday, duration, or timezone while retaining past records and stable IDs.
- Correct a historical schedule with a preview of affected attendance, charges, and earnings.
- Apply a temporary pattern and resume the original exactly at the boundary.
- Cancel or move one lesson, then regenerate or change the recurring time; do not recreate it.
- End a slot with existing future attendance/homework; preserve the records.
- Substitute a teacher without paying the outgoing teacher; preserve intentional co-teaching.
- Respect teacher assignment dates and flag uncovered lessons.
- Preserve paid/part-paid lesson prices and payment receipts; recalculate allocations correctly.
- Retry the same change and submit concurrent edits without duplicate occurrences.
- Reject overlapping schedule versions and reversed ranges; check cohort bounds and inclusive UI dates.
- Warn on overlapping durations, including across midnight and across cohorts for the same teacher.
- Test daylight-saving transitions and differing browser/cohort timezones.
- Advance an open-ended schedule beyond 90 days without manual edits.

## Migration approach

Preserve existing lesson IDs and financial records. Establish initial versions from the current rules, but do not claim those rules describe unknown historical periods. Historical changes need actual effective dates from an administrator or trustworthy records. Do not infer a lesson should be removed merely because it differs from today's timetable.

Implement and test the schema and UI together in an isolated database before rollout. The existing SQL tests cover cohort boundaries and excused billing, not schedule version changes. No production mutation tests, schema changes, or deployment were performed during this investigation.
