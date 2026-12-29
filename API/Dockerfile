FROM node:22-alpine3.21 AS base
# Install only runtime OpenSSL libraries required by Prisma
# Skip apk upgrade to avoid failing builds when mirrors are flaky
RUN apk add --no-cache libssl3 libcrypto3
# Enable Corepack so pnpm is available (the exact version is pinned by the
# repo's root package.json `packageManager` field, mirrored into this image
# by COPY'ing the lockfile + workspace manifest below).
RUN corepack enable

FROM base AS dev
WORKDIR /usr
# Lockfile + workspace manifest are at the repo root; the build context for
# this image is API/, so we COPY them in from ../ via the workflow's build
# args. The deploy script's docker buildx invocation must use the REPO ROOT
# as the build context for both images, with --file pointing at this file,
# so that pnpm sees the workspace lockfile during install.
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc /repo/
COPY API/package.json /repo/API/
COPY frontend/package.json /repo/frontend/
COPY package.json /repo/
WORKDIR /repo
# Install for the API filter only — frontend deps aren't needed in the API image.
RUN pnpm install --frozen-lockfile --filter ./API
# Switch back to per-package working dir for the rest of the build.
WORKDIR /repo/API
# Copy API source selectively
COPY API/prisma ./prisma
COPY API/src ./src
COPY API/tsconfig.json ./tsconfig.json
COPY API/nodemon.json ./nodemon.json
COPY API/jest.config.js ./jest.config.js
COPY API/tsconfig.test.json ./tsconfig.test.json
COPY API/public ./public
COPY API/tests ./tests
COPY API/data ./data
# Generate Prisma client with explicit OpenSSL engine
# Os dois motores do Prisma: o de processador Intel/AMD (x64) e o de ARM
# (Mac com processador Apple, Raspberry Pi, servidores ARM). Sem o segundo, a
# imagem construída num Mac M1 em diante não acha o motor e a API não sobe. O
# Prisma escolhe sozinho, na hora de rodar, o que serve para a máquina.
ENV PRISMA_CLI_BINARY_TARGETS=linux-musl-openssl-3.0.x,linux-musl-arm64-openssl-3.0.x
RUN pnpm exec prisma generate
# Rebuild native modules that were skipped due to ignore-scripts=true.
RUN pnpm rebuild bcrypt argon2
USER root
# `node` also owns the generated Prisma client dirs, so the boot-time
# `prisma generate` below can rewrite them. Without this, the client is frozen
# at image-build time — and since ./API/prisma is bind-mounted in compose, any
# schema change after the build made the running client silently stale (the
# "Unknown argument `accepted_at`" class of crash after a container recreate).
RUN mkdir -p public/uploads/imagens dist && \
    chown -R node:node public dist \
    /repo/node_modules/.pnpm/@prisma+client*/node_modules/.prisma \
    /repo/node_modules/.pnpm/@prisma+client*/node_modules/@prisma/client
USER node
RUN pnpm run build:dev  # This creates ./dist
EXPOSE 3000
# Regenerate on every boot against the bind-mounted schema, so the client
# always matches the working tree — a recreate can no longer resurrect a
# stale client. Costs a few seconds at startup, dev image only.
CMD ["sh", "-c", "pnpm exec prisma generate && pnpm run dev:watch"]

# --- Runtime stage ---
FROM base AS production
WORKDIR /repo

# Lockfile + workspace manifest, then per-package manifests, then install.
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc /repo/
COPY API/package.json /repo/API/
COPY frontend/package.json /repo/frontend/
COPY package.json /repo/
# Full install for the API filter (includes dev deps for the TS build below).
RUN pnpm install --frozen-lockfile --filter ./API

WORKDIR /repo/API
# Source for the TS build
COPY API/prisma ./prisma
COPY API/src ./src
COPY API/tsconfig.json ./tsconfig.json
COPY API/public ./public
COPY API/data ./data
# O arquivo de criação do banco e as migrações viajam dentro da imagem, em
# /repo/banco: é de lá que o deploy/vps/atualizar.sh, no servidor, sabe quais
# migrações a versão nova traz e de onde tira o SQL para aplicar. São arquivos
# públicos do repositório; a API não os usa para rodar.
COPY API/banco_de_dados/criacao_das_tabelas.sql API/banco_de_dados/migracao_*.sql /repo/banco/
# Generate Prisma client with explicit OpenSSL engine
# Os dois motores do Prisma: o de processador Intel/AMD (x64) e o de ARM
# (Mac com processador Apple, Raspberry Pi, servidores ARM). Sem o segundo, a
# imagem construída num Mac M1 em diante não acha o motor e a API não sobe. O
# Prisma escolhe sozinho, na hora de rodar, o que serve para a máquina.
ENV PRISMA_CLI_BINARY_TARGETS=linux-musl-openssl-3.0.x,linux-musl-arm64-openssl-3.0.x
RUN pnpm exec prisma generate
RUN pnpm rebuild bcrypt argon2
RUN pnpm run build

# Strip dev deps for the runtime image. This re-install purges the existing
# (full) node_modules; pnpm 10 prompts before deleting a modules dir, which
# can't be answered in Docker's no-TTY build. CI=true (scoped to this RUN only,
# so it doesn't leak into the build or the runtime container) skips the prompt.
ENV NODE_ENV=production
WORKDIR /repo
RUN CI=true pnpm install --prod --frozen-lockfile --filter ./API
WORKDIR /repo/API

USER root
RUN mkdir -p public/uploads/imagens && \
    chown -R node:node public
USER node

EXPOSE 3000
CMD ["node", "./dist/index.js"]
