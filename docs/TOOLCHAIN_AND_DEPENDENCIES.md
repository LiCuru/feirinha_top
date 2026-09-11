# Toolchain & Dependency Management — A Learner's Guide

> Revisado em 2026-09-11: cadeia de deploy sem `kubectl` (não há cluster), imagem de produção do front serve com `serve` (não nginx), versões de Node por Dockerfile, e as 5 vulnerabilidades do §15 já corrigidas via `pnpm.overrides`.

This document explains how this project builds, installs, and secures its
JavaScript dependencies — and the tools behind all of it. It was written to be
read top to bottom by someone newer to the Node/pnpm ecosystem, but each
section also stands alone as a reference.

The running example throughout is this repo: a pnpm **workspace** with two real
packages — `API/` (Express + Prisma backend) and `frontend/` (Vue 3 + Vite) —
coordinated by a root `package.json`.

---

## Table of contents

1. [The big picture: what a toolchain is](#1-the-big-picture-what-a-toolchain-is)
2. [Node and pnpm: who does what](#2-node-and-pnpm-who-does-what)
3. [`package.json`: the manifest](#3-packagejson-the-manifest)
4. [The lockfile: what's *actually* installed](#4-the-lockfile-whats-actually-installed)
5. [`^` carets, ranges, and pinning](#5--carets-ranges-and-pinning)
6. [`--frozen-lockfile`](#6---frozen-lockfile)
7. [corepack and the pnpm shim](#7-corepack-and-the-pnpm-shim)
8. [One source of truth for a whole workspace](#8-one-source-of-truth-for-a-whole-workspace)
9. [`npx`, `pnpm exec`, and `pnpm dlx`](#9-npx-pnpm-exec-and-pnpm-dlx)
10. [`prisma generate`: code generated from your schema](#10-prisma-generate-code-generated-from-your-schema)
11. [Native modules: `pnpm rebuild bcrypt argon2` (and esbuild/rollup)](#11-native-modules-pnpm-rebuild)
12. [How Vite works](#12-how-vite-works)
13. [Supply-chain security in this repo](#13-supply-chain-security-in-this-repo)
14. [Is a 7-day quarantine enough?](#14-is-a-7-day-quarantine-enough)
15. [The dependency-audit script](#15-the-dependency-audit-script)

---

## 1. The big picture: what a toolchain is

A **toolchain** is the set of tools that take your work from source code to a
running result, where each tool's output feeds the next — like links in a chain.

The name is literal in its origin: a C compiler toolchain is preprocessor →
compiler → assembler → linker, each consuming what the previous one produced.
Today it broadly means "all the tooling a project needs to be built, tested, and
shipped."

This repo's **frontend** chain, for example:

```
nvm (picks Node version)
  → corepack (picks pnpm version)
    → pnpm (installs dependencies per the lockfile)
      → Vite (bundles the Vue code, using esbuild + rollup inside)
        → Docker (packages the output into an image)
          → docker compose (runs it — locally today; on the pilot VPS in 2027.
            The `k8s/` manifests and `kubectl` path are kept but no cluster exists)
```

The **API** chain swaps the middle: `tsc` compiles TypeScript and Prisma
generates the database client.

Two practical consequences of seeing it as a chain:

- **Versions matter at every link.** A chain is only reproducible if each link
  is pinned. This repo pins Node (`.nvmrc`), pnpm (`packageManager`), every
  dependency (`pnpm-lock.yaml`), and the Docker base images (`node:22-alpine3.21`
  for the API; `node:24.3-alpine` builds the frontend, `node:22.11.0-alpine` serves it).
  Note the drift: `API/.nvmrc` still says `18.18.0` while the images run Node 22/24.
- **A break anywhere breaks everything downstream.** If install fails, nothing
  after it — tests, builds, deploys — can run.

When people say "the toolchain is the same locally and in CI," they mean both
environments run the same chain with the same pinned versions.

---

## 2. Node and pnpm: who does what

These sit at different layers. The one-line version:
**Node runs your code; pnpm fetches the code other people wrote that yours
depends on.**

### Node.js — the runtime

JavaScript doesn't run on its own — something has to read the source and execute
it. In the browser that's the browser; everywhere else it's **Node**. Every
JavaScript process in this project is ultimately `node` executing a script: the
Express API in production, Vite bundling the frontend, Jest and Vitest running
tests, `tsc` compiling TypeScript.

When `API/.nvmrc` says `18.18.0` or the Dockerfile says `node:22-alpine`, that's
pinning the **engine** itself: which language features exist, how fast it runs,
which built-in APIs are available.

### pnpm — the package manager

Your code imports things you didn't write — Express, Vue, Prisma, bcrypt.
Something has to read `package.json`, figure out the full dependency tree
(Express alone pulls in dozens of transitive dependencies), download the right
versions from the npm registry, and arrange them in `node_modules` where Node's
`import`/`require` can find them. That's **pnpm's** job, plus the bookkeeping:
recording exact versions in `pnpm-lock.yaml`, running package scripts
(`pnpm test` is just "look up `test` in package.json and run it"), and enforcing
the `.npmrc` policies.

### How they relate

pnpm is *itself* a JavaScript program that Node executes. That's why corepack (a
Node component) can manage it, and why pnpm versions have minimum Node
requirements. They're pinned separately: `.nvmrc`/Dockerfile choose the engine,
`packageManager` chooses the dependency manager.

A typical workflow touches them in this order:

```
corepack picks pnpm → pnpm installs into node_modules → pnpm hands off to Node
(pnpm dev → node running Vite/nodemon) → Node executes your app, resolving every
import from what pnpm laid out
```

After that handoff, pnpm is out of the picture — in production the container only
needs Node and the already-installed `node_modules`.

> **Side note:** pnpm is one of three common package managers. `npm` ships with
> Node by default; `yarn` and `pnpm` are alternatives. This repo migrated from
> npm to pnpm — pnpm's lockfile is `pnpm-lock.yaml` (npm's was
> `package-lock.json`).

---

## 3. `package.json`: the manifest

`package.json` is a package's **manifest** — the file that declares what this
chunk of code *is*, what it needs, and what you can do with it. Everything else
in the toolchain reads it. It declares four kinds of things:

- **Identity** — name, version, `private: true` ("never publish this to the
  registry").
- **Dependencies** — the packages your code imports, split into `dependencies`
  (needed at runtime — Express, Prisma client) and `devDependencies` (needed
  only to build/test — TypeScript, Jest, Vite). This is the *input* pnpm
  resolves; the lockfile is the *output*.
- **Scripts** — named commands, the project's verb list. `pnpm test` looks up
  `"test"` in package.json and runs whatever string is there. This is also where
  a project encodes its own procedures, like `setup:postinstall`.
- **Tooling config** — `packageManager` (corepack reads it), `engines`
  (compatible Node versions), and the `pnpm.overrides` block at the root that
  pins `@types/express` versions.

This repo has **three** package.json files because each workspace member is a
package: the root (no real code — just shared scripts and config) plus `API/`
and `frontend/`. The lockfile, though, is **shared** (see §8).

---

## 4. The lockfile: what's *actually* installed

If `package.json` is the **wish**, `pnpm-lock.yaml` is **what really happened.**

It records the resolved version of **every package in the entire tree** — not
just your direct dependencies, but their dependencies, all the way down. Your
package.json files name maybe a hundred direct deps; the lockfile pins over a
thousand. For each one it stores:

- the exact resolved version,
- the **specifier** it satisfied (so staleness can be detected),
- an **integrity hash** — a fingerprint of the package contents, so a tampered
  copy from the registry fails the checksum and won't install.

That's why the lockfile is huge while package.json is small, and why it **must
be committed to git**: it *is* the dependency state of the project. Reviewing a
lockfile diff in a PR is literally reviewing what code enters your supply chain.

> **Precision:** the lockfile records what was *resolved*; `node_modules` is what
> is *actually loaded* at runtime. They match as long as installs happen from the
> lockfile — which is exactly what `--frozen-lockfile` (§6) guarantees.

---

## 5. `^` carets, ranges, and pinning

A common misconception: "`^4.21.2` pins the version to 4.21.2." It does not.

The `^` makes it a **range**, not a number. `^4.21.2` means "any version from
4.21.2 up to (but not including) 5.0.0." The number after `^` is the *floor* of
an acceptable window, not a pin. (Semver convention: upgrades within the same
major version are supposed to be backward-compatible.)

A real example from this repo. `API/package.json` says:

```json
"express": "^4.21.2"
```

but the lockfile recorded:

```yaml
express:
  specifier: ^4.21.2   # what package.json asked for
  version: 4.22.2      # what actually got installed
```

The pinned version is **4.22.2**, not 4.21.2. Here's the layering:

1. **package.json sets the window** (`^4.21.2`).
2. **A non-frozen install picks one point** inside the window — the newest
   version available at that moment — and **writes it into the lockfile**.
3. **The lockfile pins that point.** Frozen installs reproduce it forever, until
   someone deliberately runs `pnpm update` or `pnpm add` and commits the new
   lockfile.

> **This repo's twist:** the `.npmrc` sets `save-exact=true`, so any *future*
> `pnpm add <pkg>` writes the exact version with **no** `^`. The ~100 existing
> carets predate the hardening; the lockfile's pinning makes them mostly
> harmless.

---

## 6. `--frozen-lockfile`

This is a **flag** — an option you append to a command to change its behavior.
Nothing to install; it's handled by code pnpm already contains. (Same mechanism
as `ls -l` or `vitest --version`.)

It changes how `pnpm install` treats the lockfile:

- A **plain** `pnpm install` treats the lockfile as a *suggestion with repair
  rights*: if package.json and the lockfile disagree, pnpm quietly re-resolves
  the difference and **rewrites the lockfile**. Convenient on a dev machine.
- **`--frozen-lockfile`** revokes that: install exactly what the lockfile says,
  byte for byte, and if package.json and the lockfile are out of sync, **fail
  loudly** instead of fixing it. The lockfile becomes read-only.

Why you want it everywhere outside active development:

1. **Reproducibility** — CI, Docker, and fresh clones get the *identical* tree
   that was tested and committed, not whatever the registry resolves to today.
2. **Catching mistakes** — if someone edits package.json but forgets to update
   the lockfile, CI fails immediately instead of silently resolving unreviewed
   versions.
3. **Supply-chain hygiene** — the only moment new code can enter is an
   intentional, diff-reviewable lockfile change.

Mechanically it skips the resolution phase entirely (you'll see
`Lockfile is up to date, resolution step is skipped`) and downloads the listed
packages by their recorded URLs, verifying each integrity hash.

**The intended split:** humans run plain `pnpm install` / `pnpm add` when
*deliberately changing* dependencies and commit the lockfile diff; every
automated or setup context runs frozen. pnpm even enables frozen behavior by
default when it detects CI.

In this repo, `--frozen-lockfile` appears at every install point: both CI test
jobs, the root `setup` script, and each package's own `setup` script.

---

## 7. corepack and the pnpm shim

A **shim** is a small stand-in executable that sits where a real program would
be; its only job is to figure out *which* real program to run, then hand over.

Node ships with a tool called **corepack** that manages package-manager
versions. When enabled (`corepack enable`), it places fake `pnpm` (and `yarn`)
executables on your PATH. On this machine:

```
~/.nvm/versions/node/v24.11.1/bin/pnpm -> ../lib/node_modules/corepack/dist/pnpm.js
```

That `pnpm` is **not pnpm** — it's a corepack script wearing pnpm's name. Every
time you type `pnpm`:

1. The shim looks for the nearest `package.json` with a `packageManager` field,
   walking **up** from your current directory.
2. It finds `"packageManager": "pnpm@10.34.3"` at the repo root.
3. It checks corepack's cache for that exact version — downloading it from the
   registry on first use (that's the `Corepack is about to download…` message).
4. It executes the real pnpm 10.34.3, passing your arguments through. From there
   the shim is invisible.

**The payoff:** nobody "installs pnpm 10" globally — there's no globally
installed pnpm at all. The shim re-decides the version on every invocation based
on the repo you're standing in. A version mismatch can't happen silently because
the shim verifies the requested version (including its integrity hash if you pin
one, e.g. `pnpm@10.34.3+sha512.…`).

Same trick elsewhere in the toolchain: `nvm` shims `node`; `node_modules/.bin/`
entries are shims that let `pnpm test` find locally installed CLIs like
`vitest`.

---

## 8. One source of truth for a whole workspace

How can a single `packageManager` field at the root govern both `API/` and
`frontend/`? Two mechanisms layered together.

**Corepack's upward search** (from §7): the shim walks *up* the tree to the
nearest `packageManager` field. Neither `API/package.json` nor
`frontend/package.json` declares one, so from anywhere in the repo the search
lands on the root's `pnpm@10.34.3`. If a sub-package *did* declare its own, it
would shadow the root — which is exactly why keeping the field root-only makes it
a single source of truth.

**The workspace makes them one installation, not two projects.**
`pnpm-workspace.yaml` lists `API` and `frontend` as members of one coordinated
set: one resolution pass, one `pnpm-lock.yaml`, one root `.npmrc`, one shared
package store. The sub-packages keep their own package.json for *dependencies
and scripts*, but they don't independently choose tooling. Running
`pnpm --version` from inside either directory prints `10.34.3`.

The same root field feeds the other environments too:

- **Docker** — both Dockerfiles run `corepack enable` and copy the root
  package.json into the image.
- **CI** — `pnpm/action-setup@v4` with no `version:` input reads the
  `packageManager` field from the checked-out root package.json.

So bumping that one line in the root package.json moves local dev, both
sub-packages, CI, and the Docker images to a new pnpm version simultaneously.

---

## 9. `npx`, `pnpm exec`, and `pnpm dlx`

Package managers *install* packages, but many packages are command-line *tools*
(`prisma`, `vite`, `jest`, `tsc`). Their executables don't land on your PATH —
they land in `node_modules/.bin/`, which your shell doesn't search. So typing
`prisma generate` fails even though Prisma is installed.

**`npx`** (npm's tool runner) bridges this with a two-step lookup:

1. **Installed locally?** If `node_modules/.bin/prisma` exists, run it.
2. **Not installed?** Download the package into a temporary cache, run it once,
   leave the project untouched (e.g. `npx create-vite my-app`).

> **Security note on mode 2:** `npx <name>` will fetch and execute arbitrary
> registry code, so a typo (`npx primsa`) can run a squatter's package. Prefer
> explicitly installed tools.

Since this repo uses pnpm, the two modes are split into explicit commands:

- **`pnpm exec prisma generate`** — run from `node_modules/.bin` only; errors if
  not installed. (Inside package.json scripts you don't even need the prefix —
  scripts get `node_modules/.bin` on their PATH automatically, which is why
  `API`'s `setup:postinstall` can just say `prisma generate`.)
- **`pnpm dlx <pkg>`** — the download-and-run-once mode.

**The layering across the whole toolchain:**

```
Node          executes JavaScript
  pnpm        installs packages and pins versions
    corepack  pins pnpm itself
      npx / pnpm exec   thin convenience layer for invoking the executables
```

---

## 10. `prisma generate`: code generated from your schema

Prisma is the API's database toolkit, and it works **schema-first**:
`API/prisma/schema.prisma` describes your tables and relations in Prisma's own
language. From that file, `prisma generate` produces the **Prisma Client** — a
TypeScript library, custom-built for *your* schema, placed inside
`node_modules/@prisma/client`.

When API code writes:

```ts
prisma.usuario.findUnique({ where: { email } })
```

…that `usuario` method, its argument types, and the shape of what it returns all
exist because `generate` created them from the schema. The payoff is type-safety
end to end: rename a column in the schema, regenerate, and `tsc` immediately
flags every line still using the old name. (`generate` also wires up the query
engine — a native binary that talks to Postgres — which is why the Dockerfile
installs OpenSSL libraries.)

**Why you see it run explicitly all over this repo:** the generated client
*isn't in the registry package* — it can't be, since it's derived from your
schema. A fresh `pnpm install` gives you an empty shell. Normally Prisma hooks
generation onto a postinstall script, but this repo's `.npmrc` blocks all
install scripts for safety (see §11). So generation runs explicitly — it's the
first half of `API`'s `setup:postinstall`
(`prisma generate && pnpm rebuild bcrypt argon2`).

Forget it and you get the classic symptom: install succeeds, but every Prisma
import fails or types are missing — nothing is *broken*, just not yet generated.

---

## 11. Native modules: `pnpm rebuild`

<a id="11-native-modules-pnpm-rebuild"></a>

`pnpm rebuild bcrypt argon2` re-runs the install-time build scripts for exactly
those two packages — the scripts the `.npmrc` deliberately blocked during
install.

### Why these packages need building

bcrypt and argon2 are **password-hashing libraries**, and hashing is
deliberately CPU-punishing, so both are written in C/C++ as **native addons**:
compiled machine code Node loads alongside JavaScript. Compiled code is
platform-specific (a Linux x64 binary won't run on a Mac), so the registry ships
these as *source plus a build recipe*. The recipe runs as an `install` lifecycle
script: when the package lands in `node_modules`, it downloads or compiles a
`.node` binary matching your platform and Node version. Without it,
`require('bcrypt')` throws — there's literally no executable code behind it.

### The collision with this repo's security posture

`.npmrc` sets `ignore-scripts=true`: *never run any package's lifecycle scripts
during install.* That's supply-chain hardening — a malicious package can't
execute code on your machine just because it got installed. But it blocks the
*legitimate* build scripts too, leaving bcrypt and argon2 as empty shells.

`pnpm rebuild bcrypt argon2` is the **surgical exception**: "run the build
scripts for *these named packages only*, now, deliberately." It's consent-based
rather than automatic. The repo trusts a hand-picked list of five:

| Package          | Why native            | Where rebuilt                |
|------------------|-----------------------|------------------------------|
| bcrypt, argon2   | hashing must be *slow* | API `setup:postinstall`      |
| esbuild, rollup  | builds must be *fast* | frontend `setup:postinstall` |
| (Prisma client)  | generated from schema | via `prisma generate`, §10   |

### esbuild and rollup — the frontend's two build engines

These are the engines *inside* Vite (§12):

- **esbuild** — written in Go, compiled to a native executable, 10–100× faster
  than JS equivalents. Vite uses it where humans feel latency: stripping
  TypeScript types on save, pre-bundling dependencies, powering Vitest's on-the-
  fly transforms. (This is why CI must rebuild it even just to run `pnpm test`.)
- **rollup** — slower but thorough; Vite uses it for production builds.
  Tree-shaking (deleting unused code), code-splitting, hashed filenames. Rollup
  v4+ ships a compiled Rust parser, hence also native.

So: the API's native modules exist because hashing must be *slow on purpose*; the
frontend's exist because builds must be *fast on purpose*. Operationally
identical — blocked at install, rebuilt by consent.

> **Verification matters here.** pnpm 10 changed how build scripts are gated, so
> after the pnpm 10 upgrade we didn't trust the "Done" output — we loaded each
> module and ran a real hash / transform through it to confirm the compiled
> binaries were actually present and working.

---

## 12. How Vite works

Vite's core trick: **in development it barely builds anything** — it exploits the
fact that modern browsers natively understand `import` statements, and does real
work only at the last possible moment.

### Dev mode: a transform-on-demand server

Older tools (webpack) bundled the *entire* app before showing you anything, so
start-up time grew with app size. Vite inverts this. `pnpm dev` starts a small
HTTP server almost instantly, having processed nothing. Then:

1. The browser loads `index.html`, sees
   `<script type="module" src="/src/main.ts">`, and requests that file.
2. Vite transforms *that one file* on the fly (esbuild strips TypeScript types)
   and serves it.
3. The browser reads its imports, requests those files, each transformed when
   asked.

Your app effectively bundles itself lazily, one module at a time, driven by what
the browser actually needs. Open the login page and only its modules get touched.

Two supporting mechanisms:

- **Dependency pre-bundling** — libraries are many small files too (Vue is
  hundreds of internal modules); fetching each separately would crawl. On first
  run, esbuild collapses each dependency into one file, cached in
  `node_modules/.vite/`.
- **Plugins handle non-JavaScript** — browsers don't speak `.vue`. The Vue
  plugin intercepts `.vue` requests and compiles each single-file component
  (template → render function, `<script setup>` → component code, `<style>`
  injected), still per-file, on demand.

**Hot Module Replacement (HMR)** keeps a WebSocket open to the browser; on save,
Vite pushes just the recompiled module and the Vue plugin swaps the component in
place, preserving app state. No reload, no rebuild — there was never a bundle to
rebuild.

### Production mode: a real bundle after all

The lazy approach is wrong for deployment — real users shouldn't fetch hundreds
of files. So `pnpm build` switches engines: **rollup** ingests the whole app,
tree-shakes, code-splits, minifies, and emits static files into `dist/` with
content-hashed names. In this repo that happens inside the production Dockerfile;
the result is just files served by a tiny static server (`serve`, pinned in
`frontend/dockerfile_production/Dockerfile`) — **Vite doesn't exist in production**.
(Contrast the API, where Node runs as a live server in its container.)

Vitest reuses the dev half: it runs tests through Vite's transform pipeline,
which is why tests import `.vue` components with zero extra config.

> **Honest trade-off:** dev serves unbundled modules while production serves a
> rollup bundle, so the two paths aren't byte-identical. Rare bugs appear only in
> the production build — which is why "works in dev" isn't the final word, and
> why CI building the real image matters.

---

## 13. Supply-chain security in this repo

The `.npmrc` and related config form a layered defense. Each layer covers a
different gap:

| Layer | Setting / mechanism | What it stops |
|-------|--------------------|----------------|
| Block install-time code | `ignore-scripts=true` | A package executing code merely because it was installed. The most common malware *payload*. |
| Quarantine new versions | `minimum-release-age=10080` (7 days) | Adopting a freshly-published malicious version before the community spots and yanks it. |
| Reproducible installs | `--frozen-lockfile` everywhere automated | Unreviewed versions silently entering between deliberate updates. |
| Visible versions | `save-exact=true` | `^` ranges creeping back into package.json and obscuring git diffs. |
| Surgical native builds | `public-hoist-pattern` + explicit `pnpm rebuild` | Going `shamefully-hoist=true` and masking all phantom deps. |
| Known-CVE scanning | the audit script (§15) | Vulnerable packages *already* in the lockfile. |

> The `minimum-release-age` setting requires pnpm 10.16+ — pnpm 9 silently
> ignored it, so the quarantine only became active with the pnpm 10 upgrade.

The one gap this repo does **not** yet cover: runtime-malicious code with no CVE
yet — malware that executes when *imported* (not installed), before anyone has
flagged it. That's the niche **behavioral analysis** fills (see §14).

---

## 14. Is a 7-day quarantine enough?

Short answer: it defeats the *most common* attack and not all of them. It's a
good layer precisely because the repo doesn't rely on it alone.

### What 7 days reliably catches

The dominant npm attack is loud and fast: a maintainer's credentials get
phished, the attacker publishes a malicious version of a *popular* package, and
the ecosystem notices quickly (many eyes, diff-watching bots, security vendors).
Recent real cases fit this shape — the chalk/debug account compromise was caught
within **hours**; the Shai-Hulud worm within **days**. For this class, 7 days is
genuinely strong: by the time you'd adopt the version, it's already deleted.

### What it does *not* catch

- **Slow-burn, targeted attacks.** event-stream (2018) sat in the registry ~2.5
  **months** because the payload only triggered against one specific target. The
  XZ backdoor (2024, not npm) was a multi-*year* social-engineering play. A
  patient attacker just waits out any fixed window.
- **Typosquats / brand-new malicious packages.** The quarantine gates *versions*
  younger than 7 days; a typosquat published two months ago passes it.
- **Anything already in your tree.** The quarantine gates *future resolution*,
  not what's already pinned. (That's what the audit script is for.)

### The trade-off you're buying

Quarantines delay *fixes* too. When the next critical CVE drops, its patch is
also under 7 days old — resolution refuses it for up to a week, during which you
sit knowingly vulnerable. That's the argument *against* a longer window (30/90
days): you'd shrink an already-small malware window while sitting on known CVEs
much longer. The escape hatch: manually pinning an exact version in package.json
bypasses the age check, so an urgent patch can be adopted deliberately.

### Verdict

7 days is a well-chosen, industry-sweet-spot default — think of it as cutting the
probability of one attack class, not a guarantee. The layers cover each other's
gaps (§13). The highest-value *next* step isn't a longer window — it's
**behavioral scanning on PRs** (e.g. Socket as a GitHub App, which flags a
dependency that suddenly gains an install script or network access) plus keeping
the dependency count lean, since every one of the 1,000+ packages is attack
surface.

---

## 15. The dependency-audit script

`scripts/security/audit-deps.sh` scans the workspace's dependency tree for known
vulnerabilities and outdated packages, and can optionally upgrade to the best
available versions. It follows the repo's convention (the workflow installs
tools; the script owns the logic) and is runnable both locally and from the CI
`security-audit` job.

### Report mode (default — what CI runs)

```bash
scripts/security/audit-deps.sh
```

Runs four scans:

1. **`pnpm audit --prod`** — known CVEs in *runtime* dependencies. **Gating**
   (counts toward the exit code).
2. **`pnpm audit`** — same, including devDependencies. Informational (dev deps
   never ship to production).
3. **`osv-scanner --lockfile pnpm-lock.yaml`** — cross-checks the lockfile
   against Google's OSV.dev database (aggregates GitHub + npm advisories and
   more). Gating. Skipped with a notice if the binary isn't installed.
4. **`pnpm outdated -r`** — versions newer than the lockfile pin. Informational;
   this is what `--fix` would adopt.

Exits non-zero if a gating scan reports findings. The CI job keeps
`continue-on-error: true`, so findings are surfaced without blocking the pipeline
(tighten this later if you want a hard gate).

### Fix mode

```bash
scripts/security/audit-deps.sh --fix
```

After reporting, it:

5. **`pnpm update -r`** — re-resolves every range to the best version it allows.
   **Still honors the 7-day `minimum-release-age`**, so versions younger than a
   week are *not* adopted — by design.
6. **`pnpm audit --fix`** — for vulns unfixable within declared ranges, writes
   `pnpm.overrides` into the root package.json forcing patched versions.
7. **`pnpm install` + `pnpm -r run setup:postinstall`** — applies the new
   lockfile and re-runs the explicit Prisma/native rebuilds (install scripts stay
   blocked).

> **Review before committing.** The resulting `package.json` + `pnpm-lock.yaml`
> diff *is* the supply-chain change. Run both test suites before committing —
> especially because `pnpm audit --fix` can force *major*-version bumps via
> overrides, which may break APIs.

### What it deliberately doesn't do

**Behavioral analysis** (Socket-style: flagging a dependency that gains an
install script, network, or filesystem access — *suspicious change* rather than
known CVE) runs as a GitHub App reviewing PR diffs. It needs a socket.dev account
and can't be usefully scripted, so the script documents it as the recommended
complement rather than pretending to run it. See §14.

### First-run findings (for reference)

The first run flagged **5 vulnerabilities in production dependencies**, confirmed
identically by both pnpm audit and osv-scanner:

| Package | Via | Severity | Fixed in |
|---------|-----|----------|----------|
| shell-quote 1.8.3 | concurrently | critical (9.2) | 1.8.4 |
| node-fetch 1.7.3 | transitive | high (8.8) | 2.6.7 |
| effect 3.18.4 | — | high (7.4) | 3.20.0 |
| uuid 9.0.1 | — | high (7.5) | 11.1.1 |
| joi 17.13.3 | — | medium (5.3) | 18.2.1 |

All five have released fixes, but uuid and joi sit behind *major*-version bumps
that `pnpm update` won't cross on its own — `pnpm audit --fix` would force them
via overrides, so run the tests after.

**Status (2026-09):** all five are now forced to patched versions through the
`pnpm.overrides` block in the root `package.json` (`node-fetch`, `effect`, `uuid`,
`shell-quote`, `joi`). The same block documents a *deferred* esbuild override
(advisory fixed only in a release younger than the 7-day gate — see the
`//esbuild-override` note there).
