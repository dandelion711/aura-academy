---
title: Deploy cohort finish fix onto live source after main automatic builds
author: Yaroslav
date: 2026-11-06
branch: codex/cohort-finish-release
---

## Decided
Release the cohort-finish fix to remote main by cherry-picking only f61c759 onto freshly fetched origin/main, producing feature commit 80bb97b. Preserve the existing live source separately: live build-info initially identified 7c6011a, whose parent 604243d includes already-deployed analytics and exams absent from remote main. Cherry-pick the same fix onto that live commit, producing 9fda7a5, and build/deploy this source for the existing aura-academy Worker with --keep-vars. Deploy the matching shared domain to course-platform (verify_jwt=true) and course-maintenance (verify_jwt=false), plus the forward finish migration.

## Tried and ruled out
Do not push the original development main wholesale: it has unrelated unpublished commits and diverges from remote main. Do not deploy remote main over the live source without comparing their trees; that removes already-deployed features. Pushing main triggers a Cloudflare automatic build that can overwrite a manual live-preserving deployment. Finish all intended main pushes, wait for their automatic build to become live, then make the preserving manual deployment last and verify the actual custom-domain commit again.

## Watch out
The scoped remote-main version passes typecheck, 316 course tests, 10 request-handler tests, and 68 isolated SQL assertions. The live-preserving version passes the production build and the same 326 course/request-handler tests. Verify deployed Edge source matches domain.ts and finished-deprecation.ts exactly, check the installed SQL guards and private function privileges, and use an existing read-only audit account for load and finish preview. Successful preview is not an applied cohort finish. Retain remote variables, verify split frontend assets and build-info on aura-academy.uk, and archive temporary managed release worktrees after completion.
