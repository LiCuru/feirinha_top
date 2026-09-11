# scripts/deploy/

> HISTÓRICO/GUARDADO (revisado 2026-09-11): este documento descreve os scripts de deploy em Kubernetes (`deploy.sh`, `bootstrap-cluster.sh`, `wireguard/`) e de build de imagens (`build-and-push.sh`) — nenhum cluster foi provisionado; hoje só existe a dev local via tunnel; o caminho planejado é o VPS em 2027 (`deploy/vps/` + `deploy-vps.yml`, que reutiliza só o `build-and-push.sh`), com k8s como forma de escala.
> Revisado em 2026-09-11: corrigida a lista de workflows que usam os scripts (três, não dois), o provedor padrão do `deploy.sh` (`K8S_PROVIDER=vultr`, kubeconfig em arquivo; `doctl` só com `digitalocean`) e citados `bootstrap-cluster.sh` e `wireguard/`.

Portable deploy scripts that the deploy workflows call verbatim —
`.github/workflows/deploy-staging.yml` (staging, k8s) and
`.github/workflows/ci-cd.yml` (production, k8s) run both scripts;
`.github/workflows/deploy-vps.yml` runs only `build-and-push.sh` and then
deploys over SSH with `docker compose`. They can also be run locally to
debug a failing deploy without going through the GitHub Actions UI. The goal is
to keep the workflow files thin (install tools, then run the script) and the
actual logic auditable in one place, shared across environments.

## Environments

Both scripts are environment-agnostic and selected by `DEPLOY_ENV`
(`staging` | `production`, default `staging`). It picks:

- the local env-file (`.env.deploy.<DEPLOY_ENV>`),
- the moving image tag (`develop` for staging, `latest` for production),
- the K8s namespace and manifest directory (`k8s/<DEPLOY_ENV>/`).

## Files

- `build-and-push.sh` — builds the API and frontend Docker images and pushes
  them to GHCR. Reads all inputs from env vars; idempotent on re-runs (the
  `:buildcache` registry cache means most layers come back warm).
- `deploy.sh` — applies the K8s manifests in `k8s/<DEPLOY_ENV>/`, recreates the
  `feirinha-secrets` Secret from env vars, bumps image tags, waits for both
  rollouts, and surfaces pod state. `K8S_PROVIDER` selects how the kubeconfig
  is obtained: `vultr` (default — `KUBECONFIG_FILE` or `KUBECONFIG_B64`) or
  `digitalocean` (`doctl` + `DIGITALOCEAN_ACCESS_TOKEN`, what both k8s
  workflows set). Only `k8s/staging/` exists; `k8s/production/` was never
  created.
- `bootstrap-cluster.sh` — one-time cluster preparation `deploy.sh` assumes
  (ingress-nginx as DaemonSet, cert-manager + `k8s/cluster-issuer.yaml`,
  namespace, `ghcr-credentials`, `api-secrets`). Idempotent.
- `wireguard/vps-wireguard-setup.sh` — WireGuard server side on a VPS so a
  cluster could reach a Postgres there over a tunnel (from the Vultr-cluster +
  Hostinger-DB idea; superseded by the all-in-one VPS in `deploy/vps/`).

Each script `set -euo pipefail`-s and fails fast with a clear message if a
required env var is missing (`❌ required env var X is not set`).

## Running locally

You need:
- `docker` with buildx (for `build-and-push.sh`)
- `kubectl` (for `deploy.sh`), plus `doctl` if `K8S_PROVIDER=digitalocean`
- A GitHub PAT with `write:packages` scope (for `build-and-push.sh`)
- A kubeconfig file (`KUBECONFIG_FILE`) or a DigitalOcean API token (for `deploy.sh`)
- All the secrets you'd normally see under
  `Settings → Secrets → Actions → <environment>`

### Set up your local secrets once (per environment)

Both scripts auto-load `.env.deploy.<DEPLOY_ENV>` from the repo root if present.
Copy the template per environment and fill in the values:

```bash
cp .env.deploy.example .env.deploy.staging
$EDITOR .env.deploy.staging        # GHCR PAT, DO token, Turnstile keys, etc.
# and/or, for production:
cp .env.deploy.example .env.deploy.production
$EDITOR .env.deploy.production
```

All `.env.deploy.*` files are gitignored. After that you don't need to `export`
anything ad-hoc — the scripts source the file matching `DEPLOY_ENV`
automatically. Override the path with `ENV_FILE=...` if you keep it elsewhere.

### Build & push

```bash
pnpm run deploy:staging:build       # or deploy:production:build
# or, equivalently:
DEPLOY_ENV=staging scripts/deploy/build-and-push.sh
```

`GIT_SHA` defaults to the current HEAD; override only if you need a specific tag:

```bash
DEPLOY_ENV=staging GIT_SHA=v1.4.0 scripts/deploy/build-and-push.sh
```

### Deploy

```bash
pnpm run deploy:staging:apply       # or deploy:production:apply
# or:
DEPLOY_ENV=staging scripts/deploy/deploy.sh
```

### Both at once

```bash
pnpm run deploy:staging             # or deploy:production
# or:
DEPLOY_ENV=staging scripts/deploy/build-and-push.sh && DEPLOY_ENV=staging scripts/deploy/deploy.sh
```

### Without an env-file (one-off invocations, CI-style)

The scripts still respect any env var passed inline — useful for ad-hoc runs
or when you don't want to materialize the file:

```bash
DEPLOY_ENV=staging \
GHCR_USER=licuru \
GHCR_TOKEN=ghp_xxx \
BUILD_TURNSTILE_KEY=0x4AAAA... \
scripts/deploy/build-and-push.sh
```

## Why a `LOCATIONIQ_API_KEY` gotcha is documented

`ZarcService.reverseGeocode` (see `API/src/services/zarc/zarcService.ts:663`)
reads this key. Without it, the API answers every coordinate-based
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

1. Install `docker buildx`, `kubectl` (and `doctl` for DigitalOcean).
2. Set the env vars from that platform's secret store.
3. Run `DEPLOY_ENV=<env> scripts/deploy/build-and-push.sh && DEPLOY_ENV=<env> scripts/deploy/deploy.sh`.

The Buildx cache uses `type=registry,ref=<image>:buildcache` rather than
GitHub Actions' `type=gha`, so it works identically on any runner.
