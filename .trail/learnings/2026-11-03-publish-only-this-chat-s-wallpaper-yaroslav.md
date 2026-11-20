---
title: "Publish only this chat's wallpaper changes to remote main"
author: Yaroslav
date: 2026-11-03
branch: codex/wallpaper-quality-10-percent
touches:
  - src/styles.css
  - scripts/test-wallpaper-pwa-browser.mjs
  - docs/student-wallpaper-quality-2026-11-03.md
---

## Decided
The owner clarified the push scope: publish only the wallpaper work from this chat to remote main, leaving all other local commits out. Prepare a managed worktree from freshly fetched origin/main and cherry-pick the quality-90 AVIF/test/docs commit and the exact-ten-percent CSS/test/docs commit. Push that descendant directly to refs/heads/main without force. Preserve the original checkout's unrelated commits, edits and staging.

## Tried and ruled out
Do not push the original local main wholesale when it has earlier unrelated commits, reset it to the remote, or include separate exam/analytics work just because it is locally ahead. Existing startup-image worker caching is already in remote main's tree, despite different local history; compare the actual files before pulling in a whole prerequisite commit.

## Watch out
Run production wallpaper verification from the isolated remote-base checkout. Trail check's twenty matches in this branch concern descriptive documentation and the test harness: quality 95 is explicitly rejected, the server is stopped instead of using page-only offline emulation, the account is synthetic preview, and private routes are explicitly excluded from Cache Storage. These are lexical false positives, not restoration of rejected production behavior. Original local main remains intentionally separate from the selected remote commits; future pushes must still account for its unrelated local history.
