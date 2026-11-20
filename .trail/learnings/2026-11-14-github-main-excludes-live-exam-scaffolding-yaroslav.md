---
title: GitHub main excludes live exam scaffolding
author: Yaroslav
date: 2026-11-14
touches:
  - docs/live-exam-implementation-brief.md
  - scripts/test-portal-history-database.mjs
  - supabase/migrations/20261102034746_portal_history_read_scope.sql
---

## Decided
The owner explicitly requested GitHub main be free of live exam code and codex/exams be pushed. Apply the cleanup directly atop fetched origin/main so unrelated local commits are not published. Remove the optional live exam read wrapper from the shared history migration, its fixtures/assertions, and the implementation brief. Keep the existing certificate assessment system and legacy-removal migration.
## Tried and ruled out
Do not push divergent local main or force-push remote history. The preserved codex/exams branch contains the complete local feature implementation and screenshots.
## Watch out
This cleans current Git trees, not historical commits or deployed services. The original local checkout has unrelated package edits; leave them intact. The exam branch preserves its existing development baseline rather than claiming a newly validated exam runtime.
