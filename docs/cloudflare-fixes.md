# Cloudflare fixes: quick guide

Worker: **aura-academy** · Production branch: **main**

[Open Cloudflare](https://dash.cloudflare.com/550cda92f34c663ffbf48befc92fcba0/workers/services/view/aura-academy/production) · [Open the live login page](https://aura-academy.yaroslav-dolzhenkov.workers.dev/login)

## 1. Find the first error

Open the Worker in Cloudflare and inspect its latest build log. Check the commit being built. A failed build can leave the previous version online, so a working page does not prove the latest deployment succeeded.

| What you see | What to check |
| --- | --- |
| `lockfile had changes, but lockfile is frozen` | Update `bun.lock` using the steps below. |
| Worker name mismatch | `wrangler.jsonc` must contain `"name": "aura-academy"`. |
| Error during `vite build` | Run `npm run build` locally and fix the first reported error. |
| “Live login is not configured yet” | Check the build variables described in [the README](../README.md#deploy-to-cloudflare-workers), then rebuild. |
| Build succeeds but changes are missing | Check the active production deployment and commit, then reload the page. |
| Page returns a server error | Inspect Worker logs; optionally run `npx wrangler tail aura-academy` and reproduce the error. |

## 2. Repeat our usual fix: update bun.lock

This fixed the failures on September 16, September 30, and October 5, 2026. Dependencies were added to `package.json` without updating `bun.lock`. Cloudflare refused to install them because its lockfile was frozen.

Run these commands from the project folder. Bun **1.2.15** reproduced our previous failures; if a future Cloudflare build uses another version, substitute the version shown in that build log.

```sh
cd /Users/aroslavdolzenkov/Downloads/aura-university-sol
npx --yes bun@1.2.15 install --lockfile-only
npx --yes bun@1.2.15 install --frozen-lockfile
npm run build
npx wrangler deploy --keep-vars --dry-run
```

Stop if any command fails. The dry run checks deployment packaging; it does not publish the website. Regenerating the lockfile is supported by [Bun's documentation](https://bun.sh/docs/pm/lockfile).

Review and push the fix once the checks pass:

```sh
git status --short
git diff -- bun.lock
git diff --check
git add bun.lock
git commit -m "Fix Cloudflare Bun lockfile"
git push origin main
```

These push instructions assume you are on `main`. Include `package.json` too if your fix changed dependencies. Stage only files belonging to the fix.

## 3. Confirm it actually deployed

1. Wait for **Workers Builds: aura-academy** to succeed on the pushed GitHub commit.
2. In Cloudflare, confirm the new version is the active production deployment.
3. Open the live login page and check the changed feature. HTTP 200 alone does not verify login or other app behavior.

If no build starts, check the connected repository, production branch, and build triggers. See [Cloudflare Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) and [build image/version settings](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/).

## Prevent the same failure

Whenever dependencies change, update and commit `bun.lock` alongside `package.json`. An npm install updates `package-lock.json`; it does not update `bun.lock`. Keep both lockfiles synchronized while the project uses both package managers.

For a future Codex fix, ask: “Read docs/cloudflare-fixes.md, inspect the latest Cloudflare build error, apply the matching fix, and verify the active production deployment.”
