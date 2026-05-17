-- =============================================================================
-- Migration: ZARC open-data importer support
-- =============================================================================
-- Follow-up to zarc-planting-risk-migration.sql. Adjusts zarc_recomendacao to
-- the shape the official MAPA "Tábua de Risco" open-data CSV actually carries,
-- and adds a `municipio` reference table used to resolve a geocoded place name
-- to a 7-digit IBGE geocódigo.
--
-- Idempotent; additive (zarc_recomendacao is reference data, repopulated by the
-- importer, so widening its key is safe).
-- =============================================================================

BEGIN;

-- ── zarc_recomendacao: crop display name + management dimension ─────────────

-- Widen zarc_crop_code: the longest crop slug from the open-data file —
-- "milho-1a-safra-consorciado-com-braquiaria" — is 41 chars, over VARCHAR(40).
ALTER TABLE zarc_recomendacao ALTER COLUMN zarc_crop_code TYPE VARCHAR(60);
ALTER TABLE especie           ALTER COLUMN zarc_crop_code TYPE VARCHAR(60);

-- Human-readable crop name ("Soja", "Milho 1ª Safra") — zarc_crop_code holds
-- the slug; this holds what the open-data file calls Nome_cultura.
ALTER TABLE zarc_recomendacao ADD COLUMN IF NOT EXISTS cultura_nome VARCHAR(120);

-- Management system: the same crop/município/soil has separate windows for
-- rainfed vs. irrigated, so it is part of the natural key. VARCHAR(40) — the
-- Perene/Olerícola file carries values like "Irrigado com controle de geada".
ALTER TABLE zarc_recomendacao ADD COLUMN IF NOT EXISTS manejo VARCHAR(40) NOT NULL DEFAULT 'sequeiro';
ALTER TABLE zarc_recomendacao ALTER COLUMN manejo TYPE VARCHAR(40);

-- Widen the natural key to include manejo.
ALTER TABLE zarc_recomendacao DROP CONSTRAINT IF EXISTS zarc_recomendacao_chave;
ALTER TABLE zarc_recomendacao ADD CONSTRAINT zarc_recomendacao_chave
    UNIQUE (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, manejo, safra, risco_pct);

COMMENT ON COLUMN zarc_recomendacao.manejo IS 'Management system: sequeiro (rainfed) or irrigado.';
COMMENT ON COLUMN zarc_recomendacao.solo_tipo IS 'Raw ZARC Cod_Solo. Crop-dependent: a 3-class scheme (1=arenoso,2=médio,3=argiloso) or a finer 6-class scheme (11..16). solo.zarc_solo_tipo (1/2/3) is expanded to the matching codes at query time.';

-- ── municipio: IBGE município reference ─────────────────────────────────────
-- Resolves a geocoded place name (from the reverse-geocode step) to a 7-digit
-- IBGE geocódigo. Seeded by the ZARC importer — the open-data CSV carries every
-- município with its geocódigo, UF and name.
CREATE TABLE IF NOT EXISTS municipio (
    geocodigo VARCHAR(7) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    nome_normalizado VARCHAR(120) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_municipio_nome_uf ON municipio(nome_normalizado, uf);

COMMENT ON TABLE municipio IS 'IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name to a município code for ZARC lookups.';
COMMENT ON COLUMN municipio.nome_normalizado IS 'Lowercased, accent-stripped name for tolerant matching against geocoder output.';

COMMIT;
