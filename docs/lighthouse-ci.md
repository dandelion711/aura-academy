# Lighthouse CI reports

[Open Lighthouse CI in GitHub Actions](https://github.com/dandelion711/aura-academy/actions/workflows/lighthouse.yml).

Every push starts mobile and desktop Lighthouse CI jobs for each audit profile against the live Cloudflare
site at `https://aura-academy.uk`. The workflow can also be started with **Run workflow**
from GitHub Actions. It uses the existing locked `@lhci/cli` dependency.

## Read a report

1. Open the link above and select a run by its commit or date.
2. The run summary shows **Performance, Accessibility, Best Practices, and SEO**
   for each page and device. Scores are the median of three audits per page.
3. Under **Artifacts**, download the mobile or desktop Lighthouse archive.
4. Extract it and open a `.report.html` file in a browser for the full Lighthouse
   findings. `manifest.json` identifies the representative report for each page.
   `summary.json`, `summary.md`, and `scores.csv` provide the median scores;
   the individual report JSON files preserve every measurement.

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
account and audit `/portal`. Each profile runs on mobile and desktop in a separate
job, with a separate browser and artifact. Each URL runs three times: 30 audits
across eight jobs per push. Lighthouse uses simulated network
and CPU throttling appropriate to the device. Changes in runner/browser conditions
can cause score variation, even without a website change.

Portal profiles score Performance, Accessibility, and Best Practices. SEO is
omitted because private portal pages intentionally use `noindex`. The public
profile also scores SEO. These are dashboard navigation audits; nested portal
views, certificate screens, and interactions remain covered by app/browser tests.

Before collection, a Puppeteer script uses the real email/password login form,
checks the profile's email, active status, and expected database role, waits for
the dashboard widgets, and reloads to confirm session restoration. Browser
storage is preserved so Lighthouse keeps the session. The hook clears HTTP and
service worker caches after setup; these runs measure a returning signed-in
session, not the initial sign-in flow. A portal report that redirects to another
page fails the job even if the destination login page has perfect scores.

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
receives only the email/password pair for its own profile. Missing secrets fail
the portal job with an actionable summary, while public audits still run.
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

On a push to `main`, the jobs wait up to 15 minutes for `/build-info.json` to
identify the pushed commit. Cloudflare automatically supplies
`WORKERS_CI_COMMIT_SHA` during its build; the Vite build emits this public commit
marker with `Cache-Control: no-store`. No additional secrets or Cloudflare API
tokens are needed. A marker identifies a build; it does not certify app behavior.

If Cloudflare fails or the pushed commit never becomes live (for example, a later
push supersedes it), the jobs still collect the current production reports for
diagnosis, clearly mark the release mismatch, and fail the Lighthouse check.
The trigger commit and observed production commit are saved separately. A release
change during collection also fails the audit to avoid treating mixed scores as
one verified release.

Pushes to other branches or tags and manual runs audit **current production**;
they do not claim those branches were deployed. Their summary records both the
triggering ref and the observed live commit. No runs are cancelled automatically
when another push arrives.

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

Run the real Chrome login and Lighthouse collection integration test against a
local synthetic portal (no live credentials or backend required):

```sh
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npm run test:lighthouse:browser
```

## References

- [Lighthouse CI configuration](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)
- [Cloudflare build variables](https://developers.cloudflare.com/workers/ci-cd/builds/build-environment/)
- [GitHub artifact retention](https://github.com/actions/upload-artifact#retention-period)
