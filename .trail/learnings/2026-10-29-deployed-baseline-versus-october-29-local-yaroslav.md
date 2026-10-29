---
title: Deployed baseline versus October 29 local performance isolates mobile glass startup
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - docs/performance-audit/github-vs-local-2026-10-29.json
  - docs/performance-audit/github-vs-local-2026-10-29.md
---

## Decided
Compare deployed commit 55f783e (verified through aura-academy.uk/build-info.json) with local a821e13 plus existing uncommitted StudentPortal.tsx and portal-glass.css edits. Sequential standalone Node production builds and the existing synthetic student fixture produced 36 Lighthouse audits with three runs per version/device/page. The mobile overview median fell 59 to 37 and TBT rose 72 to 1266 ms. Desktop performance-page score improved 83 to 87. Full measurements and limits live in docs/performance-audit/github-vs-local-2026-10-29.{md,json}.
## Tried and ruled out
GitHub connector could not access the repo and direct GitHub requests timed out or returned 404. Do not call cached origin/main the latest remote head; its SHA does match the deployed build stamp. The homepage browser probe redirected to login and was excluded rather than counted as a homepage audit. No product code changed.
## Watch out
Standalone responses are uncompressed and backend requests are intercepted, so absolute LCP is not live CDN performance. Mobile overview LCP changed from preview text to glass material, making its lower value misleading alone. One local glass-material task lasted 989 ms. Student pages request about 212 KB more JavaScript, including a translation chunk growing by 136 KB. Login also loads glass-only chunks. These are loading audits, not animation, teacher/admin, or installed-PWA verification.
