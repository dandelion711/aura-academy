# Login performance improvements — 18 October 2026

The login route now loads a small bilingual login catalog instead of the full
portal and marketing catalogs. Locale preference lives in a lightweight shared
provider; marketing pages retain the existing `useI18n()` API and load their
catalog when needed. Locale-only portal/PWA consumers use `useLocale()`.

Login's error renderer uses the same small catalog. Known authentication errors,
profile/session recovery explanations, existing English/Russian wording, and
expandable technical diagnostics remain available without downloading another
chunk, including while offline. Tests check the copied messages against the
portal catalog and require coverage for login labels and role descriptions.

PWA push-key discovery now waits for a restored, signed-in, non-preview account.
Signed-out and preview sessions still clean up old push subscriptions without
waiting for configuration. The missing-key browser fixture removes the compiled
public key, asserts zero discovery requests on login, and verifies one successful
discovery after synthetic sign-in.

Session restoration, entry-route navigation, login layout/artwork, startup
animation, notification permission prompts, audit throttling, and score targets
were preserved.

## Initial JavaScript

These are the login document's module-preloaded scripts from production Node
builds, including their complete shared entry. Sizes below use bytes / 1,000;
gzip is computed independently per script.

| Measurement | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Preloaded JavaScript files | 15 | 12 | 3 requests |
| JavaScript before compression | 1,121.0 KB | 772.3 KB | 31.1% |
| JavaScript with gzip | 322.7 KB | 236.6 KB | 26.7% |

## Local mobile Lighthouse comparison

Three runs per build, alternating baseline and optimized builds on the same
machine after the browser suites completed, produced these medians. All three
baseline runs scored 81; all three optimized runs scored 87.

| Metric | Before | After |
| --- | ---: | ---: |
| Performance | 81 | 87 |
| First Contentful Paint | 3.16 s | 2.56 s |
| Largest Contentful Paint | 4.01 s | 3.48 s |
| Speed Index | 3.16 s | 2.56 s |
| Total Blocking Time | 0 ms | 0 ms |
| Cumulative Layout Shift | 0 | 0 |
| Total download | 595.5 KiB | 509.9 KiB |

Both variants used the same standalone Node adapter behind identical local gzip
proxies (including HTML/CSS/JavaScript compression), Lighthouse 12.6.1, Chrome
155, and the default simulated mobile profile. The baseline is an untouched
production build from `d20bfa3`; the optimized build contains the working changes.
Reports and the aggregate JSON are under `/tmp/aura-login-final-comparison/`.
These conditions make a useful controlled comparison, but differ from Cloudflare
and GitHub Actions. This is not a claim that production's 67-point score became
87 or that the previously observed extra CI render delay has been resolved.

## Verification

- Node and Cloudflare production builds pass.
- TypeScript passes; targeted ESLint has no errors. Existing Fast Refresh
  warnings remain for modules exporting both a provider and a hook; the extracted
  locale provider follows the same pattern.
- All 516 application unit tests pass, including the new catalog and error
  parity checks. The additional wrapped-error parity case passes as well.
- Public-loading browser checks cover marketing pages, both login locales,
  persisted language switching, localized rejected credentials, offline error
  diagnostics, absence of portal/marketing catalog and notification discovery
  requests, all three restored preview roles, settings, and handbook navigation.
- The six-size login/link layout check passes, from 360 to 1920 pixels.
- Real-SDK session recovery passes with synthetic expired credentials and no
  password login or repeated one-time-link redemption.
- The full PWA experience suite passes, including the missing-key discovery
  fixture, installation guidance, notification opt-in, and settings.

`trail check` reports seven lexical matches in the two synthetic browser tests.
They are false positives: those tests deliberately measure signed-out login,
wait for hydration only in the test runner, and supply fake Auth/RPC responses.
They add no production login wait or permission change. The error-loading match
also points at a negative check that rejects portal/marketing catalog downloads;
the implementation eagerly includes the small login error renderer. These
assertions should remain. Include this explanation if committing or opening a PR.

The earlier production diagnosis and its environment-variation caveat are in
[the inspection report](login-lighthouse-2026-10-18.md). Local build measurements
are comparisons, not verification of a deployed release or predictions of CI
scores. The existing workflow must measure the deployed change.
