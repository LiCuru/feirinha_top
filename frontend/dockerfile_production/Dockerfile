# Stage 1: Build
FROM node:24.3-alpine AS builder
RUN corepack enable
WORKDIR /repo
# Workspace manifests + lockfile (build context is repo root — the deploy
# script's docker buildx invocation must use the repo root as context with
# --file pointing at this Dockerfile).
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc /repo/
COPY package.json /repo/
COPY API/package.json /repo/API/
COPY frontend/package.json /repo/frontend/
RUN pnpm install --frozen-lockfile --filter ./frontend
# Rebuild native bins skipped by ignore-scripts=true.
RUN pnpm --filter ./frontend rebuild esbuild rollup

WORKDIR /repo/frontend
COPY frontend .

# Accept build arguments
ARG VITE_API_URL
ARG VITE_TURNSTILE_SITE_KEY

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY

# Opcionais (vazios = o padrão do app): o nome da feirinha nas telas, o botão
# "Entrar com Google" e a medição de uso. Sem estes ARGs, quem instala a
# própria feirinha não tinha como dar nome a ela na imagem de produção. Os
# valores vão para o JavaScript que o navegador baixa: nenhum é segredo.
ARG VITE_NOME_DA_FEIRINHA=""
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_POSTHOG_KEY=""
ARG VITE_POSTHOG_HOST=""
ENV VITE_NOME_DA_FEIRINHA=$VITE_NOME_DA_FEIRINHA
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
ENV VITE_POSTHOG_KEY=$VITE_POSTHOG_KEY
ENV VITE_POSTHOG_HOST=$VITE_POSTHOG_HOST

RUN if [ -z "$VITE_TURNSTILE_SITE_KEY" ]; then \
      echo "❌ ERROR: VITE_TURNSTILE_SITE_KEY environment variable is required!"; \
      exit 1; \
    fi

RUN echo "🔍 [Docker Build Debug]" && \
    echo "  VITE_API_URL: ${VITE_API_URL}" && \
    echo "  VITE_TURNSTILE_SITE_KEY (first 20 chars): ${VITE_TURNSTILE_SITE_KEY:0:20}..." && \
    echo "  Full length: $(echo -n $VITE_TURNSTILE_SITE_KEY | wc -c) characters" && \
    echo "" && \
    echo "🔍 [Docker Build] Checking for .env files (should be none):" && \
    ls -la .env* 2>/dev/null || echo "  ✅ No .env files found (correct!)"

RUN pnpm run build

RUN echo "🔍 [Docker Build] Checking built files..." && \
    if grep -r "1x00000000000000000000AA" dist/ 2>/dev/null; then \
      echo "⚠️  WARNING: Test key found in build! Check environment variables."; \
    else \
      echo "✅ Production key appears to be used"; \
    fi

# Stage 2: Serve
FROM node:22.11.0-alpine
WORKDIR /app
# Lightweight static server. Pinned to a known version; skips lifecycle
# scripts to keep the global install hardened too.
RUN npm install -g --ignore-scripts serve@14.2.4
COPY --from=builder /repo/frontend/dist ./dist
# Sem root: o servidor estático só lê ./dist e escuta numa porta alta. O
# usuário `node` já existe na imagem oficial.
USER node
# Serves on port 5173
CMD ["serve", "-s", "dist", "-l", "5173"]
