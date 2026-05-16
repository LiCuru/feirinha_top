# ZARC — Planting-Risk Zoning

**Status:** implemented, seams not yet wired to live data sources
**Area:** geographic-context services (`API/src/services/geo/`)

---

## 🌱 What this is, in plain words

Imagine a friend who has farmed your area for forty years. Before you put seeds
in the ground, you ask them: *"Is now a good time to plant beans here?"* They
think about your town, your soil, and the time of year, and they answer
*"yes, plant in the next two weeks"* or *"no, wait — you'll likely lose the crop
to drought."*

**ZARC is that friend, turned into software.**

ZARC stands for **Zoneamento Agrícola de Risco Climático** — "Agricultural
Climate Risk Zoning." It's an official program of the Brazilian government
(the Ministry of Agriculture, with the research agency Embrapa). Every year the
government studies decades of weather records and publishes, for **every
município (town) in Brazil**, the safest dates to plant each crop.

This feature brings that official advice into the app. When a user records a
planting, the app can now tell them whether they planted during the
government-recommended safe window — or warn them if they didn't.

> **Why it matters beyond advice:** in Brazil, ZARC is the official basis for
> farm credit and crop insurance. Planting outside the ZARC window can cost a
> farmer access to subsidized loans and insurance. So this isn't just a
> "nice to know" — it reflects a real financial decision.

---

## 🧩 The four things ZARC needs to give an answer

ZARC's recommendation depends on four inputs. Think of them as four questions:

| Question | Where the app gets it |
|---|---|
| **What crop?** | The species (`especie`) attached to the planting |
| **Where?** | The planting's location (latitude/longitude → town) |
| **What soil?** | The soil type at that location (sandy, medium, or clayey) |
| **When?** | The planting date (`data_plantio`) |

With those four, ZARC returns a **planting window**: the stretches of the year
when planting that crop, there, in that soil, keeps the risk of weather-related
crop failure acceptably low.

### The year in "decêndios"

ZARC doesn't think in months — it thinks in **decêndios**. A decêndio is a
~10-day slice of the year. There are **36 of them** (3 per month: days 1–10,
11–20, and 21–end). So a ZARC window is really a list of decêndio numbers, like
*"decêndios 28 through 33 are safe."* The app converts a planting date into its
decêndio number and checks whether it lands inside a safe window.

### Risk levels

ZARC publishes its advice at three **risk levels** — 20%, 30%, and 40%. This is
the chance of the crop *failing* due to weather. A 20% window is the most
cautious (smaller, safer); a 40% window is more permissive. The app reports the
**lowest (safest) risk level** whose window still contains the planting date.

---

## 🔍 How it works under the hood

### The translation problem

There's one wrinkle worth understanding. The app knows a planting's location as
**GPS coordinates** (latitude/longitude). But ZARC's data is organized by
**município** (town), identified by a 7-digit government code (IBGE code).

So before anything else, the app must translate coordinates into a town. That's
called **reverse geocoding**. To avoid doing this translation over and over for
nearby points, the result is **remembered** (cached) in a table called
`municipio_lookup_cache`.

### The flow, step by step

```
   Planting (crop + coordinates + soil + date)
                  │
                  ▼
   1. Coordinates ──► reverse-geocode ──► município (town code)
                                          (cached for next time)
                  │
                  ▼
   2. Look up ZARC windows for:
        crop  +  município  +  soil class  +  cultivar cycle  +  crop-year
                  │
                  ▼
   3. Convert the planting date to a decêndio (1–36)
                  │
                  ▼
   4. Is that decêndio inside a recommended window?
        ├── Yes ──► "ok"            (+ the safe risk level)
        └── No  ──► "out_of_window" (the planting is risky)
```

### It never breaks the app

The assessment is **advisory**. If any piece is missing — no location on the
planting, no ZARC data for that town, the external service is switched off —
the app does **not** error. It simply returns a `reason` explaining why there's
no verdict, and the planting is saved and shown normally. A user who never
provides a location just never sees a ZARC box; nothing else changes.

Possible `reason` values:

| `reason` | Meaning |
|---|---|
| `ok` | The planting date is inside a safe window 🎉 |
| `out_of_window` | ZARC data exists, but this date is risky ⚠️ |
| `no_data` | No ZARC zoning published for this crop/town/soil |
| `no_municipio` | The coordinates couldn't be matched to a town |
| `no_crop_code` | This species isn't covered by ZARC (it covers ~40 crops) |
| `no_solo` | The soil type at this location isn't known |
| `no_date` | The planting has no recorded planting date |

---

## 🗄️ What changed in the database

**Two new tables:**

- **`zarc_recomendacao`** — the official ZARC windows themselves. One row per
  combination of crop, town, soil class, cultivar cycle group, crop-year, and
  risk level. This is *reference data* — it comes from the government, not from
  users.
- **`municipio_lookup_cache`** — the coordinates→town memory described above.

**Three new columns on existing tables:**

- **`especie.zarc_crop_code`** — links a species in our catalogue to ZARC's
  crop list. Empty for species ZARC doesn't cover.
- **`solo.zarc_solo_tipo`** — labels each soil as ZARC's class **1 (sandy)**,
  **2 (medium)**, or **3 (clayey)**.
- **`plantio.localizacao_id`** — links a planting to *where it happened*. This
  is new: previously a planting recorded *what* and *when* but not *where*, and
  ZARC needs *where*.

---

## 🔌 What's working now vs. what's pending

**Working today:** all the database logic, caching, the decêndio math, the API
endpoints, and the planting integration. You can call everything; it just
returns "no verdict" reasons because the live data isn't connected.

**Pending — to make it give real answers:**

1. Load the new tables/columns into the database (run the updated
   `API/banco_de_dados/criacao_das_tabelas.sql`).
2. Turn on the external data sources by setting environment variables:
   - `GEOCODE_API_URL` — the coordinates→town service.
   - `ZARC_API_URL` (+ `ZARC_API_TOKEN`) — the official ZARC data feed
     (MAPA/Embrapa "Plantio Certo" service).
3. Fill in the reference mappings: which species map to which ZARC crop
   (`especie.zarc_crop_code`) and which soils are sandy/medium/clayey
   (`solo.zarc_solo_tipo`).
4. Load a year's worth of ZARC windows by calling `ZarcService.refreshSafra()`.

This is the same "env-gated seam" design used by the existing climate and soil
services — the feature degrades gracefully until the data sources are switched
on.

---

## 🌐 API endpoints

All endpoints require an authenticated user.

### `GET /auth/zarc/avaliar` — "Is this a good time to plant?"

A standalone check, useful **before** a planting even exists.

**Query parameters:**

| Parameter | Required | Description |
|---|---|---|
| `especie_id` | yes | The species to plant |
| `lat`, `lon` | yes | Where you intend to plant |
| `data` | recommended | Intended planting date (`YYYY-MM-DD`) |
| `solo_tipo` | recommended | Soil class: `1` sandy, `2` medium, `3` clayey |
| `ciclo_grupo` | optional | Cultivar cycle group (defaults to "todos") |
| `safra` | optional | Crop-year, e.g. `2025/2026` (otherwise derived from the date) |

**Example response:**

```json
{
  "in_window": true,
  "risco_pct": 20,
  "decendio_plantio": 31,
  "safra": "2025/2026",
  "municipio_ibge": "3550308",
  "uf": "SP",
  "janelas": [
    { "risco_pct": 20, "decendios": [28, 29, 30, 31, 32, 33] },
    { "risco_pct": 30, "decendios": [25, 26, 27, 28, 29, 30, 31, 32, 33, 34] }
  ],
  "reason": "ok"
}
```

Read as: *"You're planting in decêndio 31; that's inside the safest (20% risk)
window, so this is a good time."*

### `GET /auth/zarc/recomendacoes` — "Show me the planting calendar here"

Lists every ZARC window registered for a location's town. Parameters: `lat`,
`lon`, optional `crop` (a ZARC crop code), optional `safra`.

### Planting detail view

When a user opens a single planting (`GET` a plantio), the response now carries
a **`zarc`** field — the same assessment shape as above, automatically computed
from the planting's species, location, soil, and date. List views don't include
it (to stay fast).

---

## 🧠 Key terms glossary

- **ZARC** — the Brazilian government's official "safest planting dates" program.
- **Município** — a Brazilian town/municipality; ZARC's unit of geography.
- **IBGE code** — the 7-digit government ID for a município.
- **Decêndio** — a ~10-day slice of the year; there are 36 in a year.
- **Safra** — the crop-year, written like `2025/2026`.
- **Reverse geocoding** — turning GPS coordinates into a place name/code.
- **Seam** — a point in the code wired for an external service but switched off
  by default until configured.

---

*This feature lives alongside the climate (Köppen) and soil (PronaSolos)
services — see `GEOGRAPHIC_DATA_ENHANCEMENTS.md` for the broader geographic
context system.*
