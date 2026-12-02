# Lighthouse CI reports

[Open Lighthouse CI in GitHub Actions](https://github.com/dandelion711/aura-academy/actions/workflows/lighthouse.yml).

Every push audits the live Cloudflare site at `https://aura-academy.uk`. The workflow
can also be started with **Run workflow**. It uses the existing locked `@lhci/cli`
dependency and the existing six role-account secrets.

## Read the combined overview

1. Open the link above and select a run by its commit or date.
2. Read **Audit overview** in the run summary. Its banner and counts show failed,
   warning, and passed checks. Failures and below-target scores appear before
   the complete table of every account, page, and device.
3. Under **Artifacts**, download `lighthouse-overview-…` for the combined
   `summary.md`, `summary.json`, and `scores.csv`.
4. Download `lighthouse-mobile-…` or `lighthouse-desktop-…` for detailed HTML/JSON
   reports. Each archive contains `public/<device>`, `student/<device>`,
   `teacher/<device>`, and `admin/<device>` folders. Open a `.report.html` file
   for the full findings. Each folder's `manifest.json` identifies representative
   reports; its summary/CSV and all individual measurements remain available.

For example, a teacher certificate page with mobile Performance 67 appears as a
**warning** with its 90-point target, even if every other page scores 100. A
missing administrator report appears as **failed**, never as a pass or a zero
hidden inside an average. Account and device scores are not averaged together.

The workflow has four jobs: one tooling verification job, two collection jobs
(mobile and desktop), and an always-run overview job. Each collection job runs
all four profiles sequentially, using a new LHCI browser for each profile. A
failed profile does not stop the remaining profiles. Only the overview publishes
the combined job summary and score-warning annotation; detailed per-profile
summaries stay inside their report archives.

Artifacts are retained for **90 days**. Each workflow run has separate archives;
later pushes do not overwrite earlier runs. Download archives you want to keep
beyond that retention period. There is no separately hosted Lighthouse server.
GitHub Actions runner minutes and artifact storage use the repository's existing
Actions allowance; this does not add a paid Cloudflare service.

## What is audited

The `public` profile audits `/` and `/login` with a signed-out browser.
`/courses`, `/about`, and `/how-it-works` are excluded.
The entry URL `/` redirects signed-out visitors to `/login`; the summary shows
the final page when a redirect occurs.
The `student`, `teacher`, and `admin` profiles each sign in with their own dedicated
account and audit both `/portal` and `/certificates`. The certificate portal is
measured in each role's normal default view: students see their certificates;
teachers and administrators see course progress. Public certificate verification
and individual certificate documents are not part of this navigation audit.

Each of the eight account/page combinations runs three times on both devices:
**48 audits**, summarized as **16 page/device checks**. Lighthouse uses simulated
network and CPU throttling appropriate to the device. Changes in runner/browser
conditions can cause score variation, even without a website change.

Authenticated profiles score Performance, Accessibility, and Best Practices.
SEO is omitted because the learning and certificate portals use `noindex`. The
public profile also scores SEO. Interactions, certificate document generation,
and nested portal views retain their separate app/browser tests.

Before collecting each authenticated URL, a Puppeteer hook uses the real login
form or restores the session from the preceding URL, verifies the profile email,
active status, and expected role, and reloads to confirm session persistence.
The learning portal must have ready dashboard widgets. The certificate portal
must have loaded its academic workspace with no pending or failed data request.
The hook clears HTTP and service worker caches while preserving login storage.
These runs measure returning signed-in sessions, not initial password entry.
An authenticated URL that finishes at a different page fails, even with perfect
scores. No new account or access permission is needed for certificate coverage.

## Provision audit accounts once

Use dedicated accounts rather than staff credentials. The setup command uses Supabase's
server-only Auth admin API to create confirmed accounts and explicitly
activate their `profiles` roles. This setup does not seed courses or enrollments;
student and teacher accounts initially measure their empty dashboards. The admin
account sees the live administrator workspace under the normal access rules.

Make the project's Supabase server key available locally as
`SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`), then run:

```sh
LHCI_EMAIL_DOMAIN=aura-academy.uk npm run lighthouse:provision
```

The command reads the project URL from `.env.local` (or `SUPABASE_URL`), creates
`lighthouse-student`, `lighthouse-teacher`, and `lighthouse-admin` accounts at that
domain with independent random passwords, and writes six values to the ignored
`.env.lighthouse.local` file with mode `0600`. It never prints passwords, stores
the server key, resets existing accounts, or overwrites an existing credentials
file. If provisioning fails, it rolls back only the accounts it just created.

Upload the six generated values to this repository's **Settings → Secrets and
variables → Actions**, or use an authenticated GitHub CLI:

```sh
gh secret set --repo dandelion711/aura-academy --env-file .env.lighthouse.local
```

| Profile | Email secret         | Password secret         |
| ------- | -------------------- | ----------------------- |
| student | `LHCI_STUDENT_EMAIL` | `LHCI_STUDENT_PASSWORD` |
| teacher | `LHCI_TEACHER_EMAIL` | `LHCI_TEACHER_PASSWORD` |
| admin   | `LHCI_ADMIN_EMAIL`   | `LHCI_ADMIN_PASSWORD`   |

The server key is needed only for this one-time local provisioning command; CI
receives the three role pairs. The suite passes only the current role's pair to each collector subprocess. Missing credentials fail that profile with an actionable
summary; the other profiles continue and the overview marks the missing coverage.
Portal HTML reports include dashboard screenshots and page details; their
artifacts follow the repository's normal Actions access permissions.

### Limited read-only protection

Accounts marked with server-managed `app_metadata.lighthouse_audit = true` receive
HTTP 403 when attempting account creation/updates/deletion (`manage-user`), course
apply/draft/erase operations (`course-platform`), login-link creation/revocation
(`student-login-link`), or test push sends (`web-push-test`). The flag is read from
the user verified by Supabase Auth, not request fields or editable user metadata.
The administrator audit account receives the same restrictions.

Dashboard loads, permitted student searches, pure course previews, login-link
inspection/redemption, and PWA session handoff remain available. The UI and read
queries remain the same so page-load audits stay representative.

This is **not complete read-only enforcement**: direct database/RPC writes,
Storage uploads, and the account's own Auth settings still follow their existing
permissions. These guards protect only the four named Edge Functions. Run
`npm run test:lighthouse:read-only` for the mutation-denial and read/session
regression checks.

## Match reports to deployments

On a push to `main`, each device job waits up to 15 minutes for `/build-info.json` to
identify the pushed commit. Cloudflare automatically supplies
`WORKERS_CI_COMMIT_SHA` during its build; the Vite build emits this public commit
marker with `Cache-Control: no-store`. No additional secrets or Cloudflare API
tokens are needed. A marker identifies a build; it does not certify app behavior.

If Cloudflare fails or the pushed commit never becomes live (for example, a later
push supersedes it), the jobs still collect the current production reports for
diagnosis, clearly mark the release mismatch, and fail the Lighthouse check.
The trigger commit and observed production commit are saved separately. The device suite
waits once, then rechecks the deployment before each subsequent profile. A release
change during collection also fails the audit. The overview additionally rejects different
production commits across profiles or devices, so it cannot label mixed releases as verified.
When failed jobs are rerun, the overview selects the newest artifact for each device
and retains a successful other-device artifact from an earlier attempt; it never
merges overlapping attempts or replaces a failed newest report with old good scores.

Pushes to `main` trigger the audit automatically, and newer pushes cancel any superseded
in-progress production audit via workflow concurrency so two runs never collide on the same
deployment or audit accounts. Manual runs (**Run workflow**) audit **current production** on
demand and record both the triggering ref and the observed live commit. When a profile hits a
transient collection failure on a verified unchanged release, the device suite automatically
retries that profile once before marking it failed.

## Score targets

| Category       | Warning below |
| -------------- | ------------: |
| Performance    |            90 |
| Accessibility  |            95 |
| Best Practices |            95 |
| SEO            |            90 |

Low scores produce visible warnings and remain in the reports. They do not block
Cloudflare deployment. Collection/export errors, incomplete reports, unsuccessful
page responses, or an unverified production release fail the Lighthouse job.
Artifacts are uploaded even when the audit fails, if any diagnostics were created.

Change URLs, run count, or score thresholds in `lighthouserc.cjs`.

## Run locally

Install dependencies and Google Chrome, then run:

```sh
npm ci
npm run lighthouse:mobile
npm run lighthouse:desktop
```

To collect all accounts for a device and build the combined overview locally,
load the existing three role credential pairs and set `CHROME_PATH`, then run:

```sh
set -a
. ./.env.lighthouse.local
set +a
LHCI_DEVICE=mobile node scripts/lighthouse/suite.mjs
LHCI_DEVICE=desktop node scripts/lighthouse/suite.mjs
node scripts/lighthouse/overview.mjs
```

Each suite replaces its own device's profile reports. The overview expects both
devices and writes `lighthouse-overview/summary.md`, `summary.json`, and `scores.csv`.
Missing coverage fails the overview. Single-profile commands below remain useful
for diagnosis; they do not claim full-suite coverage.

Reports are written to `lighthouse-reports/<profile>/<device>`, which Git ignores.
A local invocation replaces only that profile/device's reports. Public runs
detect Chrome automatically. Authenticated runs require `CHROME_PATH` to point
to installed Chrome; the workflow sets this automatically. Puppeteer uses that
installation and does not download another browser during `npm ci`.

For a quick run or a locally served production build:

```sh
LHCI_RUNS=1 npm run lighthouse:mobile
LIGHTHOUSE_BASE_URL=http://localhost:8787 npm run lighthouse:desktop
```

The local target must serve its generated `build-info.json`. Run
`npm run test:lighthouse` to verify deployment matching, profile configuration,
account provisioning, and report handling.

For a signed-in local run, load the generated credentials into the environment
and select a profile (substitute `TEACHER`/`teacher` or `ADMIN`/`admin` as needed):

```sh
set -a
. ./.env.lighthouse.local
set +a
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  LHCI_PROFILE=student LHCI_EMAIL="$LHCI_STUDENT_EMAIL" \
  LHCI_PASSWORD="$LHCI_STUDENT_PASSWORD" npm run lighthouse:desktop
```

Run the real Chrome login and two-page Lighthouse collection integration test against
local synthetic learning and certificate portals (no live credentials or backend required):

```sh
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npm run test:lighthouse:browser
```

## References

- [Lighthouse CI configuration](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)
- [Cloudflare build variables](https://developers.cloudflare.com/workers/ci-cd/builds/build-environment/)
- [GitHub artifact retention](https://github.com/actions/upload-artifact#retention-period)
