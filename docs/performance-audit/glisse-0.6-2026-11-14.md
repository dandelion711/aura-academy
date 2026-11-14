# Aura: Glisse 0.5.0 → 0.6.0, November 14, 2026

Updated the exact Glisse pin in package.json and package-lock.json to the npm latest version, 0.6.0. The public TypeScript declarations are identical; no Aura component changes were needed. Aura retains its cached optics renderer and worker-failure recovery. Upstream rendering implementation and CSS do change, so API compatibility alone does not establish visual parity.

## Method

Both production builds use Aura commit b9201303e2c2047d4d238cba315edaf6f0b08055 with only the Glisse dependency changed. Built sequentially with `npm run build:yandex`; copied the complete 0.5.0 output before installing 0.6.0. Separate Node servers on localhost ports 4171/4172 served immutable outputs. No other lockfile dependencies changed.

Reused `scripts/compare-glisse-performance.mjs` and `scripts/trace-glisse-update-performance.mjs`: 36 Lighthouse cold-load audits and 24 interaction traces, three repeats each, alternating version order. English locale, synthetic intercepted student data, dismissed install invitation, fresh contexts, service workers bypassed. Lighthouse and interaction runs were sequential. Mobile interactions use a 390×844 viewport, DPR 2 and 4× CPU slowdown; desktop uses 1440×900, DPR 1 and no slowdown. Fallback explicitly removes Worker support. No live backend writes.

Browser: Chrome/156.0.8078.81; Lighthouse: 12.6.1.

## Cold loads

Medians of three. TBT = total blocking time. The range column shows all three TBT samples, so large variance remains visible.

| Device / page | Score 0.5 → 0.6 | LCP ms 0.5 → 0.6 | TBT ms 0.5 → 0.6 | TBT ranges ms 0.5 / 0.6 |
|---|---:|---:|---:|---|
| mobile /login | 61 → 61 | 7058 → 7056 | 91 → 1 | 0–6691 / 0–1 |
| mobile /portal | 43 → 34 | 15748 → 15816 | 672 → 1348 | 633–5652 / 184–2492 |
| mobile /portal?view=performance | 36 → 46 | 15632 → 15733 | 1489 → 576 | 530–4251 / 542–668 |
| desktop /login | 94 → 94 | 1283 → 1284 | 0 → 0 | 0–0 / 0–0 |
| desktop /portal | 80 → 80 | 2964 → 2982 | 68 → 79 | 47–453 / 38–81 |
| desktop /portal?view=performance | 80 → 80 | 3007 → 3013 | 44 → 52 | 43–55 / 45–59 |

## Interactions

Median script CPU time and median of each run’s p95 requestAnimationFrame interval, in milliseconds. Lower is better; frame intervals measure scheduling, not presented GPU frames.

| Device / renderer / action | Script ms 0.5 → 0.6 | Frame p95 ms 0.5 → 0.6 |
|---|---:|---:|
| mobile / worker / menus | 189.4 → 195.2 | 16.8 → 16.8 |
| mobile / worker / widget-roundtrip | 428.3 → 439.6 | 16.8 → 16.8 |
| mobile / fallback / menus | 183.0 → 181.3 | 16.8 → 16.8 |
| mobile / fallback / widget-roundtrip | 415.0 → 417.7 | 16.8 → 16.8 |
| desktop / worker / menus | 39.6 → 42.9 | 16.7 → 16.7 |
| desktop / worker / widget-roundtrip | 103.4 → 111.2 | 16.8 → 16.8 |
| desktop / fallback / menus | 41.0 → 41.8 | 16.7 → 16.8 |
| desktop / fallback / widget-roundtrip | 105.8 → 107.9 | 16.7 → 16.8 |

## Interpretation and limits

Results are mixed. Desktop cold-load scores are unchanged. Mobile overview regresses in the median while Performance improves; blocking-time ranges are wide and overlap. Three repetitions do not establish a statistically reliable general speedup or regression. Consult the interaction table separately from load scores.

Each audited page requests 17,370 more raw JavaScript bytes on 0.6.0. The published ESM package grows from 100,050 to 129,126 raw bytes (25,767 → 34,472 gzip); its stylesheet grows 26,891 → 27,445 raw bytes (6,395 → 6,519 gzip). Package gzip totals are not deployed transfer-size measurements.

Local Node responses are uncompressed; absolute LCP values are not deployed CDN timings. CPU throttling does not emulate phone GPU speed. No physical iPhone, Android device, Safari/WebKit, field INP or live deployment was measured. A passing shared-control matrix does not verify every screen.

## Reproduction

```sh
AURA_COMPARE_OUTPUT=/tmp/aura-glisse-060-loads AURA_COMPARE_DISMISS_INSTALL=1 AURA_COMPARE_SAVE_TRACES=1 node scripts/compare-glisse-performance.mjs
AURA_COMPARE_OUTPUT=/tmp/aura-glisse-060-traces node scripts/trace-glisse-update-performance.mjs
```

Committed JSON contains all 36 load rows, all 24 interaction rows (including frame samples), and summaries. Full HTML, network logs and Chrome traces remain local under the output paths above. Registry verification: https://registry.npmjs.org/glisse/latest.

## Verification

Production builds and TypeScript passed. All 36 audits and 24 interaction traces assert no browser runtime errors. All 605 unit tests passed. Chromium `test-glisse-browser.mjs` passed all nine controls at 1440/390/320px. `test-glisse-menus-browser.mjs` passed at 1440/768/390/320px, classic mode at 1440/320px, notification long-content/error cases, and failed/delayed/offline locale loading. `test-mobile-portal-startup.mjs` passed worker-error, no-worker and no-canvas recovery; its pixel checks matched cached optics at 390/320/768px @2x. These checks cover the named controls and scenarios, not every Aura screen.
