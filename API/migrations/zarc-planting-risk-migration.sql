-- =============================================================================
-- Migration: ZARC planting-risk zoning
-- =============================================================================
-- Adds the ZARC (Zoneamento Agrícola de Risco Climático) feature to an EXISTING
-- database. `criacao_das_tabelas.sql` already carries these objects for a fresh
-- install; this script is the incremental ALTER path for a live DB.
--
-- Idempotent: safe to run more than once (IF NOT EXISTS / guarded constraint).
-- All changes are additive — new tables, new nullable columns, new indexes.
--
-- See API/docs/ZARC_PLANTING_RISK.md for the feature overview.
-- =============================================================================

BEGIN;

-- ── New columns on existing tables ──────────────────────────────────────────

-- especie: ZARC crop key — maps an espécie onto the official ZARC crop catalogue.
ALTER TABLE especie  ADD COLUMN IF NOT EXISTS zarc_crop_code VARCHAR(40);

-- solo: ZARC textural class — 1=arenoso, 2=médio, 3=argiloso.
ALTER TABLE solo     ADD COLUMN IF NOT EXISTS zarc_solo_tipo SMALLINT;

-- plantio: where the planting happened — geographic context for the assessment.
ALTER TABLE plantio  ADD COLUMN IF NOT EXISTS localizacao_id UUID;

COMMENT ON COLUMN solo.zarc_solo_tipo IS 'ZARC textural class this soil maps to: 1=arenoso, 2=médio, 3=argiloso. NULL when unmapped — ZARC groups by texture, not SiBCS order.';

-- ── New tables ──────────────────────────────────────────────────────────────

-- municipio_lookup_cache: (lat, lon) -> IBGE município, memoizing the
-- reverse-geocode seam so ZARC lookups avoid repeat HTTP.
CREATE TABLE IF NOT EXISTS municipio_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    municipio_ibge VARCHAR(7) NOT NULL,
    municipio_nome VARCHAR(120),
    uf VARCHAR(2) NOT NULL,
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE municipio_lookup_cache IS 'Cache of (lat, lon) -> IBGE município. Avoids repeat reverse-geocode HTTP for the same coordinate cell; required because ZARC keys on município, not coordinates.';

-- zarc_recomendacao: official ZARC planting windows. One row per crop / município
-- / soil class / cultivar cycle group / safra / risk level.
CREATE TABLE IF NOT EXISTS zarc_recomendacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zarc_crop_code VARCHAR(40) NOT NULL,
    municipio_ibge VARCHAR(7) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    solo_tipo SMALLINT NOT NULL,
    ciclo_grupo VARCHAR(40) NOT NULL DEFAULT 'todos',
    safra VARCHAR(9) NOT NULL,
    risco_pct SMALLINT NOT NULL,
    decendios JSONB NOT NULL,
    fonte_portaria VARCHAR(255),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT zarc_recomendacao_chave
        UNIQUE (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, safra, risco_pct)
);

COMMENT ON TABLE zarc_recomendacao IS 'Official ZARC planting windows (MAPA/Embrapa). Reference data; not user-editable. One row per crop/município/soil/cycle/safra/risk level.';
COMMENT ON COLUMN zarc_recomendacao.solo_tipo IS 'ZARC textural soil class: 1=arenoso, 2=médio, 3=argiloso. Joins to solo.zarc_solo_tipo.';
COMMENT ON COLUMN zarc_recomendacao.risco_pct IS 'Climate-frustration risk threshold this window holds to: 20, 30 or 40 (%).';
COMMENT ON COLUMN zarc_recomendacao.decendios IS 'JSON array of safe 10-day periods, numbered 1..36 across the year (3 per month).';

-- ── Foreign key (guarded — ADD CONSTRAINT has no IF NOT EXISTS) ──────────────

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_plantio_localizacao_id'
    ) THEN
        ALTER TABLE plantio
            ADD CONSTRAINT fk_plantio_localizacao_id
            FOREIGN KEY (localizacao_id)
            REFERENCES observacao_localizacao(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ── Indexes ─────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_zarc_recomendacao_municipio ON zarc_recomendacao(municipio_ibge);
CREATE INDEX IF NOT EXISTS idx_zarc_recomendacao_crop      ON zarc_recomendacao(zarc_crop_code);
CREATE INDEX IF NOT EXISTS idx_plantio_localizacao_id      ON plantio(localizacao_id) WHERE localizacao_id IS NOT NULL;

-- ── Seed: solo.zarc_solo_tipo ───────────────────────────────────────────────
-- Approximate order-level default mapping of the 13 seeded SiBCS orders onto
-- ZARC's three textural classes (by typical/dominant texture of each order).
-- SiBCS order does NOT strictly determine texture, so this is a starting
-- default — refine per soil survey where finer data exists. Organossolos is
-- left NULL: ZARC's mineral-texture scheme does not cover organic soils.
UPDATE solo SET zarc_solo_tipo = 1 WHERE sibcs_code IN ('R', 'E');            -- arenoso: Neossolos, Espodossolos
UPDATE solo SET zarc_solo_tipo = 2 WHERE sibcs_code IN ('P', 'C', 'F', 'G', 'S', 'T'); -- médio: Argissolos, Cambissolos, Plintossolos, Gleissolos, Planossolos, Luvissolos
UPDATE solo SET zarc_solo_tipo = 3 WHERE sibcs_code IN ('L', 'N', 'V', 'M');  -- argiloso: Latossolos, Nitossolos, Vertissolos, Chernossolos

COMMIT;
