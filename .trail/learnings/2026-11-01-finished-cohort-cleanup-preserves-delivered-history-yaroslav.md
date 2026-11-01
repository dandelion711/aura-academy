---
title: Finished cohort cleanup preserves delivered history and may remove zero records
author: Yaroslav
date: 2026-11-01
branch: main
---

## Decided
When asked whether previously implemented cleanup worked, trace eligibility and persistence, not just data accessibility. A live completed-cohort audit showed the finish transaction created a deprecated batch, but all 35 lessons were already delivered and had saved attendance in before_engine; zero unused lessons qualified. The protected-lesson RPC also returned all 35. All obligations were lesson-based, so there were no future monthly forecasts to remove. The normal snapshot still loaded all retained lessons and obligations.

## Tried and ruled out
A deprecated batch label alone does not mean the cohort payload stopped loading. The deployed deprecateFinishedCourseRecords helper removes only non-delivered lessons with empty attendance, null actualMinutes, and no protected learning or financial evidence. The SQL wrapper preserves context then removes the selected records; snapshot loading reads active course_platform_records without excluding finished cohorts. Whole-cohort cold storage is a different behavior, not implemented by this cleanup. The earlier accessibility audit was insufficient to explain why cleanup removed nothing.

## Watch out
Completion-window course-platform logs showed successful responses; the persisted batch proves the wrapper executed. The deployed helper and database functions support the zero-candidate diagnosis. Eleven focused cleanup tests passed. The separate database integration runner failed before cleanup assertions because migration 20261030035439_live_exam_backend.sql expects a cron schema absent from the local PGlite test setup. Do not report that integration test as passing or change production to exercise cleanup. This investigation changes no application behavior or production data. Branch-wide trail check flags historical live-exam documentation; this note does not modify those documents or related behavior.
