# Glisse 0.4.3 → 0.5.0 performance comparison

## Results

**The update is not an overall performance improvement.** Normal worker-backed menus keep similar frame timing, but the mobile performance page has higher blocking time and a lower median score. The upstream fallback has worse frame intervals, despite spending less time executing menu JavaScript.

### Cold loading

Numbers are medians of three runs; parentheses show the score range. FCP and LCP are simulated Lighthouse milliseconds on the local uncompressed server.

| Page                       | Device  | Performance before → after (range) | FCP ms before → after | LCP ms before → after | TBT ms before → after |
| -------------------------- | ------- | ---------------------------------- | --------------------: | --------------------: | --------------------: |
| `/login`                   | mobile  | 61 (61–61) → 61 (61–61)            |           6153 → 6153 |           7053 → 7053 |                 0 → 0 |
| `/portal`                  | mobile  | 51 (50–52) → 52 (49–52)            |           5253 → 5253 |         15376 → 15520 |             334 → 307 |
| `/portal?view=performance` | mobile  | 52 (50–55) → 48 (45–49)            |           5253 → 5253 |         17828 → 17979 |             373 → 501 |
| `/login`                   | desktop | 94 (94–94) → 94 (94–94)            |           1162 → 1162 |           1288 → 1284 |                 0 → 0 |
| `/portal`                  | desktop | 80 (80–81) → 80 (77–80)            |             963 → 963 |           2826 → 2867 |               29 → 78 |
| `/portal?view=performance` | desktop | 78 (78–79) → 79 (79–81)            |             963 → 963 |           3239 → 3278 |                5 → 48 |

The mobile performance page's TBT changes from 373 to 501 ms (+34.3%). Individual runs were 224–401 ms before and 479–590 ms after. These ranges do not overlap in this sample, strengthening the regression signal; three runs still do not establish statistical certainty. Median script evaluation in Lighthouse's main-thread breakdown rises from 838 to 1,187 ms; parsing/compilation stays about 11 ms. This narrows the observed cost to runtime work, but does not isolate a single function as its cause.

Cumulative layout shift stayed below 0.002 in every run. Accessibility and best-practice scores did not regress for any page/device pair. The scores above are local comparison results, not production scores.

### Interaction traces

All values below are medians of three runs. Menu measurements include one open/close cycle each for language, notifications, and account. The frame column is the median of each run’s 95th-percentile rAF interval; smaller is better.

| Device / renderer  | Startup blocking ms before → after | Menu JS ms before → after | Menu frame p95 ms before → after | Intervals over 33.4 ms before → after | Homework roundtrip JS ms before → after |
| ------------------ | ---------------------------------: | ------------------------: | -------------------------------: | ------------------------------------: | --------------------------------------: |
| mobile / worker    |                          135 → 137 |                 176 → 174 |                      16.8 → 16.8 |                                 1 → 1 |                               406 → 450 |
| mobile / fallback  |                         873 → 1110 |               1612 → 1243 |                     66.6 → 116.7 |                               13 → 47 |                               463 → 517 |
| desktop / worker   |                             7 → 17 |                   37 → 40 |                      16.8 → 16.7 |                                 0 → 0 |                               104 → 113 |
| desktop / fallback |                            44 → 67 |                 627 → 373 |                      16.8 → 50.1 |                                0 → 48 |                               226 → 213 |

Normal worker menus keep a roughly 16.7–16.8 ms p95 frame interval. Mobile Homework roundtrip JavaScript rises by about 44 ms, while its p95 frame interval remains about 16.8 ms.

Fallback menu JS decreases on both viewports, but that does not translate into smoother motion. On mobile, menu p95 intervals increase from 66.6 to 116.7 ms; on desktop, from 16.8 to 50.1 ms. Mobile fallback menu layout time rises from about 74 to 116 ms in Chrome’s metrics; trace-marked PrePaint work rises from about 59 to 125 ms. Desktop aggregate CPU, raster and GPU task times decrease even as frame intervals worsen. Aggregate task totals alone therefore do not explain the stalls or prove a GPU bottleneck. A real-device rendering profile is still needed to isolate that cause.

Fallback panels use the changed 0.5.0 renderer. Normal large panels retain the existing worker renderer, whose production file is byte-identical in both builds. The results support preserving that worker path; they do not justify replacing it with upstream Glass for all panels.

### Bundle cost

Every audited route requests **13,401 additional uncompressed JavaScript bytes**. Across all emitted JavaScript assets, the update adds **13,401 raw bytes** and **4,153 computed gzip bytes** (about 4.1 KiB gzip). This is an emitted-build total, not a measured compressed transfer on localhost.

The worker remains `glass-panel.worker-DupgKddw.js`, 2,403 bytes, SHA-256 `59ae078df526ed7ba0579d1aea37923d27cc269e6b804dca598b916334e37ff6` in both builds.

### Evidence and validation

- Machine-readable medians, per-run values, ranges, build sizes, and trace breakdowns: [glisse-update-2026-11-01.json](./glisse-update-2026-11-01.json).
- 36 Lighthouse HTML reports, 36 load traces and network logs, and 24 interaction traces are retained in `/tmp/aura-glisse-update-performance-2026-11-01/`.
- The archive `glisse-update-performance-traces-2026-11-01.tar.gz` contains those recordings and manifests, excluding build directories and environment files.
- Browser: Chrome/156.0.8078.76; Lighthouse: 12.6.1; Node: v25.9.0.
- Every audit verified its final route; student audits also verified the synthetic workspace and data. Interaction traces verified the expected renderer mode, completed interactions, and no page runtime errors.
- Changed-harness lint, formatting and whitespace checks pass. The production snapshots built successfully. This task does not change application code or claim every screen is verified.

## Scope and method

Compared the exact pre-update commit `6dbcbdf` (Glisse 0.4.3) with update
commit `5aaad88` (Glisse 0.5.0). This measures the shipped update, including
Aura's retained 0.4.3 worker optics; it is not a comparison in which every
surface uses Glisse's new renderer.

Both commits were archived into separate temporary directories, with separate
Glisse package copies and Nitro caches. Other installed dependencies were
shared at identical versions. Production Node builds were created sequentially
with `npm run build:yandex`, then served on localhost ports 4171 and 4172.
The built 0.5.0 assets contain the new lens settings; the baseline assets do not.

All browser requests to the application backend were intercepted with the same
synthetic student fixture. English was explicitly selected, the install
invitation was dismissed identically, and service-worker interception was
bypassed. Each run used a fresh browser context. Version order alternated
before/after, after/before, before/after. Interaction recording and Lighthouse
auditing ran sequentially, so those two workloads did not compete for CPU.

- Loading: three runs per version, page, and device, for 36 Lighthouse audits.
  Pages were `/login`, `/portal`, and `/portal?view=performance`. Lighthouse's
  standard mobile and desktop configurations were used.
- Interaction: three runs per version, viewport, and renderer mode, for 24
  Chrome traces. Mobile was 390×844 at 2x density with 4x CPU slowdown;
  desktop was 1440×900 at 1x density without CPU slowdown.
- Each interaction trace includes cold overview startup, language/notification/
  account menu open-and-close cycles, and opening Homework and returning to
  Overview. The Homework card's route is `view=assignments`.
- Normal mode retains Worker support. Fallback mode deliberately removes
  Worker support to exercise upstream Glass instead of Aura's worker renderer.

The comparison harness now optionally saves Lighthouse's raw Chrome trace and
network log. A new interaction harness records trace marks, long tasks, frame
intervals, and JavaScript/layout/style work. No application behavior was changed
for this measurement.

## Interpretation limits

Local Node responses are uncompressed. Lighthouse's absolute load times and
scores are not deployed-CDN measurements. Reported gzip sizes are computed
separately and do not describe localhost transfer compression.

Interaction JavaScript time comes from Chrome's cumulative performance metrics.
Startup blocking is the sum of `max(task duration − 50ms, 0)` for observed
startup long tasks; it is not Lighthouse TBT. Frame intervals come from
`requestAnimationFrame` callbacks, not a GPU presentation counter or a field INP
measurement. Segment wall times include scripted settling waits and should not
be interpreted as input latency.

Three repetitions show direction and variability, not statistical significance.
CPU slowdown does not emulate a phone's GPU or thermal limits. These
results do not establish real-device, Safari/WebKit, installed-PWA, or backend
performance, and cover only the pages and interactions listed above.

## Reproduction

Serve the two isolated production builds on ports 4171 and 4172, then run the
following sequentially from the current repository with `.env.local` available
for backend request interception:

```sh
AURA_COMPARE_OUTPUT=/tmp/glisse-interactions AURA_COMPARE_RUNS=3 \
  node scripts/trace-glisse-update-performance.mjs

AURA_COMPARE_OUTPUT=/tmp/glisse-loading AURA_COMPARE_RUNS=3 \
  AURA_COMPARE_LOCALE=en AURA_COMPARE_SAVE_TRACES=1 \
  AURA_COMPARE_DISMISS_INSTALL=1 node scripts/compare-glisse-performance.mjs
```

Override `AURA_BEFORE_URL` and `AURA_AFTER_URL` when using other ports.
Load any `*.trace.json` in Chrome DevTools' Performance panel. Lighthouse HTML
reports and `*.devtoolslog.json` accompany each cold-load recording.
