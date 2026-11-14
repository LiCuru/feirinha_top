# ZARC Import Guide — Loading the Current Crop Coverage

> Revisado em 2026-11-05 (D85): a tabela `especie` saiu do sistema. Tudo o que abaixo fala em `especie.zarc_crop_code`, `especie_id`, `map-especie-zarc.ts` ou `/auth/zarc/avaliar` é histórico: o ZARC agora lê só o próprio catálogo (`zarc_recomendacao.zarc_crop_code`), e o front usa `/auth/zarc/culturas`, `/auth/zarc/risco-anual?crop=`, `/auth/zarc/o-que-plantar` e `/auth/zarc/municipios`.

> Revisado em 2026-09-10: cron do `refresh-zarc.sh` não está instalado no host dev (rodar à mão); acrescentados os passos `map-especie-zarc.ts` e `import-municipios.ts` que completam a carga.

How to use `scripts/import-zarc.ts` to populate `zarc_recomendacao` (and seed
`municipio`) with the crops MAPA has zoned **from this last year onward** — the
safras that reflect the current and upcoming planting catalogue.

> The companion `scripts/refresh-zarc.sh` only loads the *current + next* annual
> safra plus the perennial file. This guide loads a slightly wider window — the
> last year's safra plus everything ahead of it — as a one-time import;
> `refresh-zarc.sh` then keeps it current.

---

## 1. What the script does

`import-zarc.ts` reads one official MAPA "Tábua de Risco" CSV (Zoneamento
Agrícola de Risco Climático) and loads it into `zarc_recomendacao`, seeding the
`municipio` table from the IBGE geocódigos in the file.

Two ways to give it a file:

```bash
# (a) a CSV already on disk
pnpm exec ts-node scripts/import-zarc.ts <path-to-csv>

# (b) resolve + download a safra from the open-data catalog (CKAN)
pnpm exec ts-node scripts/import-zarc.ts --download <safra>
```

Each crop is published per **safra** (crop year). A single safra file only
contains the crops zoned for that year, so you import the recent safras —
**this last year and every safra ahead of it** — to cover the current catalogue.

---

## 2. Prerequisites

1. **Run from the `API/` directory** (the script resolves `src/` paths relative
   to itself, and `pnpm exec ts-node` needs `API/tsconfig.json`):

   ```bash
   cd "API"
   ```

2. **`DATABASE_URL` must be exported.** The script checks it *before anything
   else*, so **every** command below — including the discovery command in
   Section 4 — fails without it. Pick the option matching the database your app
   actually runs against, and `export` it as its **own** command:

   **Option A — dockerised app database** (`ecde_db`, used by the Docker `api`
   container). The password is a Docker secret, so build the URL the way
   `refresh-zarc.sh` does — copy these three lines verbatim:

   ```bash
   PW="$(docker exec database cat /run/secrets/db-password)"
   ENC="$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$PW")"
   export DATABASE_URL="postgresql://ecde_user:${ENC}@localhost:5432/ecde_db"
   ```

   **Option B — local dev database** (`ecde_database`, from `API/.env` — used
   when you run the API directly with `pnpm dev`, not in Docker). The link is
   fixed, so just export it literally:

   ```bash
   export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ecde_database"
   ```

   > Do **not** import into the test database (`.env.test` → `ecde_db` on a test
   > role): it is wiped before every test run, so the data would not survive.

   Either way, confirm it took before continuing:

   ```bash
   [ -n "$DATABASE_URL" ] && echo "DATABASE_URL ok" || echo "DATABASE_URL ainda vazia"
   ```

3. Internet access — `--download` calls the MAPA open-data portal
   (`dados.agricultura.gov.br`).

---

## 3. Why import multiple files

- The importer is **idempotent per safra**: re-running a file *replaces* only
  the safras inside it, never duplicating. Importing many files therefore
  **accumulates** — `2025/2026`, then `2026/2027`, then `perene` all coexist.
- Different safras include different crops (MAPA adds crops progressively), so
  importing this last year plus the ones ahead captures the current catalogue.
- The perennial file (`perene`) is special: it carries the perennial,
  oleicultura and "sem safra" crops — three categories in one file. Any of the
  specs `perene`, `olericola`, `sem-safra` resolves to it.

**Target coverage = every safra from this last year onward + the perennial file.**

---

## 4. Step 1 — discover the available safra files

With `DATABASE_URL` exported (Section 2 — **required even here**), ask the
catalog what exists by passing a spec that matches nothing. The script fails and
prints every CSV resource it found:

```bash
pnpm exec ts-node scripts/import-zarc.ts --download list
```

Example output (the exact safras grow over time):

```
❌ Erro na importação: Error: Nenhum arquivo encontrado para "list". Recursos disponíveis:
  Tábua de risco - Safra 2016/2017
  Tábua de risco - Safra 2017/2018
  ...
  Tábua de risco - Safra 2025/2026
  Tábua de risco - Perene, Olerícola e Sem Safra
  Tábua de risco - Safra 2026/2027
```

Note every annual `YYYY/YYYY` listed — those are your import targets. If instead
you see `DATABASE_URL não definida no ambiente.`, go back to Section 2 — the
script never reaches the catalog without it.

---

## 5. Step 2 — import this last year and ahead

Run one `--download` per safra from Step 1 whose start year is **this last year
or later** (current year − 1 and ahead), **plus `perene`**. As of 2026 that is:

```bash
pnpm exec ts-node scripts/import-zarc.ts --download 2025/2026
pnpm exec ts-node scripts/import-zarc.ts --download 2026/2027
pnpm exec ts-node scripts/import-zarc.ts --download perene
```

`<safra>` accepts `2026/2027` or `2026-2027` (hyphen or slash).

After each file the script prints a summary:

```
✅ Importação concluída:
   safras:        2025/2026
   linhas CSV:    1.284.301
   recomendações: 1.190.557
   municípios:    5.570
   ignoradas:     12
```

---

## 6. One-command bulk import

**Recommended default.** This block imports **every annual safra from this last
year onward** (start year ≥ current year − 1) plus the perennial file (perene /
olerícola / sem-safra). Recent safras carry the current crop catalogue; older
ones are superseded zoning and are skipped. To load *every* safra ever published
instead, drop the year filter (see the comment in the block).

Run it from `API/`. It is safe to paste into an interactive shell — it aborts
cleanly (without closing your terminal) if anything is wrong:

```bash
if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERRO: exporte DATABASE_URL primeiro — veja a Seção 2." >&2
else
  # Keep only safras whose start year is this last year or later (current
  # year − 1 and ahead), so the set always tracks "this last year and ahead"
  # with no manual edits. Drop the `awk` filter to load every safra published.
  CUTOFF=$(( $(date +%Y) - 1 ))
  SAFRAS=$(pnpm exec ts-node scripts/import-zarc.ts --download list 2>&1 \
    | grep -oE '[0-9]{4}/[0-9]{4}' | sort -u \
    | awk -F/ -v c="$CUTOFF" '$1 >= c')

  if [ -z "$SAFRAS" ]; then
    echo "ERRO: nenhuma safra listada — catálogo fora do ar, ou DATABASE_URL inválida." >&2
  else
    # `while read` (NOT `for S in $SAFRAS`): zsh does not word-split unquoted
    # variables, so a for-loop would pass the whole multi-line list as a single
    # argument. Reading line by line works the same in bash and zsh.
    printf '%s\nperene\n' "$SAFRAS" | while read -r S; do
      echo "=== importando $S ==="
      pnpm exec ts-node scripts/import-zarc.ts --download "$S" \
        || echo "AVISO: '$S' falhou — veja o erro logo acima."
    done
  fi
fi
```

Each step prints its own summary. A step that genuinely fails — e.g. a safra
MAPA has not published yet — is reported and the loop continues with the rest.
The `DATABASE_URL` and empty-`SAFRAS` guards stop the loop *before* it can do
the wrong thing silently.

### How to actually run the block

It is always **two separate steps** — set the variable, *then* run the block:

```bash
# Step 1 — export DATABASE_URL as its OWN command (see Section 2)
export DATABASE_URL="postgresql://ecde_user:...@localhost:5432/ecde_db"

# Step 2 — run the if…fi block (see below)
```

> ⚠️ Do **not** prefix the block with `DATABASE_URL=... \`. An environment-variable
> prefix (`VAR=value command`) only works in front of a *simple* command — never
> an `if` statement — so the shell fails with `parse error near 'if'`. `export`
> it on its own line first.

With `DATABASE_URL` set, run the block one of two ways:

- **Paste it** — select the whole `if … fi` block above, paste it into the
  terminal, press Enter. zsh/bash runs the multi-line block as one chunk.
- **Save and run** — if pasting a multi-line block misbehaves in your terminal:

  ```bash
  cat > /tmp/import-zarc.sh    # paste the if…fi block, then press Ctrl-D
  bash /tmp/import-zarc.sh
  ```

`DATABASE_URL` stays set for the rest of the terminal session — a new terminal
needs Step 1 again.

---

## 7. Verify the coverage

```bash
psql "$DATABASE_URL" -c "
  SELECT COUNT(DISTINCT zarc_crop_code) AS crops,
         COUNT(*)                      AS recomendacoes
  FROM zarc_recomendacao;"

# Breakdown per safra:
psql "$DATABASE_URL" -c "
  SELECT safra, COUNT(DISTINCT zarc_crop_code) AS crops
  FROM zarc_recomendacao GROUP BY safra ORDER BY safra;"
```

`crops` is the headline number — the distinct plants now assessable by the ZARC
feature.

---

## 8. Re-running & keeping it fresh

- Re-running any file is **safe** — the importer replaces that safra's rows.
- For ongoing maintenance, `scripts/refresh-zarc.sh` (current + next + perene)
  is designed to run quarterly via host cron (no crontab entry is installed on
  the dev host today — run it by hand). The import in this guide only needs to
  be done once; after that, `refresh-zarc.sh` keeps recent safras current.
- After importing, run `npx ts-node scripts/map-especie-zarc.ts` so each
  `especie` gets its `zarc_crop_code` (without it every species reports
  `no_crop_code`). `scripts/import-municipios.ts` (IBGE) fills any município
  the CSV did not seed — the same `municipio` table also powers the Mercado's
  city pickers.
- No `prisma generate` or container restart is needed — this only loads **data**,
  not schema.

---

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `DATABASE_URL não definida no ambiente.` | Export `DATABASE_URL` (Section 2). The script checks it before everything, including `--download list`. |
| Loop imported only `perene`; `SAFRAS` came up empty | `DATABASE_URL` was not exported — discovery exited on that check before listing safras. Export it (Section 2) and re-run. |
| `zsh: parse error near 'if'` | You prefixed the block with `DATABASE_URL=... \`. `export` the variable as its own command first — see *How to actually run the block* (Section 6). |
| `importando` shows the *whole* safra list as one line; only `perene` imports | An old `for S in $SAFRAS` loop — zsh does not word-split unquoted variables. Use the current Section 6 block (`while read`). |
| `Catálogo CKAN indisponível: HTTP 5xx` | Open-data portal down — retry later. |
| `Nenhum arquivo encontrado para "<safra>"` | Safra not published yet, or a typo — check the printed resource list. |
| `Arquivo não encontrado: <path>` | The non-`--download` argument is not an existing file path. |
| `Download falhou: HTTP 403/429` | Portal rate-limited the request — wait and retry. |
| Runs but `recomendações: 0` | The CSV layout changed — check `src/services/geo/zarcImporter.ts`. |
