---
title: Homework latency is mainly request overhead and course bursts are mostly regular loads
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - docs/performance-audit/backend-compute-followup-2026-11-01.md
  - docs/performance-audit/backend-compute-2026-11-01.md
---

## Decided
November 1 follow-up confirms Free plan: 1440 daily exam calls project to 43200 per 30 days, 8.64 percent of documented Free invocation quota, so not a cost emergency. A server-side EXISTS gate for open or cleanup_pending exams can suppress empty media dispatch without dropping the expiry and reconciliation safety net; it is proposed, not deployed. Homework RPC median read-only authenticated SQL timing is 86.721 ms admin and 134.863 ms teacher for 571 rows and 225375 bytes, with no disk reads or temp spills. Existing storage and permission caches do not warrant a rewrite.
## Tried and ruled out
The October 29 course window has 884 POSTs and 49 OPTIONS, not 933 billable calls. Peak hour is two authenticated accounts plus preflights, not three authenticated accounts. Two regular accounts generated 811 POSTs; audit-tagged accounts only 27. The slowest 10.714 second request used 69 ms function CPU; matching outgoing trace IDs show 10.046 seconds in sequential auth/profile/snapshot/directory/identity/lesson calls. Do not attribute downstream elapsed time to CPU or infer bodies solely from length.
## Watch out
StudentPortal active-section dependency reloads the workspace on navigation. NotificationProvider minute timer forces dataVersion and staff homework reads even if notifications are unchanged; the refresh queue only coalesces closely spaced/pending events. Smaller navigation/dedup/freshness fixes are candidates, not tested fixes; keep account isolation, mutation reconciliation and bounded freshness. One homework upstream outlier coincides with course activity but contention is not proven. Documentation-only trail lexical matches against earlier prohibitions do not indicate changed auth, UI, storage or scheduler behavior; explain any override in the commit. No application or production behavior changed.
