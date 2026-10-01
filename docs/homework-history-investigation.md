# Managed cohort homework visibility

Investigated and fixed on 2026-10-01.

Timofey Vorsin's enrollment in `汉语教程A班第一次上2026` runs from
2026-05-26 through 2026-09-22 (`until` is the exclusive date 2026-09-23).
All 35 lesson homework records were generated correctly.

The student portal reads `lesson_homework_register`, a security-invoker view
joining homework to lessons, classes, profiles and subjects. The legacy
`private.is_student_in_class()` helper requires `left_at is null`. Managed
projections store the enrollment's `until` in `left_at`, so a bounded enrollment
failed that check, even when its end date was in the future. The joined rows
disappeared under RLS: Timofey could read 35 raw homework rows but zero view rows,
classes or lessons.

The migration adds a private, identity-bound read helper for active students
with authoritative managed enrollment records. The SELECT policies on classes,
class subjects and lessons accept that permission. Existing homework ownership
and managed lesson restrictions still apply. Active membership checks and write
permissions are unchanged. Archived managed cohorts retain learning history.

The new SQL regression suite reproduced zero visible homework before the fix.
Its 19 assertions now cover ended and future bounded enrollments, subject names,
archiving, peer privacy, unrelated students, unassigned teachers, inactive
accounts, anonymous execution and student write denial. All existing database
suites and the course commit integration suite passed.

Applied the migration to the configured hosted database. Verification using
Timofey's authenticated database role returned 35 visible homework records,
35 lessons, one cohort, zero other students' homework and zero missing subject
names. The security advisor results were unchanged by the migration.
