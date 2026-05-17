# ZARC Import Guide — Loading the Maximum Crop Coverage

How to use `scripts/import-zarc.ts` to populate `zarc_recomendacao` (and seed
`municipio`) with **every crop MAPA has zoned** — the largest plant catalogue the
ZARC feature can offer.

> The companion `scripts/refresh-zarc.sh` only loads the *current + next* annual
> safra plus the perennial file. That keeps the data fresh but **not maximal**.
> This guide is for a one-time full backfill.

---

## 1. What the script does

`import-zarc.ts` reads one official MAPA "Tábua de Risco" CSV (Zoneamento
Agrícola de Risco Climático) and loads it into `zarc_recomendacao`, seeding the
`municipio` table from the IBGE geocódigos in the file.

Two ways to give it a file:

```bash
# (a) a CSV already on disk
npx ts-node scripts/import-zarc.ts <path-to-csv>

# (b) resolve + download a safra from the open-data catalog (CKAN)
npx ts-node scripts/import-zarc.ts --download <safra>
```

Each crop is published per **safra** (crop year). A single safra file only
contains the crops zoned for that year, so loading **one** file gives you a
fraction of the catalogue. To get the maximum, you import **all of them**.

---

## 2. Prerequisites

1. **Run from the `API/` directory** (the script resolves `src/` paths relative
   to itself, and `npx ts-node` needs `API/tsconfig.json`):

   ```bash
   cd "API"
   ```

2. **`DATABASE_URL` must be set.** For the dockerised database, build it from
   the DB password secret (same as `refresh-zarc.sh` does):

   ```bash
   PW="$(docker exec database cat /run/secrets/db-password)"
   ENC="$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$PW")"
   export DATABASE_URL="postgresql://ecde_user:${ENC}@localhost:5432/ecde_db"
   ```

   If you already have a plain connection string, just `export DATABASE_URL=...`.

3. Internet access — `--download` calls the MAPA open-data portal
   (`dados.agricultura.gov.br`).

---

## 3. Why import multiple files

- The importer is **idempotent per safra**: re-running a file *replaces* only
  the safras inside it, never duplicating. Importing many files therefore
  **accumulates** — `2024/2025`, then `2025/2026`, then `perene` all coexist.
- Different safras include different crops (MAPA adds crops progressively).
- The perennial file (`perene`) is special: it carries the perennial,
  oleicultura and "sem safra" crops — three categories in one file. Any of the
  specs `perene`, `olericola`, `sem-safra` resolves to it.

**Maximum coverage = every annual safra published + the perennial file.**

---

## 4. Step 1 — discover the available safra files

Ask the catalog what exists by passing a spec that matches nothing — the script
fails and prints every CSV resource it found:

```bash
npx ts-node scripts/import-zarc.ts --download list
```

Example output (the exact safras grow over time):

```
Nenhum arquivo encontrado para "list". Recursos disponíveis:
  Tábua de Risco - Safra 2023/2024
  Tábua de Risco - Safra 2024/2025
  Tábua de Risco - Safra 2025/2026
  Tábua de Risco - Safra 2026/2027
  Tábua de Risco - Perene, Olerícola e Sem Safra
```

Note every annual `YYYY/YYYY` listed — those are your import targets.

---

## 5. Step 2 — import everything

Run one `--download` per safra found in Step 1, **plus `perene`**:

```bash
npx ts-node scripts/import-zarc.ts --download 2023/2024
npx ts-node scripts/import-zarc.ts --download 2024/2025
npx ts-node scripts/import-zarc.ts --download 2025/2026
npx ts-node scripts/import-zarc.ts --download 2026/2027
npx ts-node scripts/import-zarc.ts --download perene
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

This loop discovers every annual safra automatically and imports it plus the
perennial file. Run it from `API/` with `DATABASE_URL` already exported:

```bash
# Pull the list of annual safras straight from the catalog error output.
SAFRAS=$(npx ts-node scripts/import-zarc.ts --download list 2>&1 \
  | grep -oE '[0-9]{4}/[0-9]{4}' | sort -u)

for S in $SAFRAS perene; do
  echo "=== importing $S ==="
  npx ts-node scripts/import-zarc.ts --download "$S" \
    || echo "WARN: $S failed (not published yet?) — continuing"
done
```

A safra that fails (e.g. not yet published) is skipped; the rest still load.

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
  runs quarterly via host cron. The full backfill in this guide only needs to be
  done once; after that, `refresh-zarc.sh` keeps recent safras current.
- No `prisma generate` or container restart is needed — this only loads **data**,
  not schema.

---

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `DATABASE_URL não definida no ambiente.` | Export `DATABASE_URL` (Section 2). |
| `Catálogo CKAN indisponível: HTTP 5xx` | Open-data portal down — retry later. |
| `Nenhum arquivo encontrado para "<safra>"` | Safra not published yet, or a typo — check the printed resource list. |
| `Arquivo não encontrado: <path>` | The non-`--download` argument is not an existing file path. |
| `Download falhou: HTTP 403/429` | Portal rate-limited the request — wait and retry. |
| Runs but `recomendações: 0` | The CSV layout changed — check `src/services/geo/zarcImporter.ts`. |
