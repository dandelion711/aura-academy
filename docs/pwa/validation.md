# PWA validation — 3 October 2026

Validated locally against the implementation in this working tree. No production
website, database migration, Edge Function, or push credentials were deployed.

| Check                         | Result                                                                                                                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application tests             | 264 passed                                                                                                                                                                    |
| Push client regression tests  | 7 passed                                                                                                                                                                      |
| Database regression suite     | 483 assertions passed across 13 files, including 31 push assertions                                                                                                           |
| TypeScript                    | `npx tsc --noEmit` passed                                                                                                                                                     |
| Edge Function                 | Deno type check passed; VAPID authorization and payload encryption smoke-tested locally                                                                                       |
| Credential generator          | Valid key lengths, 0600 permissions, and overwrite prevention verified in a temporary directory                                                                               |
| Yandex/Nitro production build | Passed; service worker emitted into `.output/public/sw.js`                                                                                                                    |
| Cloudflare production build   | Passed; service worker emitted into `dist/client/sw.js`                                                                                                                       |
| Production-browser lifecycle  | Android install-event flow, iOS guidance, English/Russian offline recovery, private-cache exclusion, generic push payloads, safe navigation, and user-approved updates passed |
| Changed TypeScript files      | ESLint passed with only three Fast Refresh export warnings                                                                                                                    |
| Repository-wide lint          | Remains blocked by pre-existing errors in unrelated files                                                                                                                     |

Browser tests use Chrome with Android/iPhone viewport and user-agent emulation.
Installation dialogs, incoming push payloads, and OS window-focus privilege are
controlled stand-ins. They do not certify physical iPhone/Android push delivery,
Safari keyboard behavior, CDN response headers, Vault/Cron integration, or hosted
concurrency. Those require the real deployment and device checks in
[PWA activation](../pwa-support.md).

The push implementation has no enabled production public key in this working
session. The UI explains that device notifications are not configured; existing
in-app notifications continue to operate.

## Follow-up fixes — 4 October 2026

- Desktop login at 1722×859, 1280×720 and 1440×640, mobile 390×844 and landscape
  844×390: no decorative horizontal overflow or blank scroll tail; language control
  has a separate area above the mascot. Genuine short-screen content remains scrollable.
- One Settings chooser routes to app/account panels, including the account credential
  form, without a floating settings/install control.
- Secure development registers `/sw.js` with push handlers and no request interception.
  HTTP LAN testing reports the HTTPS requirement instead of unsupported notifications.
- Mocked installed app checks: launch requests no permission, Yes calls permission
  exactly once, allowed permission is reflected in App settings, No dismisses,
  Don’t ask again survives relaunch, other portal workflows show no invitation,
  and offline/reconnect transitions remove and restore the invitation correctly.
  Account and invitation components use distinct keys, with duplicate-key console
  errors included in the regression check.
- Browser auth interception simulates a month-old expired access token on browser
  reopening and expiry on reconnect: saved refresh tokens restore access without a
  password request. Local logout is checked separately from other-device sessions.
- Follow-up validation: 267 application tests and 7 push client tests passed;
  TypeScript, targeted ESLint (no errors), browser experience, auth recovery and
  both production builds passed.
- Physical Safari/macOS and iPhone notification delivery remains unverified. OS
  permission, certificate trust and backend push activation require device/deployment
  configuration; browser mocks do not prove OS delivery or unlimited storage retention.

Run `test:pwa:experience` and `test:auth:browser` against a running Vite server using
`AURA_TEST_URL` when its port differs from 8080. Production worker/update tests use
`test:pwa:browser` after `build:yandex`. All account browser tests intercept backend
traffic and make no live account changes.
