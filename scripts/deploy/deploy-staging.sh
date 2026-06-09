#!/usr/bin/env bash
# deploy-staging.sh
#
# Applies the staging K8s manifests to the DigitalOcean Kubernetes cluster and
# rolls out new image tags. Runs from anywhere with doctl + kubectl + a valid
# DO API token. The `.github/workflows/deploy-staging.yml` workflow calls this
# verbatim, and you can run it locally to inspect a failing deploy without
# round-tripping through Actions.
#
# Required tools (caller installs them):
#   - doctl   (https://docs.digitalocean.com/reference/doctl/how-to/install/)
#   - kubectl (https://kubernetes.io/docs/tasks/tools/)
#
# Required env:
#   GIT_SHA                          — image tag to roll out
#   DIGITALOCEAN_ACCESS_TOKEN        — DO API token (doctl reads this by name)
#   TURNSTILE_SECRET_KEY_STAGING     — Cloudflare Turnstile *secret* (server-side)
#   SPACES_ACCESS_KEY_STAGING        — DO Spaces access key
#   SPACES_SECRET_KEY_STAGING        — DO Spaces secret key
#   SPACES_BUCKET_STAGING            — DO Spaces bucket name
#   SPACES_ENDPOINT_STAGING          — DO Spaces endpoint URL
#   SPACES_REGION_STAGING            — DO Spaces region
#   SPACES_CDN_URL_STAGING           — DO Spaces CDN URL
#   SIGHTENGINE_API_USER_STAGING     — Sightengine API user
#   SIGHTENGINE_API_SECRET_STAGING   — Sightengine API secret
#   LOCATIONIQ_API_KEY_STAGING       — LocationIQ key (see note below)
#
# Optional env:
#   LOCATIONIQ_API_URL_STAGING       — '' (default region) or a regional override
#   DO_CLUSTER_NAME                  — feirinha-project
#   NAMESPACE                        — staging
#   API_IMAGE                        — ghcr.io/licuru/feirinha-api
#   FRONTEND_IMAGE                   — ghcr.io/licuru/feirinha-frontend
#   ROLLOUT_TIMEOUT                  — 120s
#
# Note on LOCATIONIQ_API_KEY_STAGING:
#   ZarcService.reverseGeocode (API/src/services/zarc/zarcService.ts:663) reads
#   this key. Without it the staging API answers every coordinate-based
#   "what crops can I plant at these coordinates?" query with
#   `reason: 'no_municipio'` — the service degrades silently rather than failing,
#   so the visible symptom is "ZARC works for code-based lookups but never for
#   coordinate-based ones." Worth knowing if the API key expires.
#
# Usage (local):
#   export DIGITALOCEAN_ACCESS_TOKEN=dop_v1_...
#   export TURNSTILE_SECRET_KEY_STAGING=...
#   ... (the rest above)
#   GIT_SHA=$(git rev-parse HEAD) scripts/deploy/deploy-staging.sh

set -euo pipefail

# Auto-load .env.deploy from the repo root if present. The file is gitignored
# (see .gitignore + .env.deploy.example). CI doesn't use this — it injects the
# same env vars directly.
_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_REPO_ROOT="$(cd "$_SCRIPT_DIR/../.." && pwd)"
if [[ -f "$_REPO_ROOT/.env.deploy" ]]; then
    echo "[deploy-staging] loading $_REPO_ROOT/.env.deploy"
    set -a; source "$_REPO_ROOT/.env.deploy"; set +a
fi

DO_CLUSTER_NAME="${DO_CLUSTER_NAME:-feirinha-project}"
NAMESPACE="${NAMESPACE:-staging}"
API_IMAGE="${API_IMAGE:-ghcr.io/licuru/feirinha-api}"
FRONTEND_IMAGE="${FRONTEND_IMAGE:-ghcr.io/licuru/feirinha-frontend}"
ROLLOUT_TIMEOUT="${ROLLOUT_TIMEOUT:-120s}"

require() {
    local var="$1"
    if [[ -z "${!var:-}" ]]; then
        echo "❌ required env var $var is not set" >&2
        if [[ ! -f "$_REPO_ROOT/.env.deploy" ]] && [[ -f "$_REPO_ROOT/.env.deploy.example" ]]; then
            echo "ℹ️  tip: cp .env.deploy.example .env.deploy and fill in the values" >&2
        fi
        exit 1
    fi
}

# Same convenience default as build-and-push.sh: HEAD when local, explicit in CI.
if [[ -z "${GIT_SHA:-}" ]] && git rev-parse HEAD >/dev/null 2>&1; then
    GIT_SHA="$(git rev-parse HEAD)"
    echo "[deploy-staging] GIT_SHA defaulted to current HEAD: $GIT_SHA"
fi

require GIT_SHA
require DIGITALOCEAN_ACCESS_TOKEN
for v in TURNSTILE_SECRET_KEY_STAGING \
         SPACES_ACCESS_KEY_STAGING SPACES_SECRET_KEY_STAGING \
         SPACES_BUCKET_STAGING SPACES_ENDPOINT_STAGING \
         SPACES_REGION_STAGING SPACES_CDN_URL_STAGING \
         SIGHTENGINE_API_USER_STAGING SIGHTENGINE_API_SECRET_STAGING \
         LOCATIONIQ_API_KEY_STAGING; do
    require "$v"
done

command -v doctl   >/dev/null || { echo "❌ doctl not found in PATH" >&2; exit 1; }
command -v kubectl >/dev/null || { echo "❌ kubectl not found in PATH" >&2; exit 1; }

# Pull a fresh kubeconfig. 10-minute expiry matches the workflow's previous
# value — long enough for this deploy, short enough that a leaked kubeconfig
# from a debug session expires quickly.
echo "[deploy-staging] configuring kubectl for cluster $DO_CLUSTER_NAME"
doctl kubernetes cluster kubeconfig save --expiry-seconds 600 "$DO_CLUSTER_NAME"

# Base manifests — namespace, configmap, cluster-issuer.
kubectl apply -f k8s/staging/namespace.yaml
kubectl apply -f k8s/staging/configmap.yaml
kubectl apply -f k8s/cluster-issuer.yaml

# Recreate the staging secret. `--dry-run=client -o yaml | kubectl apply -f -`
# is the idempotent shape — it updates existing values without recreating the
# secret (which would break running pods until they restart).
echo "[deploy-staging] applying feirinha-secrets in namespace $NAMESPACE"
kubectl create secret generic feirinha-secrets \
    --from-literal=turnstile-secret-key="$TURNSTILE_SECRET_KEY_STAGING" \
    --from-literal=spaces-access-key="$SPACES_ACCESS_KEY_STAGING" \
    --from-literal=spaces-secret-key="$SPACES_SECRET_KEY_STAGING" \
    --from-literal=spaces-bucket="$SPACES_BUCKET_STAGING" \
    --from-literal=spaces-endpoint="$SPACES_ENDPOINT_STAGING" \
    --from-literal=spaces-region="$SPACES_REGION_STAGING" \
    --from-literal=spaces-cdn-url="$SPACES_CDN_URL_STAGING" \
    --from-literal=sightengine-api-user="$SIGHTENGINE_API_USER_STAGING" \
    --from-literal=sightengine-api-secret="$SIGHTENGINE_API_SECRET_STAGING" \
    --from-literal=locationiq-api-key="$LOCATIONIQ_API_KEY_STAGING" \
    --from-literal=locationiq-api-url="${LOCATIONIQ_API_URL_STAGING:-}" \
    --namespace="$NAMESPACE" \
    --dry-run=client -o yaml | kubectl apply -f -

# Deployment + ingress manifests.
kubectl apply -f k8s/staging/api-deployment.yaml
kubectl apply -f k8s/staging/frontend-deployment.yaml
kubectl apply -f k8s/staging/ingress.yaml

# Bump image tags. `kubectl set image` is idempotent — if the tag is unchanged,
# no rollout is triggered.
echo "[deploy-staging] rolling out images at tag $GIT_SHA"
kubectl set image deployment/feirinha-api \
    "api=${API_IMAGE}:${GIT_SHA}" \
    --namespace="$NAMESPACE"
kubectl set image deployment/feirinha-frontend \
    "frontend=${FRONTEND_IMAGE}:${GIT_SHA}" \
    --namespace="$NAMESPACE"

# Wait for both rollouts.
kubectl rollout status deployment/feirinha-api      --namespace="$NAMESPACE" --timeout="$ROLLOUT_TIMEOUT"
kubectl rollout status deployment/feirinha-frontend --namespace="$NAMESPACE" --timeout="$ROLLOUT_TIMEOUT"

# Verify — surfaces pod readiness and the ingress hostname so the operator can
# spot CrashLoopBackOff or ImagePullBackOff immediately.
echo "[deploy-staging] post-deploy state:"
kubectl get pods    --namespace="$NAMESPACE"
kubectl get ingress --namespace="$NAMESPACE"

echo "[deploy-staging] done"
