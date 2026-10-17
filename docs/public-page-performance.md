# Public page performance

## Changes

- Responsive WebP versions of the original logo and sign-in mascot retain the artwork, transparency, and layout. Explicit image dimensions reserve space before decoding; the sign-in mascot has high fetch priority.
- Shared document titles and offline notices use a small, tested translation table. Public pages no longer import the full bilingual portal catalogs to display metadata.
- App dialogs load when an account or an app setting needs them. Offline feedback stays in the initial bundle so losing the connection never requires another download.
- Guide URL validation uses a small article index instead of importing the handbook and every form definition. A test checks that the index matches all published articles.
- Inter and Fraunces font preloads remove the stylesheet-to-font discovery delay.
- The entry page restores the existing account and navigates directly to sign-in or the portal, avoiding an intermediate portal visit for signed-out visitors. Account retry and installed-app restoration still use the existing authentication provider.

No Lighthouse thresholds, throttling settings, page content, or features were removed.

## Measurements

The [GitHub Actions run for `94e0819`](https://github.com/dandelion711/aura-academy/actions/runs/38908908832)
reported mobile median performance scores of **67 / 77 / 71 / 74 / 66** for the
entry page, Courses, About, How It Works, and Sign In. Desktop scores were
**94 / 92 / 98 / 98 / 94**.

The following comparison uses local Cloudflare production builds, Lighthouse
12.6.1, and the default mobile profile. Each cell is the median of three runs.
The baseline includes the pre-existing local startup changes; the same startup
changes are present in the optimized build. These local scores are a comparison,
not a prediction of GitHub runner scores or a deployed-release verification.

| Page            | Performance before | After | LCP before |  After | Download before |   After |
| --------------- | -----------------: | ----: | ---------: | -----: | --------------: | ------: |
| `/` → `/login`  |                 72 |    78 |     5.98 s | 5.08 s |         993 KiB | 604 KiB |
| `/courses`      |                 78 |    87 |     4.07 s | 3.39 s |         708 KiB | 503 KiB |
| `/about`        |                 76 |    85 |     4.30 s | 3.55 s |         719 KiB | 514 KiB |
| `/how-it-works` |                 79 |    87 |     4.07 s | 3.40 s |         708 KiB | 503 KiB |
| `/login`        |                 72 |    81 |     4.97 s | 4.02 s |         983 KiB | 597 KiB |

Three subsequent desktop runs per page produced median scores of **98 / 100 /
100 / 100 / 99** in the same page order.

The shared entry JavaScript decreased from **1,133 KB to 667 KB** before
compression, and **323 KB to 201 KB** with gzip. The original mascot was 276 KB;
its responsive versions are 14 KB and 31 KB. Logo variants range from 7 KB to
68 KB, compared with the original 127 KB. The original source images remain in
the repository.

Mobile scores remain below the configured 90-point target. The entry page still
waits for account restoration and client navigation before rendering sign-in;
that work and the shared authentication runtime remain visible in the audit.
Production scores must be confirmed by the existing Lighthouse workflow after
deployment.

## Verification

- Production build, TypeScript, and targeted ESLint checks passed.
- All 475 application unit tests and 12 Lighthouse tooling tests passed.
- `test:performance:public` checks public loading dependencies, responsive images,
  font preloads, offline notices, direct entry navigation, all three preview
  accounts, localization, app settings, and guide article validation.
- The existing sign-in layout test passed at six sizes from 360 to 1920 pixels,
  covering sign-in links as well as the password sign-in page.
- The existing authentication browser test reaches sign-in, profile restoration,
  token renewal, and reconnect checks, then fails its logout-count assertion at
  `scripts/test-auth-browser.mjs:175`. The same failure was reproduced against
  the untouched baseline build.

Run the loading regression test against a running production build:

```sh
AURA_TEST_URL=http://localhost:8787 npm run test:performance:public
```

Like the existing browser scripts, it accepts `AURA_PLAYWRIGHT_PATH` and
`AURA_CHROME_PATH` when those dependencies are outside the project. Backend
responses are intercepted; the test does not modify live accounts.

Use the [Lighthouse CI instructions](lighthouse-ci.md) to collect mobile and
desktop reports against the deployed release or a local production build.
