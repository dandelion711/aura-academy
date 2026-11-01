---
title: Verifying finished cohort deprecation requires comparing batch snapshots
author: Yaroslav
date: 2026-11-01
branch: main
---

## Decided
Audit completion read-only by comparing private.deprecated_cohort_batches before_engine and after_engine by kind/id and payload, then compare after_engine against current private.course_platform_records. A batch with state deprecated is not proof any records were removed: the live audit found a status-only transition with identical record counts and zero deprecated_cohort_rows.

## Tried and ruled out
Do not infer loss from classes.is_active=false, default inactive-cohort filters, or current student overview exclusions. Do not equate successful service-role reads with student or teacher access. Check actual authenticated SELECT behavior with transaction-local JWT claims and role in read-only transactions.

## Watch out
The live completed cohort retained all snapshot records unchanged and its enrolled student and assigned teacher could SELECT its lessons, attendance and homework. Existing focused finished-cohorts, student-overview and performance tests passed (29). These checks verify data and database access, not every deployed screen. Completion hides cohorts from active lists and excludes their data from current student overview summaries; history remains separately available. Private deprecated row storage denies frontend SELECT. Multi-statement SQL connector responses may omit earlier SELECT results; return one JSON object for a multi-part audit.
