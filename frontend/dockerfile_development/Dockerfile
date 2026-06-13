# Frontend development image (Vite dev server).
#
# Build context is the REPO ROOT — same convention as the production image and
# API/Dockerfile — so pnpm can see the workspace lockfile + manifest and resolve
# exactly what `scripts/security/audit-deps.sh` audits. Build with:
#   docker build -f frontend/dockerfile_development/Dockerfile -t feirinha-frontend-dev .
FROM node:24.3-alpine
RUN corepack enable
WORKDIR /repo

# Workspace manifests + lockfile first, for layer caching. .npmrc carries the
# supply-chain hardening (ignore-scripts, release-age quarantine, exact saves).
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc /repo/
COPY package.json /repo/
COPY API/package.json /repo/API/
COPY frontend/package.json /repo/frontend/
RUN pnpm install --frozen-lockfile --filter ./frontend
# Rebuild native bins skipped by ignore-scripts=true.
RUN pnpm --filter ./frontend rebuild esbuild rollup

WORKDIR /repo/frontend
COPY frontend .

# Expose Vite's default port (5173)
EXPOSE 5173

# Start the dev server, bound to all interfaces so it's reachable from the host.
CMD ["pnpm", "run", "dev", "--", "--host", "0.0.0.0"]
