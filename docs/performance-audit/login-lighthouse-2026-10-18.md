# Login Lighthouse inspection — 18 October 2026

The latest production Lighthouse run reports **67 mobile / 97 desktop** for
`/login`. The mobile score is lost entirely to delayed visual rendering; its
blocking-time and layout-stability metrics receive full credit. Visiting `/`
adds session restoration and client navigation, and scores **57 mobile / 96
desktop**.

Evidence: [Lighthouse CI run 39121630501](https://github.com/dandelion711/aura-academy/actions/runs/39121630501),
commit `d20bfa346416d0b2010af70570654d3d9cb0d027`. Its deployment verification
matched. Public mobile and desktop ZIP artifacts were downloaded through Safari
and all six reports in each artifact were inspected. No app code, audit settings,
credentials, or production data were changed.

## What costs the points

The representative 67-point report is `login-2026_10_18_11_04_48.report.json`.

| Metric | Measurement | Points lost from 100 |
| --- | ---: | ---: |
| First Contentful Paint | 3.63 s | 6.9 |
| Largest Contentful Paint | 6.11 s | 22.0 |
| Speed Index | 5.36 s | 4.3 |
| Total Blocking Time | 35 ms | 0 |
| Cumulative Layout Shift | 0 | 0 |

The weighted total is 66.8, rounded to 67. The three direct-login mobile runs
score 66, 67, and 76; their LCP values are 6.19, 6.11, and 4.50 seconds.
Desktop direct-login runs all score 97.

The LCP element in every mobile report is `.pwa-login-mascot`. In the
representative report it is a 14,388-byte WebP, discoverable in the initial HTML,
preloaded, and marked `fetchpriority="high"`. All discovery checks pass.
The simulated LCP breakdown attributes about 5.16 s (84%) to render delay,
versus 0.26 s to image download. Further image compression is unlikely to
address the main delay. The unthrottled observed load is also informative: the
image completes at approximately 382 ms, while first paint and LCP occur at
2,468 ms. The newer LCP phases insight reports approximately 2,085 ms of
observed render delay. These observed values and the simulated values are
different measurements and must not be combined.

## Concrete loading costs in the code

- `src/routes/login.tsx:3` imports `usePortalI18n`. That imports
  `portal-messages.ts`, whose first two lines eagerly import both full portal
  language catalogs. The deployed translation chunk is 322,412 bytes before
  compression, transferring 69,616 bytes including response overhead. A small
  login page therefore loads the portal's translation inventory.
- `src/routes/__root.tsx:131` installs shared authentication, PWA, localization,
  toast, and surface-effect infrastructure on every route. The shared entry
  script is 673,264 bytes before compression and transfers about 204 KiB.
  Lighthouse estimates 105 KiB of unused entry JavaScript and approximately
  790 ms of potential LCP improvement. That estimate is an opportunity, not a
  measured result of a change.
- The representative page transfers 628,071 bytes (613 KiB): about 334 KiB of
  JavaScript across 16 requests, 114 KiB of fonts, 98 KiB of miscellaneous
  resources, 33 KiB of images, 24 KiB of CSS, and 10 KiB of HTML. The complete
  app stylesheet and both Latin fonts load on login. The CSS audit estimates
  zero overall savings from simply eliminating its render-blocking request;
  this report does not establish CSS splitting as the main fix.
- `src/context/PwaProvider.tsx:147` fetches the push public key even for a
  signed-out visitor. CI records its cross-origin RPC and preflight. Lighthouse
  estimates 300 ms from preconnecting to that origin. Deferring unnecessary
  signed-out push setup is a candidate to investigate, not a confirmed cause
  of the first-paint stall.
- `src/routes/index.tsx:11` renders `PortalStartup`, waits for `useAuth()` to
  finish loading, and then navigates to login. The final login image is not in
  the entry route's initial HTML. Mobile `/` runs have 400–1,020 ms of TBT,
  compared with 35–44 ms on direct login. Changes to entry routing must retain
  installed-app/session recovery and correct signed-in routing.

## What remains uncertain

Two additional CLI mobile audits of the same production assets scored **90 and
91**, with LCP **3.11 and 3.03 s** and TBT **6 and 0 ms**. Both used Lighthouse
12.6.1, Chrome 155, and the default simulated mobile profile, matching the CI
versions and profile. Local runs use macOS and a different machine/network;
they do not replace the CI result. The first local run saved a trace and
DevTools log under `/tmp/aura-login-fresh.report-*`.

This variation means the entire CI delay cannot responsibly be assigned to
bundle size, authentication, or an animation. The direct login component
renders its form while authentication restores; it does not use the entry
route's startup overlay, and its mascot has no entrance animation. CI reports
also find no non-composited animations. Explaining the additional approximately
two-second observed pre-paint wait requires a trace from the slow CI run, which
the uploaded artifacts do not contain.

## Recommended order

1. Save trace and DevTools-log assets for slow CI collections and compare a slow
   and fast direct-login run, retaining current throttling and score targets.
2. Separate the small login translation needs from the full portal catalogs,
   then reduce/defer shared runtime work that login does not need. Measure the
   effects with the existing production audit.
3. Investigate delivering the signed-out entry destination without waiting for
   a full client startup, preserving session and PWA restoration behavior.
4. Consider deferring push setup and unnecessary font/icon requests after the
   primary improvements. Do not expect these alone to explain a 33-point loss.

Scoring and interpretation follow Google's
[performance scoring documentation](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)
and [LCP optimization guidance](https://web.dev/articles/optimize-lcp).
