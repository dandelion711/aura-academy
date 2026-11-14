---
title: "Live exam work belongs on codex/exams, outside main"
author: Yaroslav
date: 2026-11-14
branch: main
touches:
  - docs/live-exam-backend.md
  - docs/live-exam-implementation-brief.md
  - docs/live-exam-stage-one.md
  - package-lock.json
  - package.json
  - scripts/test-exam-cleanup-dispatch.mjs
  - scripts/test-portal-history-database.mjs
  - src/components/exams/ExamControls.tsx
  - src/components/exams/ExamMedia.tsx
  - src/components/exams/ExamScheduler.tsx
---

## Decided
The owner requested all live exam changes be separated from main. codex/exams preserves the full pre-removal source and exam UI screenshots. Main removes exam components, portal entry points, LiveKit dependency, backend function/config, exam-only migrations and the exam wrapper/fixtures in shared history SQL/tests. Existing certificate assessments remain.
## Tried and ruled out
Do not reset main to origin/main: local main contains unrelated work. Preserve Git history rather than rewriting published ancestors. Trail check reports broad pre-existing analytics documentation keyword conflicts, unrelated to this removal.
## Watch out
This is repository isolation only; previously deployed Supabase resources, secrets and scheduled jobs are unchanged. Historical commits and learnings still mention exams. Restore feature work from codex/exams. Remote main must be checked separately before publishing because local and remote main have diverged.
