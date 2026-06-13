#!/usr/bin/env bash
# audit-deps.sh
#
# Scans the workspace's dependency tree (pnpm-lock.yaml) for known
# vulnerabilities and outdated packages, and can optionally upgrade to the
# best available versions. Runnable from anywhere with pnpm — the
# `.github/workflows/ci-cd.yml` security-audit job uses this verbatim, and
# you can run it locally before/after touching dependencies.
#
# Usage:
#   scripts/security/audit-deps.sh           # report only (CI mode)
#   scripts/security/audit-deps.sh --fix     # apply upgrades + overrides
#
# Report mode runs, in order:
#   1. pnpm audit --prod    — known CVEs in runtime dependencies (gating:
#                             counts toward the exit code)
#   2. pnpm audit           — same incl. devDependencies (informational:
#                             build-time compromise matters for supply chain,
#                             but dev deps never ship to production)
#   3. osv-scanner          — cross-checks pnpm-lock.yaml against the OSV.dev
#                             database (Google), which aggregates GitHub
#                             advisories, npm advisories and more. Skipped
#                             with a notice if the binary isn't installed:
#                             https://google.github.io/osv-scanner/installation/
#   4. pnpm outdated -r     — versions newer than the lockfile pin
#                             (informational; this is what --fix would adopt)
#
# Fix mode then:
#   5. pnpm update -r       — re-resolve every range in package.json to the
#                             best version it allows. Resolution still honors
#                             .npmrc's minimum-release-age, so versions
#                             younger than 7 days are NOT adopted — by design.
#   6. pnpm audit --fix     — for vulnerabilities that can't be fixed within
#                             the declared ranges, write pnpm.overrides into
#                             the root package.json forcing patched versions.
#   7. pnpm install + setup:postinstall — apply the new lockfile and re-run
#                             the explicit Prisma/native rebuilds (install
#                             scripts stay blocked by ignore-scripts=true).
#   Review the resulting git diff (package.json + pnpm-lock.yaml) and run the
#   test suites before committing — that diff IS the supply-chain change.
#
# Behavioral analysis (not covered here): tools like Socket (socket.dev) flag
# *suspicious changes* — a dependency gaining an install script, network or
# fs access — rather than known CVEs. That runs as a GitHub App on pull
# requests; enable it on the repo rather than scripting it.
#
# Optional env (with defaults):
#   AUDIT_LEVEL   'moderate' — minimum severity that fails the gating scan
#                 (low | moderate | high | critical)
#
# Exit code: 0 if the gating scans are clean, 1 otherwise. The CI job decides
# whether that blocks the pipeline (it currently uses continue-on-error).

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

AUDIT_LEVEL="${AUDIT_LEVEL:-moderate}"
FIX=0
[ "${1:-}" = "--fix" ] && FIX=1

FAILURES=0

banner() { printf '\n=== %s ===\n' "$1"; }

banner "1/4 pnpm audit (production dependencies, gating at level: $AUDIT_LEVEL)"
if ! pnpm audit --prod --audit-level "$AUDIT_LEVEL"; then
  FAILURES=$((FAILURES + 1))
fi

banner "2/4 pnpm audit (all dependencies incl. dev — informational)"
pnpm audit --audit-level "$AUDIT_LEVEL" || true

banner "3/4 osv-scanner (lockfile cross-check against OSV.dev — gating)"
if command -v osv-scanner >/dev/null 2>&1; then
  if ! osv-scanner --lockfile="$ROOT/pnpm-lock.yaml"; then
    FAILURES=$((FAILURES + 1))
  fi
else
  echo "osv-scanner not installed — skipping. The CI job installs it; locally see"
  echo "https://google.github.io/osv-scanner/installation/"
fi

banner "4/4 pnpm outdated (newer versions available — informational)"
pnpm outdated -r || true

if [ "$FIX" -eq 1 ]; then
  banner "FIX: pnpm update -r (best in-range versions, 7-day quarantine applies)"
  pnpm update -r

  banner "FIX: pnpm audit --fix (overrides for vulns unfixable in-range)"
  pnpm audit --fix || true

  banner "FIX: reinstall + explicit postinstall rebuilds"
  pnpm install
  pnpm -r run setup:postinstall

  banner "FIX: re-running gating audit against the updated lockfile"
  if pnpm audit --prod --audit-level "$AUDIT_LEVEL"; then
    FAILURES=0
  else
    echo "Vulnerabilities remain that have no released fix — see report above."
    FAILURES=1
  fi

  echo
  echo "Done. Review 'git diff package.json **/package.json pnpm-lock.yaml'"
  echo "and run the test suites before committing."
fi

banner "Summary"
if [ "$FAILURES" -eq 0 ]; then
  echo "OK — no gating findings at level '$AUDIT_LEVEL'."
else
  echo "FAIL — $FAILURES gating scan(s) reported findings (see above)."
fi
exit "$([ "$FAILURES" -eq 0 ] && echo 0 || echo 1)"
