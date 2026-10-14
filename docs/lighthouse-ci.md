# Lighthouse CI reports

[Open Lighthouse CI in GitHub Actions](https://github.com/dandelion711/aura-academy/actions/workflows/lighthouse.yml).

Every push starts mobile and desktop Lighthouse CI jobs against the live Cloudflare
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

Both device profiles audit `/`, `/courses`, `/about`, `/how-it-works`, and `/login`.
The entry URL `/` redirects signed-out visitors to `/login`; the summary shows
the final page when a redirect occurs.
Each runs three times, for 30 audits per push. Lighthouse uses simulated network
and CPU throttling appropriate to the device. Changes in runner/browser conditions
can cause score variation, even without a website change.

The workflow audits signed-out pages without school account credentials. Private
student, teacher, certificate, and administrator screens are not authenticated by
this workflow. The existing app/browser tests cover those separate workflows.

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

Reports are written to `lighthouse-reports/mobile` and
`lighthouse-reports/desktop`, which Git ignores. A local invocation replaces only
that device's local reports. Set `CHROME_PATH` if Chrome is not detected automatically.

For a quick run or a locally served production build:

```sh
LHCI_RUNS=1 npm run lighthouse:mobile
LIGHTHOUSE_BASE_URL=http://localhost:8787 npm run lighthouse:desktop
```

The local target must serve its generated `build-info.json`. Run
`npm run test:lighthouse` to verify deployment matching and report handling.

## References

- [Lighthouse CI configuration](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)
- [Cloudflare build variables](https://developers.cloudflare.com/workers/ci-cd/builds/build-environment/)
- [GitHub artifact retention](https://github.com/actions/upload-artifact#retention-period)
