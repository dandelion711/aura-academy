# Active Yandex deployment

Deployed on 1 October 2026 using Safari and Yandex Cloud Shell.

Website: <https://d5dkpu34o2hgdmqbnj79.3rspsmhh.apigw.yandexcloud.net>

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
