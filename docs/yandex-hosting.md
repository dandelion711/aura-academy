# Yandex Cloud hosting alongside Cloudflare

Cloudflare remains the default: `npm run build` (or `build:cloudflare`) uses
`vite.config.ts` and the existing Worker adapter. Yandex uses `build:yandex`,
`vite.yandex.config.ts`, and Nitro's `node-server` preset. Its standalone output is
`.output`, started by `npm run start:yandex`.

Both deployments use the same Supabase backend. This deployment does not move the
database, Storage, Realtime, or Supabase Edge Functions into Yandex.

## Prerequisites

- Node 22.12+ for local builds; the Docker image uses Node 22.
- Docker with Buildx and a running Docker engine.
- [Yandex CLI](https://yandex.cloud/en/docs/cli/quickstart), authenticated with
  `yc init`, and a folder with billing enabled.
- Your deployer needs registry push, container deployment, API Gateway management,
  and permission to use the service accounts below.

## Create the resources once

Use a separate Yandex hostname (for example `ru.example.com`) while Cloudflare
keeps its existing hostname. Choose the intended folder explicitly:

```bash
export YC_FOLDER_ID=YOUR_FOLDER_ID
yc container registry create --name aura-academy --folder-id "$YC_FOLDER_ID"
yc serverless container create --name aura-academy --folder-id "$YC_FOLDER_ID"
yc iam service-account create --name aura-runtime --folder-id "$YC_FOLDER_ID"
yc iam service-account create --name aura-gateway --folder-id "$YC_FOLDER_ID"
```

Record the IDs returned by these commands. Grant the runtime account permission
to pull images and the gateway account permission to invoke this container:

```bash
export YC_REGISTRY_ID=YOUR_REGISTRY_ID
export YC_CONTAINER_ID=YOUR_CONTAINER_ID
export YC_RUNTIME_SERVICE_ACCOUNT_ID=YOUR_RUNTIME_ACCOUNT_ID
export YC_GATEWAY_SERVICE_ACCOUNT_ID=YOUR_GATEWAY_ACCOUNT_ID

yc container registry add-access-binding "$YC_REGISTRY_ID" \
  --role container-registry.images.puller \
  --service-account-id "$YC_RUNTIME_SERVICE_ACCOUNT_ID"
yc serverless container add-access-binding "$YC_CONTAINER_ID" \
  --role serverless-containers.containerInvoker \
  --service-account-id "$YC_GATEWAY_SERVICE_ACCOUNT_ID"
```

Keep the container private; API Gateway provides public access to the website.
The app's existing Supabase authentication and RLS still protect school data.

## Build and deploy

Put the public Supabase URL/key and the five `YC_*` IDs above in `.env.local`,
or export them in your shell. The deploy script loads Vite's production env files,
with exported variables taking precedence. Do not store IAM tokens or service
account key files in this repository.

```bash
npm ci
npm run build:yandex
PORT=8080 HOST=0.0.0.0 npm run start:yandex
# After checking http://localhost:8080, stop the local server and deploy:
npm run deploy:yandex
```

The deployment script authenticates Docker through `yc`, builds a `linux/amd64`
image, pushes it to `cr.yandex`, deploys an HTTP container revision, and creates or
updates the `aura-academy` API Gateway. Set `YC_GATEWAY_NAME` to choose another
gateway name; use a dedicated gateway because its specification is replaced.
Each run uses a new image tag; optionally set `YC_IMAGE_TAG` to a unique release tag.
It stops on errors; already completed cloud operations are not automatically
rolled back. Initial settings are 1 vCPU, 1 GB RAM, concurrency 8, and timeout 30s.
Tune these against real traffic after deployment.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are Docker build arguments:
they become part of the browser bundle. Changing revision runtime variables will
not change them. Never use a Supabase secret or service-role key here. Missing
build arguments fail the Docker build instead of publishing preview mode.
`.dockerignore` excludes local environment files and development outputs.

Nitro serves both SSR routes and static assets from `.output`. The image runs as
the `node` user, binds to `0.0.0.0`, and reads Yandex's injected `PORT` at startup.
Do not set `PORT` or `NITRO_PORT` on the cloud revision. For a manual image check:

```bash
docker buildx build --platform linux/amd64 --provenance=false --load \
  --build-arg VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
  -t aura-academy:yandex .
docker run --rm -p 8080:9090 -e PORT=9090 aura-academy:yandex
```

## HTTPS and custom domain

The gateway has an HTTPS service domain immediately. Verify `/`, `/login`, a
nested route such as `/verify/example`, and the JS/CSS assets using that domain.
Check real student/teacher/admin login against Supabase before routing users there.

For your custom domain, issue or import its certificate in Yandex Certificate
Manager and finish validation until its status is `ISSUED`. Then attach it:

```bash
yc serverless api-gateway add-domain --name aura-academy \
  --domain ru.example.com --certificate-id YOUR_CERTIFICATE_ID \
  --folder-id "$YC_FOLDER_ID"
```

Use your chosen gateway name if different. Add the DNS record described by
[Yandex's domain guide](https://yandex.cloud/en/docs/api-gateway/operations/api-gw-domains).
A subdomain uses a CNAME to the gateway domain; apex domains require the approach
in that guide. Add the new origin to Supabase Auth's allowed redirect URLs if
using auth flows that redirect to the website. Keep both origins allowed while
both deployments are live.

The gateway template covers `/` separately and proxies every method for nested
routes, assets, and server functions. Container revisions normally receive the
latest traffic, so a future deployment updates the existing gateway automatically.

## Verification and rollback

After each deployment, check the gateway URL and container logs for startup
errors, verify assets load, and exercise live login and portal reads. Roll back a
failed release using `yc serverless container rollback --help` and a known-good
revision; changing the Node release does not affect the Cloudflare deployment.

References: [TanStack hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting),
[Yandex runtime](https://yandex.cloud/en/docs/serverless-containers/concepts/runtime),
[container quickstart](https://yandex.cloud/en/docs/serverless-containers/quickstart/container),
[gateway integration](https://yandex.cloud/en/docs/api-gateway/concepts/extensions/containers).
