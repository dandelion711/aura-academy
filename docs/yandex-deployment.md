# Active Yandex deployment

Updated on 6 October 2026 using Safari and Yandex Cloud Shell.

Website: <https://d5dkpu34o2hgdmqbnj79.3rspsmhh.apigw.yandexcloud.net>

## October 6 HTTPS access repair

After this release, the Mac could not complete TLS through its direct route or
the selected Japan/Singapore proxy routes. Cloud Shell confirmed that the gateway
and revision remained ACTIVE; the GlobalSign certificate matches the service
hostname and is valid from 24 September 2026 through 24 March 2027. Independent
Cloudflare and Google DNS queries agreed on `158.160.220.5`. A separate Yandex
API Gateway address also timed out through the affected route.

Seven existing proxy nodes were tested against this gateway. The Korea node
completed HTTPS; the six other tested nodes failed. The saved and active Clash
profile now puts `DOMAIN-SUFFIX,apigw.yandexcloud.net,🇰🇷 韩国 (移动>电信)` before
the existing `DOMAIN-KEYWORD,yandex,DIRECT` rule. The original profile was backed
up. This change affects the gateway domain; the general proxy selection remains
unchanged. No gateway, certificate, or container rollback was required.

From this Mac, all eight public route/PWA checks returned HTTP 200 after redirects
with successful certificate validation. All four JS/CSS assets referenced by the
portal and the service worker match the packaged release byte for byte.
The root redirects to `/portal`, whose
HTML title is `Learning Center — Aura Academy`. Authenticated flows and Safari
visual rendering were not exercised.

## October 3 access diagnosis and restoration

On 3 October, the first deployment's revision `bbal8lqrqps5svqd0fch`
(`release-20261001-1`) was temporarily activated to compare access from China.
The user confirmed that it opened on their phone using a VPN and identified a
Mac proxy rule sending domains containing `yandex` directly. The October 3
revision `bbadr73rvlg9nbk8b9gf` was then restored at the user's request and
verified ACTIVE. Phone access to the restored release has not yet been retested.
Database safeguards disabling course-update notifications remained applied
throughout the comparison.

Both revisions have the same runtime configuration: HTTP, 1 CPU at 100%, 1 GB
memory, concurrency 8, 30-second timeout, and the same runtime service account.
Both releases used a local standalone build uploaded to Cloud Shell; neither
used `npm run deploy:yandex`. The deployment script, Dockerfile, Vite Yandex
configuration, and gateway template have not changed since the initial hosting
commit.

## Current release

- Source commit: `a4fe419125f159356b69eac3434d7090124df55d`.
- Image: `cr.yandex/crp6jngc80rc2u5j196c/aura-academy:release-20261006-a4fe419`.
- Image digest: `sha256:537c80b72fec6b0e8ef6b2b1dcc1c625613f5f75da61d9e378f522aae73cf558`.
- Active revision: `bbaqkjbu0upumu144179`.
- Previous revision, available for rollback: `bbadr73rvlg9nbk8b9gf`.

This release includes the latest PWA and cohort timezone changes. Built locally
with `npm run build:yandex`, packaged `.output` with the Node 22 runtime Dockerfile,
and uploaded `aura-yandex-a4fe419.tar.gz` to the existing private build bucket.
Archive SHA-256: `3760f34f00df5929abfe770ff7a24f34413eefa92146ceac05b52b5ef1ac8790`.
Cloud Shell verified the archive before building and pushing the `linux/amd64`
image. The existing container runtime settings and gateway were reused.

All 309 application tests and TypeScript checks passed. Local Node and Cloud Shell
Docker checks returned 200 for `/`, `/login`, `/courses?lang=en`, `/portal`,
`/verify/example`, `/sw.js`, `/manifest.webmanifest`, and `/offline.html`.
The live HTTPS gateway passed the same eight route checks from Cloud Shell, and
an unknown route returned 404. Its service worker matches the packaged release
byte for byte and is served with `Cache-Control: no-cache`. All 65 files in the
release assets directory also match the live gateway byte for byte.

Direct HTTPS access from this Mac was reset by the network, consistent with the
previously documented Yandex access issue. These live checks were run from Cloud
Shell; physical-device access in China was not retested.

Cloud Shell installed `docker.io` and started Docker for this session. Registry
authentication used a temporary Docker configuration cleared after the push.
Authenticated portal operations were not exercised during this deployment.

## October 3 release

- Source commit: `b1d7b246c88659484829006d2ba8db957a350d8c`.
- Image: `cr.yandex/crp6jngc80rc2u5j196c/aura-academy:release-20261003-b1d7b24`.
- Active revision: `bbadr73rvlg9nbk8b9gf`.
- Previous revision, available for rollback: `bbal8lqrqps5svqd0fch`.

Built locally with `npm run build:yandex`, packaged the standalone `.output`
with the Node 22 runtime Dockerfile, and uploaded
`aura-yandex-b1d7b24.tar.gz` to the existing private build bucket. Its SHA-256 was
verified in Cloud Shell before building and pushing the `linux/amd64` image.
The deployment reused the existing container and runtime settings; the gateway
automatically routed to the new active revision.

All 258 application tests passed. Local Node, Cloud Shell Docker, and the live
HTTPS gateway each returned 200 for `/`, `/login`, `/courses?lang=en`, `/portal`,
and `/verify/example`. All 23 referenced JavaScript/CSS assets on the live gateway
matched the packaged build byte for byte, and an unknown route returned 404.
Authenticated portal operations were not exercised during this deployment.

Cloud Shell's installed tools reset between sessions. This session installed
`docker.io` and started Docker again. Extracting the release into `/tmp` with
`tar --no-same-owner --no-same-permissions --touch` avoids timestamp errors on
the persistent home filesystem. Registry authentication used a temporary Docker
configuration whose token was cleared after the push.

## Initial deployment

The initial deployment was completed on 1 October 2026.

| Resource                | Name / ID                                                        |
| ----------------------- | ---------------------------------------------------------------- |
| Cloud                   | `aura-cloud`                                                     |
| Folder                  | `default` / `b1gqhohp0e9qdk8eep0l`                               |
| Container               | `aura-academy` / `bbaec0mlrngkbe9e30vb`                          |
| Registry                | `aura-academy` / `crp6jngc80rc2u5j196c`                          |
| Gateway                 | `aura-academy` / `d5dkpu34o2hgdmqbnj79`                          |
| Runtime service account | `aura-runtime` / `aje85k2okr16imos05kt`                          |
| Gateway service account | `aura-gateway` / `ajev5e18epm63dppu2a4`                          |
| Initial image           | `cr.yandex/crp6jngc80rc2u5j196c/aura-academy:release-20261001-1` |
| Private build bucket    | `aura-build-bbaec0mlrngkbe9e30vb`                                |

The container runs in HTTP mode with 1 vCPU at 100%, 1 GB RAM, concurrency 8,
and a 30-second execution timeout. Its Node server reads the injected `PORT`.
Only the gateway service account has the container-invoker role. The runtime
service account has image-pull permission on this registry. The build bucket
requires authorization for reads and listings.

The initial image packages the locally built and tested `.output` directory with
the Node 22 runtime stage of the Dockerfile. The archive was uploaded through
Safari to the private build bucket, downloaded in Cloud Shell, built for
`linux/amd64`, tested, and pushed to Container Registry. No GitHub credentials or
new service account keys were needed.

Verification passed inside Docker and through the live HTTPS gateway: `/`,
`/login`, `/courses?lang=en`, `/portal`, `/verify/example`, and all 18 JS/CSS
assets referenced by the homepage returned 200. An unknown route returned 404.
The live sign-in page also rendered in Safari. These checks did not submit a
real user's credentials or test authenticated portal operations.

The existing Supabase backend and Cloudflare configuration remain in use.
A custom domain has not been attached yet.

For future releases, follow [Yandex hosting setup](yandex-hosting.md) and run
`npm run deploy:yandex` from a machine with Docker and an authenticated Yandex CLI.
The resource IDs have also been saved in this checkout's ignored `.env.local`.
Cloud Shell contains `~/aura-gateway.yaml` and the initial activation script
`~/aura-activate-yandex.sh`; that script is for initial setup and should not be
rerun after the gateway exists. Use the repository deployment script for updates.
