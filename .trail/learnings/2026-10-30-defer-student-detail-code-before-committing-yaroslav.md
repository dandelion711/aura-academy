---
title: Defer student detail code before committing animated widget navigation
author: Yaroslav
date: 2026-10-30
branch: main
touches:
  - package-lock.json
  - package.json
  - scripts/test-widget-navigation-browser.mjs
  - src/components/exams/ExamScheduler.tsx
  - src/components/exams/ExamWorkspace.tsx
  - src/components/exams/StudentExamSetup.tsx
  - src/components/exams/shared.tsx
  - src/components/portal/CoursePortalFinance.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.tsx
---

## Decided
Keep student overview, preview data and shared Header/Tile markup eager. Move attendance, billing, performance/report/evaluation, announcements and homework-history routing into StudentWorkflow.tsx, loaded together on the first detail visit. StudentPortal.tsx retains StudentPortalContent for staff previews. Share unchanged small helpers in StudentPortalShared.tsx. Split GlassClassSelect into portal-glass-select.tsx and update both finance/workflow importers so sign-in glass buttons do not import class-selector code.
## Tried and ruled out
Rendering a lazy fallback during overview expansion caused the existing midpoint-entrance assertion to fail. Await the module before committing normal student navigation, and store the resolved component so React.lazy's first microtask cannot commit a placeholder frame. Keep the overview and shell intact while downloading; cancel outdated navigation intents. Direct detail entry retains the existing WidgetBoundary loading presentation. The delayed-download test asserts zero detail request on overview, unchanged shell during the request, and successful destination rendering. All 200 existing navigation assertions pass after synchronizing the click helper with URL commit; assertions were preserved.
## Watch out
One first detail visit downloads the combined detail chunk; this is not one chunk per tab. Do not preload all details at idle and silently undo the entry saving. New shared mixed exports have a React-refresh lint warning but no lint errors. The exam-store map callback needs an explicit Exam return type to avoid widening status to string; stage only that type annotation when concurrent exam-backend work is present. Isolated builds exclude concurrent package/exam/Supabase edits; do not commit or overwrite those changes. Real-phone GPU and installed-app timing remain unverified.
