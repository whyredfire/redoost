# redoost

A self-hosted alternative to Vercel Drop and Cloudflare Pages direct uploads.
Drop a folder with a built static site, a zip of one, or a single HTML file,
and get a shareable address, with no build step.

**[Try it at redoost.whyredfire.dev](https://redoost.whyredfire.dev)**

<img alt="The redoost homepage" src="docs/screenshot-light.png#gh-light-mode-only">
<img alt="The redoost homepage" src="docs/screenshot-dark.png#gh-dark-mode-only">

## Features

- **Drop a folder, get a URL.** Drop a folder, a zip, or a single HTML file
  anywhere on the page. Each site is published at
  `https://<slug>.<sites domain>`, for example `brave-otter-1a2b`.
- **Uploads go straight to storage.** The browser uploads each file to S3
  (Garage) with its own signed policy, bound to the file's path, size, content
  type, and SHA-256 checksum. The API never handles file contents.
- **Fast and resumable.** Up to 32 files upload in parallel with retries. If an
  upload is interrupted, selecting the same folder again resumes it.
- **Single-page apps just work.** Sites without a top-level `404.html` serve
  `index.html` for unknown pages; sites with one get their own 404 page.
- **Sign in with Google or GitHub.** Both lead to the same account when they
  share a verified email address, and people's sites stay online for as long as they keep them.
- **Manage your sites.** Each site has its own page, where you can update it
  with a new version, describe it, put a password on it, take it offline, or
  delete it.
- **A command line too.** `npm install -g redoost` (or `npx redoost`, or
  `bunx redoost`) on Node.js 20 or later: `redoost login` signs in
  through a link you can open on any device, then `redoost publish ./dist`
  publishes a folder. See [`packages/cli/README.md`](packages/cli/README.md).
- **Works with AI agents.** `npx skills add whyredfire/redoost` installs the
  redoost skill, so agents like Claude Code, Codex, and Cursor can publish and
  manage sites for you.
- **Sensible limits.** 20 MiB per file, 150 MiB and 2000 files per site, and
  500 MiB per user, all configurable. The dashboard checks the per-site limits as
  soon as files are selected.

## How it works

```mermaid
flowchart LR
    browser[Browser] -->|manifest, complete| api[API]
    browser -->|signed uploads| garage[(Garage)]
    visitor[Visitor] --> sites[Sites Nginx]
    sites -->|is the site ready?| api
    sites -->|files| garage
    api --- db[(Postgres)]
```

1. The dashboard hashes the folder's files and sends a manifest to the API,
   which returns one signed upload policy per file.
2. The browser uploads the files directly to the bucket; Garage checks each
   checksum.
3. The API confirms every file arrived and marks the site ready.
4. Nginx serves `<slug>.<sites domain>` from Garage's website endpoint, after
   checking with the API (cached briefly) that the site exists.

Built with Rust (axum and sqlx) on Postgres; SolidJS, TanStack Router,
Tailwind, and UI SDK, built with Rsbuild and Bun; [Garage](https://garagehq.deuxfleurs.fr) for storage; and
Nginx for serving sites. The CLI is TypeScript, and shares its upload code with
the dashboard through the Bun workspace's [`shared/`](packages/shared) package.

## Self-hosting on Kubernetes

The Helm chart in [`chart/`](chart) runs the API, the frontend, and the sites
Nginx, routed with Gateway API HTTPRoutes. Garage and Postgres aren't part of
the chart; it expects:

- a Postgres database for `database.url`, or a secret containing
  `REDOOST_DATABASE_URL` for `database.existingSecret`,
- a bucket and a key with owner permission on it (the setup Job enables the
  bucket's website endpoint and CORS),
- Garage's website endpoint (`[s3_web]`, port 3902) for `s3.websiteUpstream`,
- a public route to Garage's S3 API for `s3.publicEndpoint`, since browsers
  upload to it directly,
- a Gateway listener and wildcard certificate covering `*.<sites host>`.

The chart also needs `auth` values: a JWT secret, and the OIDC issuer, client ID,
and client secret users sign in with. To use an existing secret instead of the
secret values, set `auth.existingSecret` to one containing
`REDOOST_JWT_SECRET` and `REDOOST_OIDC_CLIENT_SECRET`; the issuer and client ID
are still required.

To offer GitHub too, create an [OAuth app](https://github.com/settings/developers)
with `<app origin>/auth/callback` as its callback URL, and set
`auth.github.clientId` and `auth.github.clientSecret`, or
`REDOOST_GITHUB_CLIENT_SECRET` in the existing secret.

```yaml
# values.yaml
appOrigin: https://redoost.example.com
sitesOrigin: https://sites.example.com
httpRoute:
  app:
    parentRefs:
      - name: gateway
        namespace: gateway
        sectionName: https
  sites:
    parentRefs:
      - name: gateway
        namespace: gateway
        sectionName: https-sites
s3:
  endpoint: http://garage.garage.svc.cluster.local:3900
  publicEndpoint: https://s3.example.com
  websiteUpstream: garage.garage.svc.cluster.local:3902
  existingSecret: redoost-s3
database:
  url: postgres://redoost:password@postgres:5432/redoost
auth:
  # openssl rand -hex 32
  jwtSecret: 3f7c2a9e5b1d8c4f6a0e3d7b9c2f5a8e
  oidc:
    issuer: https://accounts.google.com
    clientId: 1234567890.apps.googleusercontent.com
    clientSecret: GOCSPX-example
```

```sh
helm install redoost ./chart -f values.yaml
```

Pull requests that change the backend or frontend run the checks only. Pushes
to `main` that change them also build both images for amd64 and arm64 and
publish them to `ghcr.io/whyredfire/redoost-api` and `redoost-frontend`, tagged
`latest` and with `git describe`, like `0.6.1-3-g1a2b3c4`, for a deployment that
follows `latest`, such as with Argo CD Image Updater. Running the `release` workflow publishes them tagged
with the version and `latest`, then commits that tag to `chart/values.yaml`, so
anything deploying the chart from `main` otherwise rolls out on releases only.
Each image reports the version it was built with, like `0.6.1` for a release or
`0.6.1-3-g1a2b3c4` for a build after it, in the dashboard and from `/health`.

See [`chart/values.yaml`](chart/values.yaml) for all settings. The API keeps no
state of its own, so it can run any number of replicas, and an hourly CronJob
cleans up abandoned uploads.

## Local development

Everything runs in Docker Compose:

```sh
cp .env.example .env
docker compose up --build --wait
docker compose watch
```

The API's source is bind-mounted, so it recompiles and restarts with cargo-watch
as you save; `docker compose watch` syncs the frontend's source, which reloads in
place, and
`Cargo.toml` and lockfile changes rebuild the image. The frontend image builds
from `packages/`, since it needs `shared/` and the workspace's `bun.lock`. The
`Dockerfile.dev` images are for development only; `backend/Dockerfile` and
`packages/frontend/Dockerfile` build the production images.

Locally, `REDOOST_DEV_SIGN_IN=true` from `.env.example` replaces the OIDC
provider: the dashboard shows "Sign in as dev user", which signs you in as
`dev@localhost` without any setup. The API refuses to start with both dev
sign-in and a sign-in provider set, and the chart never enables it.

Only two ports are published. The `gateway` service stands in for the cluster's
ingress and routes by host:

| URL | Routes to |
| --- | --- |
| <http://localhost:8081> | Dashboard, with `/api/` going to the API |
| `http://<slug>.sites.localhost:8081` | Published sites |
| `http://s3.localhost:8081` | Garage's S3 API, for browser uploads |
| <http://localhost:8080> | Garage UI (log in with `GARAGE_ADMIN_TOKEN`) |

On startup, the one-off `init` service enables the bucket's website endpoint
and CORS, and `migrate` applies database migrations to the `postgres` service.
See
[`backend/README.md`](backend/README.md) and
[`packages/frontend/README.md`](packages/frontend/README.md) for the API, migrations, and checks.

The frontend, the CLI, and `shared/` are one Bun workspace in `packages/`,
apart from the Rust backend. `bun install` there installs them all, and
`bun run check`, `bun run typecheck`, and `bun run test` check them all.

## Configuration

The API reads `REDOOST_*` environment variables; the chart sets them from its
values.

| Variable | Default | Description |
| --- | --- | --- |
| `REDOOST_APP_ORIGIN` | | Dashboard origin, allowed to upload to the bucket |
| `REDOOST_SITES_ORIGIN` | | Origin sites are served under, shown to agents on the password page |
| `REDOOST_LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug`, or `trace` |
| `REDOOST_LOG_FORMAT` | `json` | `json` for log collectors, or `text` to read them yourself |
| `REDOOST_DATABASE_URL` | | Postgres database URL, `postgres://user:password@host/db` |
| `REDOOST_S3_ENDPOINT` | | S3 endpoint used by the API |
| `REDOOST_S3_PUBLIC_ENDPOINT` | | S3 endpoint used by browsers for uploads |
| `REDOOST_S3_REGION` | | Region used for signing |
| `REDOOST_S3_BUCKET` | | Bucket that stores the sites |
| `REDOOST_S3_ACCESS_KEY_ID` | | S3 access key ID |
| `REDOOST_S3_SECRET_ACCESS_KEY` | | S3 secret access key |
| `REDOOST_MAX_FILE_SIZE` | `20MiB` | Largest allowed file |
| `REDOOST_MAX_DEPLOYMENT_SIZE` | `150MiB` | Largest allowed site |
| `REDOOST_MAX_DEPLOYMENT_FILES` | `2000` | Most files allowed in a site |
| `REDOOST_MAX_ACCOUNT_SIZE` | `500MiB` | Largest total size of a user's sites, counting every kept version and uploads in progress |
| `REDOOST_KEPT_VERSIONS` | `5` | Versions each site keeps to roll back to, counting the one served |
| `REDOOST_UPLOAD_WINDOW` | `1h` | How long upload policies stay valid, like `30m` or `1h` (at most 24 hours) |
| `REDOOST_JWT_SECRET` | | Signs the API's tokens, e.g. from `openssl rand -hex 32` |
| `REDOOST_OIDC_ISSUER` | | OIDC issuer users sign in with |
| `REDOOST_OIDC_PROVIDER` | `google` | Who the issuer signs users in with, for the sign-in button |
| `REDOOST_OIDC_CLIENT_ID` | | OIDC client ID, with `<app origin>/auth/callback` as its redirect URI |
| `REDOOST_OIDC_CLIENT_SECRET` | | OIDC client secret |
| `REDOOST_GITHUB_CLIENT_ID` | | Client ID of a GitHub OAuth app, with the same callback URL, to offer GitHub sign-in |
| `REDOOST_GITHUB_CLIENT_SECRET` | | Its client secret |
| `REDOOST_DEV_SIGN_IN` | `false` | Sign in as a local dev user instead of with a provider; for development only |
| `REDOOST_ADMIN_EMAILS` | | Comma-separated emails of users who see Settings → Admin: every user, their sites, and storage use |

Traces of the API's requests are sent to an OpenTelemetry collector once
`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` is set to its full OTLP/HTTP traces URL,
`tracing.endpoint` in the chart. See [`backend/README.md`](backend/README.md#traces).

In Compose, the sites Nginx also reads `REDOOST_SITES_DOMAIN`,
`REDOOST_API_UPSTREAM`, and `REDOOST_S3_WEBSITE_UPSTREAM`, and the dev server
reads `REDOOST_SITES_ORIGIN` for site links.

## License

[MIT](LICENSE)
