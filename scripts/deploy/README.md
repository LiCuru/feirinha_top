# scripts/deploy/

Portable deploy scripts that the `.github/workflows/deploy-staging.yml`
workflow calls verbatim. They can also be run locally to debug a failing
deploy without going through the GitHub Actions UI — the goal is to keep
the workflow file thin (install tools, then run the script) and the actual
logic auditable in one place.

## Files

- `build-and-push.sh` — builds the API and frontend Docker images and pushes
  them to GHCR. Reads all inputs from env vars; idempotent on re-runs (the
  `:buildcache` registry cache means most layers come back warm).
- `deploy-staging.sh` — applies the K8s manifests in `k8s/staging/`,
  recreates the `feirinha-secrets` Secret from env vars, bumps image tags,
  waits for both rollouts, and surfaces pod state.

Each script `set -euo pipefail`-s and fails fast with a clear message if a
required env var is missing (`❌ required env var X is not set`).

## Running locally

You need:
- `docker` with buildx (for `build-and-push.sh`)
- `doctl` and `kubectl` (for `deploy-staging.sh`)
- A GitHub PAT with `write:packages` scope (for `build-and-push.sh`)
- A DigitalOcean API token (for `deploy-staging.sh`)
- All the staging secrets you'd normally see under
  `Settings → Secrets → Actions → staging environment`

### Set up your local secrets once

Both scripts auto-load `.env.deploy` from the repo root if present. Copy the
template and fill in the values:

```bash
cp .env.deploy.example .env.deploy
$EDITOR .env.deploy        # paste your GHCR PAT, DO token, Turnstile keys, etc.
```

`.env.deploy` is gitignored. After that you don't need to `export` anything
ad-hoc — the scripts will source it automatically.

### Build & push

```bash
npm run deploy:staging:build
# or, equivalently:
scripts/deploy/build-and-push.sh
```

`GIT_SHA` defaults to the current HEAD; override only if you need a specific tag:

```bash
GIT_SHA=v1.4.0 scripts/deploy/build-and-push.sh
```

### Deploy

```bash
npm run deploy:staging:apply
# or:
scripts/deploy/deploy-staging.sh
```

### Both at once

```bash
npm run deploy:staging
# or:
scripts/deploy/build-and-push.sh && scripts/deploy/deploy-staging.sh
```

### Without `.env.deploy` (one-off invocations, CI-style)

The scripts still respect any env var passed inline — useful for ad-hoc runs
or when you don't want to materialize the file:

```bash
GHCR_USER=licuru \
GHCR_TOKEN=ghp_xxx \
BUILD_TURNSTILE_KEY=0x4AAAA... \
scripts/deploy/build-and-push.sh
```

## Why a `LOCATIONIQ_API_KEY_STAGING` gotcha is documented

`ZarcService.reverseGeocode` (see `API/src/services/zarc/zarcService.ts:663`)
reads this key. Without it, the staging API answers every coordinate-based
"what crops can I plant at these coordinates?" query with
`reason: 'no_municipio'` — the service degrades **silently** rather than
failing, so the visible symptom is "ZARC works for code-based lookups but
never for coordinate-based ones." Worth knowing when the API key expires
or the secret rotation falls behind.

## Portability

The scripts have no GitHub-specific calls — they read inputs from plain env
vars and depend only on `docker`, `doctl`, and `kubectl`. To move CI to a
different platform (GitLab, CircleCI, Drone, a cron'd VM, …), the new CI
file's job becomes:

1. Install `docker buildx`, `doctl`, `kubectl`.
2. Set the env vars from that platform's secret store.
3. Run `scripts/deploy/build-and-push.sh && scripts/deploy/deploy-staging.sh`.

The Buildx cache uses `type=registry,ref=<image>:buildcache` rather than
GitHub Actions' `type=gha`, so it works identically on any runner.
