# Onboarding

How to bring a fresh checkout of this repo up to a working state. The
project uses **pnpm** (pinned via Corepack), with three supply-chain
hardenings baked into `.npmrc`:

| Setting | What it does |
|---|---|
| `ignore-scripts=true` | Install-time scripts (`postinstall`, etc.) don't run. A compromised dep can't execute code just because you ran install. |
| `minimum-release-age=10080` | Refuse versions younger than 7 days. Sits out the typical "compromised maintainer credentials → publish malicious patch → community detects and yanks within hours" window. |
| `save-exact=true` | `pnpm add <pkg>` writes the exact version (no `^`). Keeps caret drift out of source. |

The cost of these hardenings: a handful of packages legitimately need their
postinstall (Prisma client generation, bcrypt/argon2 native bindings,
esbuild/rollup platform binaries). We rebuild those *explicitly* via the
`setup:postinstall` scripts in each workspace's `package.json`. The
allow-list is small, visible in git, reviewable in PRs — that's the
contract.

## TL;DR — one command

```bash
git clone <repo-url> feirinha
cd feirinha
corepack enable     # one time per machine; pnpm is then auto-managed
pnpm run setup      # installs + rebuilds in both workspaces
```

If you only need one half of the stack:

```bash
pnpm run setup:api        # just the backend (Express + Prisma)
pnpm run setup:frontend   # just the frontend (Vue + Vite)
```

## What `pnpm run setup` does

1. **`pnpm install --frozen-lockfile`** at the repo root — installs every
   workspace from the consolidated `pnpm-lock.yaml`. The `--frozen-lockfile`
   flag refuses to update the lockfile, so a fresh clone gets exactly the
   versions the lockfile pins (the lockfile is in git).
2. **`pnpm -r run setup:postinstall`** — runs the allow-list of legitimate
   postinstall work in every workspace:
   - `API/`: `pnpm exec prisma generate` (creates the typed Prisma client
     from `prisma/schema.prisma`) + `pnpm rebuild bcrypt argon2` (native
     bindings).
   - `frontend/`: `pnpm rebuild esbuild rollup` (platform-specific binaries
     for Vite's bundler and build orchestrator).

## After `pnpm run setup`

A few more bits before things actually run:

### Backend (`API/`)

- A `.env` file. `cp .env.example .env` if available, otherwise copy values
  from a teammate. Required entries: `DATABASE_URL`, `SESSION_SECRET`,
  `EFI_PIX_*` (only if you exercise PIX), `SPACES_*` (only if you upload
  images), etc.
- A reachable Postgres at `DATABASE_URL`. Locally, `docker-compose up
  database` (or whatever your convention is).
- Apply the schema: `psql "$DATABASE_URL" -f banco_de_dados/criacao_das_tabelas.sql`
  from `API/`.
- Optionally seed: `pnpm --filter ./API run seed:especies` and/or
  `seed:marketplace`.
- Start the dev server: `pnpm --filter ./API run dev`.

### Frontend (`frontend/`)

- Edit `src/environment/environment.ts` and set the API URL to your local
  backend (default is fine if backend is on `localhost:3000`).
- Start the dev server: `pnpm --filter ./frontend run dev`.

## Updating deps later

```bash
pnpm --filter ./API add <pkg>            # add a new dep
pnpm --filter ./API update <pkg>         # bump within the lockfile range
pnpm --filter ./API add <pkg>@<version>  # pin to a specific version
```

If the new dep is a native module or genuinely needs its postinstall:
1. Add it to the relevant `setup:postinstall` script in
   `API/package.json` or `frontend/package.json`.
2. Document *why* in a comment so the allow-list stays auditable.

The `minimum-release-age=10080` setting means versions published in the
last 7 days are refused. If you genuinely need a brand-new release (e.g.
to pick up a security fix), you can temporarily relax it for one install:

```bash
pnpm install --minimum-release-age=0
```

## How CI / production install

The Dockerfiles enable Corepack and run `pnpm install --frozen-lockfile
--filter ./API` (or `--filter ./frontend`). The build context is the
**repo root** (not the per-package directory) so the Dockerfile can COPY
the workspace lockfile + manifest into the image. The deploy script
(`scripts/deploy/build-and-push.sh`) handles this — you shouldn't need to
think about it.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `pnpm: command not found` | Corepack not enabled | `corepack enable` (one-time per machine) |
| `ERR_PNPM_LOCKFILE_NOT_FOUND` running from a subdir | pnpm needs the workspace root | `cd` to the repo root and re-run |
| `Cannot find module '@esbuild/linux-x64'` (or similar) | esbuild postinstall skipped, never rebuilt | `pnpm --filter ./frontend run setup:postinstall` |
| `bindings.node was compiled against a different Node.js version` | Native module built for a different Node | `pnpm --filter ./API run setup:postinstall` |
| `Cannot find module '@prisma/client'` exports / types stale | Prisma client never generated | `pnpm --filter ./API exec prisma generate` |
| `ERR_PNPM_OUTDATED_LOCKFILE` after pulling someone's changes | They added a dep; lockfile-version mismatch | `pnpm install` (no `--frozen-lockfile`) to refresh, then commit |
| Some package complains a peer isn't found | pnpm's strict isolation surfaced a phantom dep | Add the package to that workspace's deps, or add `public-hoist-pattern[]=<pkg-name>` to root `.npmrc` |
| `EACCES` somewhere in `node_modules` | Previous install ran as a different user (often `sudo`) | `rm -rf node_modules && pnpm install` |

## Background — why these protections

We default to "scripts disabled + minimum release age" because the threat
model is *a compromised transitive dep can run arbitrary code on your dev
machine and CI runners.* The ecosystem incidents that exploited this
pattern in recent years: `event-stream`, `ua-parser-js`, `node-ipc` (the
war-related wiper), the `qix` debug/chalk maintainer takeover, the recent
`solana/web3.js` mining attack. All of them propagated through
`postinstall` lifecycle scripts, most got published from compromised
maintainer credentials, and most were detected and yanked within
hours-to-days of publication. The combined effect of `ignore-scripts` +
`minimum-release-age` is to defeat both vectors.

If a new dep you add fails at runtime because its postinstall was skipped,
the fix is to add `pnpm rebuild <pkg>` to the right `setup:postinstall`
script — never to remove `ignore-scripts=true`. Document *why* each
rebuild is necessary in the script's leading comment so the list stays
understandable six months from now.

## Why pnpm (not npm)

- `minimum-release-age` is a pnpm feature; vanilla npm doesn't support it.
- pnpm's symlinked `node_modules` catches phantom deps (your code
  accidentally importing a transitive of something) at install time
  instead of in production.
- The content-addressable global store saves significant disk space when
  you have multiple checkouts.
- The workspace handling is native and well-designed; this repo is a
  natural workspace (API + frontend + root orchestration).
