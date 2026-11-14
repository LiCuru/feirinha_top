# ZARC — Planting-Risk Zoning

> Revisado em 2026-11-05 (D85): a tabela `especie` saiu do sistema. Tudo o que abaixo fala em `especie.zarc_crop_code`, `especie_id`, `map-especie-zarc.ts` ou `/auth/zarc/avaliar` é histórico: o ZARC agora lê só o próprio catálogo (`zarc_recomendacao.zarc_crop_code`), e o front usa `/auth/zarc/culturas`, `/auth/zarc/risco-anual?crop=`, `/auth/zarc/o-que-plantar` e `/auth/zarc/municipios`.

> Revisado em 2026-09-11: `plantio` virou `atividade` (tipo plantio) em ago/2026, o cron do `refresh-zarc.sh` não está instalado no host dev, e foram acrescentados os endpoints/telas que surgiram depois (`/auth/zarc/municipios`, `/culturas`, `/risco-anual`, `/auth/geo/municipio`; views *O que plantar* e *Risco ZARC × tempo*) e os scripts `map-especie-zarc.ts` / `import-municipios.ts`.

**Status:** implemented and live — schema applied, official open data loaded.
Reverse geocoding needs a LocationIQ key (see *Configuration*).
**Area:** geographic-context services (`API/src/services/geo/`)

---

## 🌱 What this is, in plain words

Imagine a friend who has farmed your area for forty years. Before you put seeds
in the ground you ask them two kinds of question:

- *"Is now a good time to plant beans here?"* — and they say yes or no.
- *"What can I plant here this week?"* — and they list the safe options.

**ZARC is that friend, turned into software**, and this feature answers *both*
questions.

ZARC stands for **Zoneamento Agrícola de Risco Climático** — "Agricultural
Climate Risk Zoning." It's an official program of the Brazilian government
(the Ministry of Agriculture — MAPA — with the research agency Embrapa). The
government studies decades of weather records and publishes, for **every
município (town) in Brazil**, the safest dates to plant each crop.

> **Why it matters beyond advice:** ZARC is the official basis for farm credit
> and crop insurance in Brazil. For family farming it gates **Proagro Mais** —
> planting outside the ZARC window can cost a grower their insurance coverage.
> So this is a real financial decision, not just a tip.

---

## 🧩 The four things ZARC needs

ZARC's recommendation depends on four inputs:

| Question | Where the app gets it |
|---|---|
| **What crop?** | The species (`especie`) attached to the planting |
| **Where?** | The planting's location (latitude/longitude → town) |
| **What soil?** | The soil type at that location (sandy, medium, or clayey) |
| **When?** | The planting date |

### The year in "decêndios"

ZARC thinks in **decêndios** — ~10-day slices of the year, **36 of them**
(3 per month: days 1–10, 11–20, 21–end). A ZARC window is a list of decêndio
numbers. The app converts a date into its decêndio and checks the window.

### Risk levels

ZARC publishes advice at three **risk levels** — 20%, 30%, 40% — the chance of
the crop failing due to weather. A 20% window is the most cautious. The app
reports the **lowest (safest) risk level** whose window contains the date.

### Soil & management

The official data also splits by **soil texture** (sandy / medium / clayey) and
by **management** — *sequeiro* (rainfed) vs *irrigado* (irrigated). The same crop
in the same town has different windows for each. The app stores and respects
all of these.

---

## 🔍 How it works under the hood

### Where the data comes from — the open-data importer

The zoning data is **not** fetched from an API. It is loaded from the official
**"Tábua de Risco"** CSV that MAPA publishes on the Portal de Dados Abertos da
Agricultura — the complete, official ZARC, free, no credentials.

The file is large (~220 MB, ~1 million rows). The importer
(`scripts/import-zarc.ts` + `src/services/geo/zarcImporter.ts`) streams it row
by row and loads two tables. Crucially, the CSV already contains each
município's **IBGE code**, so the importer needs no geocoding.

```
  scripts/import-zarc.ts  <CSV file or --download>
                  │
                  ▼
   stream ~1M rows ──► zarc_recomendacao   (the planting windows)
                  └──► municipio           (every town + its IBGE code)
```

Each CSV row gives a per-decêndio risk value (0 = not indicated, or 20/30/40).
The importer groups those into one window row per risk level.

### Turning coordinates into a town — LocationIQ

A planting's location is GPS coordinates, but ZARC is organised by **município**.
So at *query* time the app reverse-geocodes the coordinate with **LocationIQ**,
gets the town name, and matches it against the `municipio` table to get the
IBGE code. The coordinate→town result is cached in `municipio_lookup_cache`.

```
   coordinates ──► LocationIQ ──► town name ──► municipio table ──► IBGE code
                                               (result cached)
```

### The two questions

**"Is this a good time?"** (`assess`) — given crop + place + soil + date,
returns `in_window` true/false and the risk level.

**"What can I plant?"** (`recommendCrops`) — given just place + date, returns
every crop whose window is open in that town's current decêndio, ranked by risk.

### It never breaks the app

Every assessment is **advisory**. If a piece is missing — no location, no
LocationIQ key, no data for that town — the app returns a `reason` instead of an
error, and the planting is saved and shown normally.

| `reason` | Meaning |
|---|---|
| `ok` | The date is inside a safe window 🎉 |
| `out_of_window` | ZARC data exists, but this date is risky ⚠️ |
| `no_data` | No ZARC zoning for this crop/town/soil |
| `no_municipio` | Coordinates couldn't be matched to a town (or no LocationIQ key) |
| `no_crop_code` | This species isn't covered by ZARC |
| `no_solo` | The soil type at this location isn't known |
| `no_date` | No planting date to evaluate |

---

## 🗄️ What changed in the database

**Three new tables:**

- **`zarc_recomendacao`** — the official ZARC windows. One row per crop /
  município / soil class / cultivar cycle / management / safra / risk level.
- **`municipio`** — every Brazilian município with its 7-digit IBGE code; lets
  the app turn a geocoded town name into a code.
- **`municipio_lookup_cache`** — remembers coordinate → town so LocationIQ isn't
  re-queried for nearby points.

**Three new columns:**

- **`especie.zarc_crop_code`** — links a species to a ZARC crop (a slug such as
  `soja` or `milho-1a-safra`). Empty for species ZARC doesn't cover.
- **`solo.zarc_solo_tipo`** — labels each soil as ZARC class **1 (sandy)**,
  **2 (medium)** or **3 (clayey)**. Pre-seeded for the 13 standard SiBCS orders.
- **`atividade.localizacao_id`** — links a planting (an `atividade` of tipo
  `plantio`; the old `plantio` table was merged into `atividade` in Aug 2026)
  to *where it happened*, the geographic context a ZARC assessment needs.
  `especie.localizacao_id` and `variedade.localizacao_id` exist too.

> **Note on soil codes:** ZARC uses a 3-class soil scheme for some crops and a
> finer 6-class scheme (codes 11–16) for others (soja, feijão, trigo). The app
> stores the raw codes and expands a soil's 1/2/3 textural class to the matching
> codes at query time — see `SOLO_TIPO_CODES` in `zarcUtils.ts`.

---

## ⚙️ Configuration

The schema and zoning data are loaded by migrations + the importer. The one
thing that needs a credential is reverse geocoding:

| Variable | Purpose | How to get it |
|---|---|---|
| `LOCATIONIQ_API_KEY` | Coordinates → town | Free account at https://locationiq.com/ |
| `LOCATIONIQ_API_URL` | *(optional)* endpoint region | Defaults to `us1`; set to an `eu1` URL if preferred |

Set `LOCATIONIQ_API_KEY` in `API/.env.docker` and restart the `api` container.
Without it, coordinate-based assessments return `no_municipio` (no error) — but
anything that passes a `municipio` code directly still works.

### Loading / refreshing the ZARC data

`scripts/import-zarc.ts` loads one CSV. `--download <safra>` resolves the file
from the open-data catalog (CKAN), so it works for future safras with no code
change:

```bash
# from API/ — uses the running database
DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts --download 2026/2027
DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts --download perene
# or, with an already-downloaded CSV:
DATABASE_URL="postgresql://..." npx ts-node scripts/import-zarc.ts ./tabua-risco.csv
```

The importer is idempotent per safra (it replaces, never duplicates).

**Full refresh + schedule.** `scripts/refresh-zarc.sh` imports the current safra,
the next safra, and the Perene/Olerícola file in one run. It was designed to run
**quarterly** via host cron, but **no crontab entry is installed on the dev host
today** — run it by hand with `bash scripts/refresh-zarc.sh`. ZARC is published
progressively through the year, so periodic re-imports pick up newly-released
crops and each new safra.

> When the first remote environment exists (VPS + compose today; k8s only at
> scale), schedule `refresh-zarc.sh` there (host cron or a `CronJob`).

**Two companion scripts complete the load** (see `ZARC_IMPORT_GUIDE.md` §8):
`scripts/map-especie-zarc.ts` fills `especie.zarc_crop_code` by slugifying each
species' names against the imported crop catalogue (without it every species
reports `no_crop_code`), and `scripts/import-municipios.ts` (IBGE localidades
API) fills any município the CSV did not seed — the same `municipio` table also
powers the Mercado's city pickers.

---

## 🌐 API endpoints

All endpoints require an authenticated user.

### `GET /auth/zarc/avaliar` — "Is this a good time to plant?"

| Parameter | Required | Description |
|---|---|---|
| `especie_id` | yes | The species to plant |
| `lat`, `lon` | yes | Where you intend to plant |
| `data` | recommended | Intended planting date (`YYYY-MM-DD`) |
| `solo_tipo` | recommended | Soil class: `1` sandy, `2` medium, `3` clayey |
| `ciclo_grupo` | optional | Cultivar cycle group |
| `manejo` | optional | `sequeiro` or `irrigado` |
| `safra` | optional | Crop-year, e.g. `2025/2026` (else derived from the date) |

Returns `in_window`, `risco_pct`, `decendio_plantio` (+ a `decendio_label` like
*"2º decêndio de maio"*), the município, the list of `janelas`, and a `reason`.

### `GET /auth/zarc/o-que-plantar` — "What can I plant here now?"

The inverse — given a place and date, the crops whose window is open.

| Parameter | Required | Description |
|---|---|---|
| `data` | yes | The date to check (`YYYY-MM-DD`) |
| `lat`, `lon` | yes* | Where — *or* pass `municipio` instead |
| `municipio` | yes* | A 7-digit IBGE code (alternative to `lat`/`lon`) |
| `solo_tipo` | optional | Narrow to one soil class |
| `manejo` | optional | Narrow to `sequeiro` / `irrigado` |
| `safra` | optional | Crop-year |

**Example response:**

```json
{
  "municipio_ibge": "2206506",
  "municipio_nome": "Monsenhor Hipólito",
  "uf": "PI",
  "decendio": 14,
  "decendio_label": "2º decêndio de maio",
  "safra": "2025/2026",
  "culturas": [
    {
      "zarc_crop_code": "feijao-caupi",
      "cultura_nome": "Feijão Caupi",
      "melhor_risco_pct": 20,
      "opcoes": [
        { "risco_pct": 20, "solo_tipo": 2, "ciclo_grupo": "22", "manejo": "sequeiro" }
      ]
    }
  ],
  "reason": "ok"
}
```

### `GET /auth/zarc/recomendacoes` — the full planting calendar

Lists every ZARC window registered for a coordinate's município. Parameters:
`lat`, `lon`, optional `crop`, optional `safra`.

### `GET /auth/zarc/risco-anual` — the risk curve over the year

For one crop (`crop=<zarc_crop_code>` or `especie_id`) in one place (`municipio`
IBGE code or `lat`/`lon`, optional `safra`), returns 36 points (one per decêndio)
per soil-texture × management combo — the lowest recommended risk at which the
crop may be planted in each decêndio — plus `safras_disponiveis`. Powers the
*Risco ZARC × tempo* chart.

### Pickers — `GET /auth/zarc/municipios`, `GET /auth/zarc/culturas`, `GET /auth/geo/municipio`

`municipios?q=` searches the `municipio` table (also used by the Mercado's city
pickers); `culturas?q=` searches the distinct ZARC crop names actually imported;
`geo/municipio?lat=&lon=` resolves a device coordinate to a município (the
Mercado's buyer "pin", same cache as ZARC).

### Frontend screens

The *Risco ZARC* sub-tab of *Minhas plantas* (`/zarc`) links to two views:
`OQuePlantar.vue` (`/o-que-plantar` — GPS or município + date, optional soil and
manejo → `o-que-plantar`) and `RiscoZarcEspecie.vue` (`/risco-zarc-especie` —
crop + place + safra → `risco-anual` chart, one line per soil × manejo combo).

### Planting detail view

Opening a single atividade of tipo `plantio` returns a `zarc` field — the
automatic assessment (`ZarcService.assessAtividade`) from its species, its
linked `localizacao` (coordinate + soil class) and its `data`; the detail view
shows a ✅/⚠️ banner for `ok` / `out_of_window`. (List views skip it, to stay
fast.) Note: the frontend does not yet attach a `localizacao_id` to an
atividade (nothing calls `POST /auth/localizacoes`), so in practice this
verdict degrades to `no_municipio` until that door is built.

---

## 🧠 Key terms glossary

- **ZARC** — the Brazilian government's official "safest planting dates" program.
- **Município** — a Brazilian town; ZARC's unit of geography.
- **IBGE code / geocódigo** — the 7-digit government ID for a município.
- **Decêndio** — a ~10-day slice of the year; 36 in a year.
- **Safra** — the crop-year, written like `2025/2026`.
- **Sequeiro / Irrigado** — rainfed vs. irrigated management.
- **Tábua de Risco** — the official ZARC open-data file published by MAPA.
- **Reverse geocoding** — turning GPS coordinates into a place name.

---

*This feature lives alongside the climate (Köppen) and soil (PronaSolos)
services — see `GEOGRAPHIC_DATA_ENHANCEMENTS.md` for the broader geographic
context system.*
