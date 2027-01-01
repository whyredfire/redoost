# Redoost backend

Rust: axum, sqlx on Postgres, and the AWS S3 SDK, built as one `redoost-api`
binary with four subcommands: `serve` (the API, on port 8000), `migrate`,
`setup-bucket`, and `cleanup`. It runs as the `api` service in Compose (see
the root README).

## Users

Every request apart from `/health`, `/api/version`, the limits, the auth
config, starting and claiming a CLI sign-in, and `/internal/sites` sends
`Authorization: Bearer <token>`: a JWT the API issues to the dashboard, or an
API token. Missing, expired, or unknown tokens get 401, and other users'
deployments 403. Errors come as `{"error": "message"}`: 400 for a body that isn't
JSON, and 422 for one that doesn't fit, naming the field, like
`files[0].path: must be relative`. JWTs are valid for 30 days, and users sign in
one of two ways:

- **With an OIDC provider or GitHub**, when `REDOOST_OIDC_ISSUER` or
  `REDOOST_GITHUB_CLIENT_ID` is set: clients sign in with the authorization code
  flow and PKCE, then send the code to `POST /api/auth/token` as
  `{"code", "code_verifier", "redirect_uri", "provider"}`, where `provider` is
  `github` for GitHub's codes. The API exchanges it with the client secret and
  returns a token. The first sign-in with a provider joins the account with the
  same verified email, if that account doesn't use the provider yet.
- **As a dev user**, when `REDOOST_DEV_SIGN_IN` is set, for local development:
  `POST /api/auth/dev` returns a token for `dev@localhost`.

`GET /api/auth/config` returns the authorization endpoint, client ID, and
scope to sign in with as `oidc` and `github`, null when off, and whether dev sign-in is on as `dev`. `GET /api/auth/me`
returns the token's user, and `DELETE /api/auth/me` deletes them with all their
sites, files first, after which their tokens get 401. Both also return `admin`,
whether the user's email is in `REDOOST_ADMIN_EMAILS`.

`GET /api/admin/users` returns `{"limit", "total", "page_size", "users"}` for
admins signed in to the dashboard, and 403 for anyone else, API tokens included:
a page of 50 users, most storage first, `?page=` counting from 1 and `?q=`
matching emails, names and site addresses, with `total` counting every match.
Each comes with `created_at`, `last_seen_at` (their last sign-in or request, to the
minute, or null), `admin`, `used` as their storage counts against their own
`limit`, `storage_limit` (the one an admin set, or null for the server's
`limit`), and their ready `sites`. The same goes for these:

- `GET /api/admin/stats` returns the server's totals: `users`, `active_users`
  (seen in the last 30 days), `sites`, `sites_online`, and `storage_used`.

- `PATCH /api/admin/users/{id}` with `{"storage_limit"}`, in bytes or null for
  `REDOOST_MAX_ACCOUNT_SIZE`, sets how much their sites may use, returning
  `{"id", "storage_limit", "limit"}`. Uploads over it get 403; what's already
  stored stays.
- `DELETE /api/admin/users/{id}` deletes a user with all their sites, as
  `DELETE /api/auth/me` does. Admins get 403.
- `PATCH /api/admin/sites/{slug}` with `{"enabled"}` takes any site offline or
  back online, setting its `suspended`; its owner can't put a suspended site
  back online. `DELETE /api/admin/sites/{slug}` deletes it.

The CLI signs in through the browser: `POST /api/auth/cli` returns an `id` and
`secret`, and the CLI prints `<app origin>/cli/<id>` for a signed-in user to
approve with `POST /api/auth/cli/{id}`. Meanwhile it polls
`POST /api/auth/cli/{id}/token` with `{"secret", "name"}`, which returns 202
until the link is approved, then an API token once. Links expire after 10
minutes. The `id` is signed with the secret's hash and the expiry, so starting a
sign-in, which needs no token, stores nothing until a user approves it.

API tokens act as their user. They're prefixed `rdo_`, stored only as a hash,
and have a name, a `source` of `cli` for sign-ins or `manual` for ones made in
the dashboard, scopes, and an optional expiry. The scopes are `read`, `publish`
(creating, updating, completing, and cancelling uploads), and `manage`
(enabling, disabling, describing, protecting, and deleting sites); reading comes with every
scope, and other requests get 403 without theirs. CLI sign-ins get every scope
for 30 days. `POST /api/auth/tokens` with `{"name", "scopes", "expires_at"}`
makes one, returning it just that once; `GET /api/auth/tokens` lists them with
when each was last used; `DELETE /api/auth/tokens/{id}` revokes one, and
`DELETE /api/auth/tokens/current` the one making the request, which is how the
CLI signs out. No token can manage tokens, approve CLI sign-ins, or delete the
account: those take the dashboard's JWT.

## API

- `GET /health`
- `GET /api/version`: `{"version"}`, the deployed version, which
  `redoost update` installs from npm.
- `GET /api/deployments/limits`: the file, deployment, and file count limits.
- `GET /api/deployments/usage`: bytes the user's sites take up, and the most
  they can.
- `GET /api/deployments/slugs`: four unused addresses to publish a new site
  at, different each time and held for the user for `REDOOST_UPLOAD_WINDOW`.
- `POST /api/deployments`: create a deployment from a manifest of
  `{"path", "size", "sha256", "gzip"}` files, where `sha256` is the
  base64-encoded digest. Size and digest are of the bytes as uploaded; files
  sent gzip-compressed set `gzip` and are served with `Content-Encoding: gzip`.
  They can add `original_sha256`, their digest before compression, which
  updates compare instead, as clients compress the same file to different bytes.
  An optional `slug` picks one of the addresses offered to the user, and gets
  409 once the offer lapsed or was used; without one, the server picks. An
  optional `expires_at` is when the site goes offline, a future time; without
  it, it never does. An optional `password` is what visitors have to enter from
  the start, as when changing a site; updates refuse it. Returns the
  slug and one signed upload policy per file. Users whose sites would exceed
  `REDOOST_MAX_ACCOUNT_SIZE` in total get 403.
- `GET /api/deployments`: the user's ready deployments, newest first, each
  with `storage_size` and `version_count` for its kept versions.
- `GET /api/deployments/{slug}`: deployment status.
- `PATCH /api/deployments/{slug}`: changes the site's `description`, takes
  it offline or puts it online with `enabled`, or sets `expires_at`, when it
  goes offline on its own; `null` for never. Expired sites keep their files
  and versions, and come back once the expiry is moved or cleared.
  `password`, of 8 to 128 characters or `null` for none, is what visitors
  have to enter; it's stored as an Argon2 hash, and responses only say whether
  there is one, as `protected`. Entering it sets a cookie on the site's address
  for 30 days, or until the password changes. Agents and scripts can send it
  as basic auth instead, with any username, and need no cookie. Each way in
  allows 20 tries a minute per site.
- `GET /api/deployments/{slug}/versions`: the site's kept versions, newest
  first, as `{"id", "created_at", "file_count", "size", "description",
  "current"}`. A manifest's optional `version_description` says what the
  version changes, and `PATCH /api/deployments/{slug}/versions/{id}` with
  `{"description"}` changes it later. Each site
  keeps its last `REDOOST_KEPT_VERSIONS` (default 5), every one counting in full
  toward `REDOOST_MAX_ACCOUNT_SIZE`; older ones are deleted as updates complete.
- `POST /api/deployments/{slug}/versions/{id}/restore`: serves that version
  again, right away and without copying anything; the one it replaces stays
  kept. Returns 409 while an upload is in progress.
- `DELETE /api/deployments/{slug}/versions/{id}`: deletes a version other than
  the one served, which gets 409, returning the deployment.
- `DELETE /api/deployments/{slug}/versions`: deletes every version but the one
  served, returning the deployment.
- `GET /api/deployments/{slug}/files`: the site's stored files as
  `{"path", "sha256", "original_sha256"}`, sorted by path, so an update can
  be previewed. Each version's files are recorded when it's published, so this
  and updates never read them back from storage.
- `PUT /api/deployments/{slug}`: updates a ready site in place from a full
  manifest, counted on top of its kept versions against
  `REDOOST_MAX_ACCOUNT_SIZE`. Returns upload policies only for new and changed
  files, compared by checksum with what's stored; unchanged ones are copied
  into the new version when it completes, so each version is complete on its
  own. One upload per site at a time: returns 409 while another is in progress.
- `POST /api/deployments/{slug}/complete`: send the manifest again; marks the
  deployment `ready` once every file is stored with its checksum, then
  deletes files not in the manifest and frees the site for its next update.
  The manifest's `description` and `expires_at`, if sent, are applied then;
  `expires_at: null` clears the expiry, as `PATCH` does.
  Returns 409 while files are missing or the manifest isn't the one the upload
  started with, and 410 after the upload window.
- `POST /api/deployments/{slug}/cancel`: frees the site for another update and
  deletes the files uploaded so far. Its upload policies work until the window
  closes, so its size counts toward the user's storage until then, and cleanup
  deletes anything uploaded meanwhile.
- `DELETE /api/deployments/{slug}`: deletes the deployment's files, then the
  deployment. The site shows "Site not found" right away.
- `PATCH /api/deployments?slug=…&slug=…`: takes up to 100 of the user's sites
  offline or puts them online, with `{"enabled": false}` or `true`, returning
  `{"changed": [...]}`.
- `DELETE /api/deployments?slug=…&slug=…`: deletes up to 100 of the user's
  sites at once, returning `{"deleted": [...]}`. Both bulk requests leave out
  sites that don't exist, so repeating them is safe, and return 403 without
  changing anything if any of the sites belongs to someone else.
- `GET /internal/sites/{slug}`: readiness check for Nginx. Not exposed publicly.

Manifests need a root `index.html`. Default limits are 20 MiB per file,
150 MiB per deployment, and 2000 files, set with `REDOOST_MAX_FILE_SIZE`,
`REDOOST_MAX_DEPLOYMENT_SIZE`, and `REDOOST_MAX_DEPLOYMENT_FILES`.

### Uploading files

Each file is uploaded with a multipart `POST` to `upload_url`, sending its
policy's `fields` first and the file last as `file`. Policies are bound to the
file's key, size, content type, and SHA-256, and expire after
`REDOOST_UPLOAD_WINDOW` (default 1 hour, at most 24 hours).

## Migrations

sqlx manages the schema from the SQL files in `migrations/`, which are embedded
in the binary when it's built. `redoost-api migrate` applies the ones a
database hasn't had yet, then moves any site still served from its slug's root,
as sites were before versions, into a version folder like the rest. The one-off
`migrate` service runs it before `api` starts, like the init container on the API pod. Watch mode rebuilds and reruns
it when `migrations/` changes.

To change the schema, add a file named `<version>_<description>.sql`, with a
version after the last one, and never edit one that's been released.

The first migration is the baseline schema. Released migrations are checksummed
in every database that ran them, so even that one stays as it is.

## Cleanup

`redoost-api cleanup` removes deployments still uploading after their
upload window and bucket folders without a deployment, lets go of updates
nobody finished, deletes the folders let go of once their upload window has
passed or Nginx can no longer have them cached, and removes expired CLI sign-in
links, API tokens, and address offers. It handles up to 100 of each per run. The chart runs it as a CronJob (`cleanup.schedule`, hourly by default),
keeping the last 10 successful and failed runs (`cleanup.successfulJobsHistoryLimit`,
`cleanup.failedJobsHistoryLimit`); in Compose, run it with
`docker compose exec api cargo run -- cleanup`.

## Traces

`serve` sends OpenTelemetry traces over OTLP/HTTP with protobuf once
`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (the full URL) or `OTEL_EXPORTER_OTLP_ENDPOINT`
(a base that gets `/v1/traces` added) is set. The other `OTEL_*` variables the Rust
SDK reads work too, like `OTEL_SERVICE_NAME` (default `redoost-api`) and
`OTEL_TRACES_SAMPLER`. Spans are sent in the background, and dropped when the
collector can't keep up.

Each request but `/health` gets a span named by its route, like
`GET /api/deployments/{slug}`, continuing the trace in its `traceparent` header. Its
log line has the same `trace_id`. Inside it are spans for:

- Postgres queries, like `SELECT deployment`, from sqlx-otel. Name new ones with
  `with_operation`. `BEGIN` and `COMMIT` get none.
- S3 operations, like `S3.HeadObject`, from the AWS SDK.
- Requests to sign-in providers, `GET` and `POST`, from reqwest-tracing.
- `Check stored files`, `Copy unchanged files`, `Hash password`, and `Check password`.

Browsers upload straight to S3, so uploads themselves aren't in the traces.
Spans leave out headers, query strings, bodies, and the values bound to queries.

## Checks

Run from the repository root while the stack is up. Tests use the Postgres
database in `REDOOST_TEST_DATABASE_URL` and the bucket in `REDOOST_TEST_S3_BUCKET`,
which they empty first; in Compose, that's `redoost_test` on the `postgres` service
and `redoost-test` in Garage, so your local sites survive a test run. Without
`REDOOST_TEST_S3_BUCKET`, tests empty `REDOOST_S3_BUCKET`. The public S3 endpoint is
overridden so upload tests can reach Garage from inside the container:

```sh
docker compose exec -e REDOOST_S3_PUBLIC_ENDPOINT=http://garage:3900 api cargo test
docker compose exec api cargo clippy --all-targets -- -D warnings
docker compose exec api cargo fmt --check
```
