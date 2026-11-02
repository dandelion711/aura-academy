# Glisse performance recovery — November 2, 2026

The fallback renderer is substantially faster than the original 0.4.3 baseline. Full cold-load recovery has **not** been achieved.

## Implemented change

Previously, absent or failed Worker support sent large panels and menu surfaces to Glisse 0.5's upstream Glass renderer. Now they retain Aura's existing cached 0.4.3 optics. A dynamically imported local rasterizer runs one job at a time during idle opportunities, with asynchronous image encoding. Normal worker rendering is retained. Pixel density, refraction and the real Glisse controls/menus are preserved.

If OffscreenCanvas is unavailable, local encoding fails, or the existing marked-backdrop restrictions apply, the upstream renderer remains the final fallback. This does not provide main-thread-free rendering when Workers are unavailable; it reduces the work and avoids overlapping raster jobs.

The benchmark scripts now accept page/device filters, and distinguish missing Worker support from the chosen renderer. Application text and animation springs are unchanged.

## Measured results

Three paired alternating runs compare original commit `6dbcbdf` (Glisse 0.4.3) with production output built from `302326b` plus this renderer change. Both builds use identical installed dependencies except Glisse. Other concurrent source edits made after the optimized build are excluded from that output and from this commit.

Mobile interaction viewport is 390×844 at 2x density with 4x CPU slowdown. All numbers are medians of three runs. Menu work covers language, notifications and account opening/closing.

| Metric                                      | Original 0.4.3 | Optimized 0.5 |
| ------------------------------------------- | -------------: | ------------: |
| No-worker menu JavaScript                   |       1,594 ms |    **184 ms** |
| No-worker menu frame interval p95           |        66.6 ms |   **16.8 ms** |
| No-worker startup blocking over 50 ms/task  |       1,213 ms |    **401 ms** |
| No-worker Homework roundtrip JavaScript     |         451 ms |    **395 ms** |
| Normal worker menu JavaScript               |         170 ms |        269 ms |
| Normal worker menu frame interval p95       |        16.8 ms |       16.8 ms |
| Normal worker Homework roundtrip JavaScript |         431 ms |        526 ms |
| Mobile performance-page Lighthouse score    |             50 |            47 |
| Mobile performance-page Lighthouse TBT      |         381 ms |        538 ms |

The fallback menu scripting cost drops about 88%. Normal menu frame timing is retained, but normal-path CPU work and cold loading have not returned to original levels. The optimization intentionally targets the identified fallback renderer cost; it does not resolve the remaining normal-path runtime cost, whose exact cause is not isolated. Upstream Button/refraction work is a candidate for further profiling, rather than more fallback changes or a claim of complete recovery.

The previous November 1 audit observed unoptimized 0.5 fallback frame intervals of 116.7 ms. That historical measurement is useful context, not a same-day third comparison arm.

## Verification and limits

- Production builds succeed for both snapshots.
- 54 raw-pixel cases match the frozen upstream 0.4.3 reference.
- Chromium production startup checks pass for worker errors, absent Workers and absent OffscreenCanvas, including actual lens initialization and Homework navigation. Locale loading, retry, resizing and workspace-preservation checks also pass.
- Chromium menu checks pass at 1440/768/390/320px, classic mode at desktop/phone widths, reduced motion, keyboard interactions, long-notification scrolling and error/retry states.
- Changed-source lint and whitespace checks pass.
- Typecheck retains two existing exam errors: missing `maxBitrate` in ExamMedia and unused `VideoOff` in StudentExamSetup. No new renderer type errors are reported.
- [Per-run measurements and summaries](./glisse-recovery-2026-11-02.json) accompany this report. Raw recordings are saved locally in `/tmp/glisse-recovery-interactions` and `/tmp/glisse-recovery-load`, with a separate downloadable archive.

Local responses are uncompressed, so Lighthouse absolute timings do not represent deployed CDN loading. Three repeats are not statistical certainty. rAF intervals are not GPU presentation counters or field INP; CPU slowdown does not simulate phone GPU limits. Desktop performance, WebKit and actual devices were not benchmarked in this recovery pass. No deployment was performed.
