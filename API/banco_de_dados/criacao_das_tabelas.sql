-- =============================================================================
-- GENERATED FROM DIAGRAM - FULL UUID SCHEMA
-- =============================================================================
-- Generated: 2026-01-05
-- All primary keys and foreign keys use UUID
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- usuario
CREATE TABLE usuario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username_slug VARCHAR(100) UNIQUE 
        CHECK (username_slug IS NULL OR (username_slug ~ '^[a-z0-9-]+$' AND LENGTH(username_slug) >= 2)),
    cpf VARCHAR(14),
    genero VARCHAR(20),
    data_de_nascimento DATE,
    email VARCHAR(100) NOT NULL UNIQUE,
    email_validado BOOLEAN DEFAULT FALSE,
    website VARCHAR(255),
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    two_factor_secret VARCHAR(64),
    two_factor_backup_codes TEXT,
    two_factor_used_backup_codes TEXT,
    two_factor_recovery_token VARCHAR(64),
    two_factor_recovery_expires TIMESTAMP(3),
    expert_verified BOOLEAN DEFAULT FALSE,
    expert_verified_by UUID,
    expert_verified_at TIMESTAMP(3),
    -- Opt-in public storefront profile. When TRUE, /u/<slug> is viewable by
    -- logged-out visitors (their listings storefront). Default private.
    perfil_publico BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON COLUMN usuario.username_slug IS 'URL-safe username slug: lowercase letters, numbers, and hyphens only. Min length 2 characters.';

-- =============================================================================
-- SYSTEM USER
-- =============================================================================
-- Sentinel user referenced as `created_by` for all seeded reference-data rows.
-- Has a fixed, recognizable UUID so seed inserts are deterministic across
-- environments. Application code MUST refuse login/auth for this account.
-- =============================================================================
INSERT INTO usuario (id, email, email_validado) VALUES
    ('00000000-0000-0000-0000-000000000001', 'system@feirinha.local', TRUE)
ON CONFLICT (id) DO NOTHING;

-- usuario_social_profile
-- `on_display` defaults TRUE so freshly-added profiles are visible by default
-- (the perfil page can toggle it off without deleting the row).
CREATE TABLE usuario_social_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    social_profile VARCHAR(255) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- usuario_whatsapp
CREATE TABLE usuario_whatsapp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    whatsapp_number VARCHAR(30) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- usuario_bio
-- History-style append-only: latest row per usuario_id (by created_at) is the
-- current bio. No "modified_by" column — the bio is always self-authored by the
-- usuario themselves (no group/admin can edit another user's bio).
CREATE TABLE usuario_bio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    bio TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_is_vendedor
CREATE TABLE usuario_is_vendedor (
    usuario_id UUID NOT NULL,
    is_vendedor BOOLEAN NOT NULL,
    created_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- sessao
CREATE TABLE sessao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP(3),
    ip_address VARCHAR(45),
    ip_change_count INTEGER DEFAULT 0,
    trusted_device BOOLEAN DEFAULT FALSE,
    device_detail_id UUID,
    device_type VARCHAR(20),
    revoked BOOLEAN DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    revoked_reason VARCHAR(100)
);

-- grupo
CREATE TABLE grupo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username_slug VARCHAR(100) UNIQUE,
    cnpj VARCHAR(18),
    created_by UUID,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    is_vendedor BOOLEAN DEFAULT FALSE
);

-- grupo_commission
CREATE TABLE grupo_commission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    commission_percent DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL
);

-- grupo_nome
-- Append-only history (no soft-delete columns) — the latest row by
-- `created_at` is the current name. Changing the name appends a new row;
-- the old row stays as history. Mirrors usuario_nome's pattern.
CREATE TABLE grupo_nome (
    grupo_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- grupo_bio
-- Renamed from `grupo_descricao` + reshaped. Column `descricao` → `bio`.
-- Also append-only (no soft-delete columns): replacing the bio appends a new
-- row; the previous row stays as history. Has an explicit `id` PK so a bio
-- history row can be referenced individually (the old grupo_descricao had no PK).
CREATE TABLE grupo_bio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    bio TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- grupo_endereco
CREATE TABLE grupo_endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    endereco_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

-- grupo_imagem
CREATE TABLE grupo_imagem (
    grupo_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

-- grupo_usuario_funcionalidade_acesso
CREATE TABLE grupo_usuario_funcionalidade_acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    funcionalidade_id UUID NOT NULL,
    acesso_id UUID NOT NULL,
    granted_by UUID NOT NULL,
    granted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- NULL = pending invitation (first grant for a non-member; the invitee
    -- accepts/declines it in /grupos). Set = active membership grant. The
    -- default keeps code paths that don't manage invites auto-accepted.
    accepted_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON COLUMN grupo_usuario_funcionalidade_acesso.accepted_at IS 'NULL = pending invitation awaiting the invitee; set = active grant.';

-- grupo_ou_usuario_fornece
CREATE TABLE grupo_ou_usuario_fornece (
    grupo_vendedor_id UUID NOT NULL,
    grupo_fornecedor_id UUID,
    usuario_fornecedor_id UUID,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- grupo_whatsapp
CREATE TABLE grupo_whatsapp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    whatsapp_number VARCHAR(30) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- grupo_social_profile
CREATE TABLE grupo_social_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    social_profile VARCHAR(255) NOT NULL,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- funcionalidade
CREATE TABLE funcionalidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    funcionalidade VARCHAR(100) NOT NULL UNIQUE
);

-- Seed: application functionalities that access grants are scoped to. Idempotent.
--   Group-scoped (grantable to members of a grupo):
--     plantas, pessoas, produtos, financeiro, perfil
--     (perfil / gerenciar is what allows editing the grupo's own profile)
--   Platform-scoped (granted only via admin/legal tooling, never group-level):
--     seguranca     → root admin
--     compliance    → legal/terms management
--     planta_admin  → species-catalog administration (e.g. merging duplicates)
--     moderacao     → moderation queue (seed-seller authorization reviews,
--                     produto denúncias). Granted to trusted users — required
--                     to access /moderacao in the frontend. Gated by the
--                     `requireGrant('moderacao', 'gerenciar')` middleware on
--                     every moderation endpoint.
--     revisor_botanico → credentialed reviewer of crowdsourced botanical
--                     contributions (Phase 4 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md).
--                     Granted to agronomists, extension agents (EMATER), university
--                     extension professors (UFV/UFRRJ/ESALQ), EMBRAPA researchers,
--                     and agroecology cooperative representatives. Reviewer
--                     confirmation surfaces as a badge on the entry; non-confirmed
--                     entries still display. Gated by
--                     `requireGrant('revisor_botanico', 'gerenciar')`.
INSERT INTO funcionalidade (funcionalidade) VALUES
    ('plantas'),
    ('pessoas'),
    ('produtos'),
    ('financeiro'),
    ('perfil'),
    ('planta_admin'),
    ('seguranca'),
    ('compliance'),
    ('moderacao'),
    ('revisor_botanico')
ON CONFLICT (funcionalidade) DO NOTHING;

-- acesso
CREATE TABLE acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    acesso VARCHAR(50) NOT NULL UNIQUE
);

-- Seed: access levels a grant can confer. Idempotent.
--   visualizar → read-only
--   gerenciar  → full management
INSERT INTO acesso (acesso) VALUES
    ('visualizar'),
    ('gerenciar')
ON CONFLICT (acesso) DO NOTHING;

-- usuario_commission
CREATE TABLE usuario_commission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    commission_percent DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL
);

-- imagem
CREATE TABLE imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imagem_url VARCHAR(255) NOT NULL,
    -- Optional YouTube link. When set, this row is a video: imagem_url holds the
    -- YouTube thumbnail (so existing carousels render it) and the UI overlays a
    -- play button linking to video_url. NULL for ordinary uploaded photos.
    video_url TEXT,
    uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    file_size BIGINT,
    mime_type VARCHAR(100),
    auto_description TEXT,
    ai_confidence DECIMAL(3,2),
    approved BOOLEAN NOT NULL DEFAULT FALSE,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    reason_disapproved VARCHAR(100)
);

-- endereco
CREATE TABLE endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cep VARCHAR(10) NOT NULL,
    logradouro VARCHAR(255),
    complemento VARCHAR(255),
    bairro VARCHAR(255),
    localidade VARCHAR(255),
    uf VARCHAR(2),
    estado VARCHAR(255),
    regiao VARCHAR(255),
    ibge_code VARCHAR(10),
    nome VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    created_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- GEOGRAPHIC CONTEXT REFERENCE TABLES
-- =============================================================================
-- These tables normalize the per-observation `clima` and `solo` columns that
-- previously lived as free-text VARCHAR(100) on every especie_* table.
--
-- clima: Köppen-Geiger classification, deterministically derived from
--        (latitude, longitude) at insert time via an in-process raster lookup
--        (a Köppen-Geiger climate-normals raster). A stable, long-term attribute.
-- solo:  SiBCS classification, derived from coordinates via a PronaSolos point
--        query against the EMBRAPA GeoServer WFS (memoized in solo_lookup_cache;
--        every lookup logged in solo_deteccao); the user can override the
--        suggestion with on-site observation.
--
-- Short-range weather forecast (EMBRAPA ClimAPI) is a SEPARATE concern: it is
-- ephemeral GFS data refreshed every ~6h, so it lives in clima_previsao_cache
-- as a time-bounded cache, NOT as a classification on observacao_localizacao.
-- ClimAPI requests are logged in clima_previsao_log for free-tier quota control.
-- =============================================================================

-- clima
CREATE TABLE clima (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    koppen_code VARCHAR(5) NOT NULL UNIQUE,
    koppen_label VARCHAR(100) NOT NULL,
    descricao_pt TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE clima IS 'Köppen-Geiger climate classifications. Seeded reference table; not user-editable.';
COMMENT ON COLUMN clima.koppen_code IS 'Standard Köppen-Geiger code: Af, Am, Aw, BWh, BSh, Cfa, Cwa, Dfa, ET, EF, etc.';

-- solo
CREATE TABLE solo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sibcs_code VARCHAR(20) UNIQUE,
    sibcs_label VARCHAR(255) NOT NULL,
    descricao_pt TEXT,
    zarc_solo_tipo SMALLINT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE solo IS 'SiBCS (EMBRAPA) soil classifications. Seeded with the 13 main orders; admins may extend with sub-orders.';
COMMENT ON COLUMN solo.sibcs_code IS 'EMBRAPA SiBCS code (1-letter for orders, 2 letters for sub-orders).';
COMMENT ON COLUMN solo.zarc_solo_tipo IS 'ZARC textural class this soil maps to: 1=arenoso, 2=médio, 3=argiloso. NULL when unmapped — ZARC groups by texture, not SiBCS order.';

-- clima_lookup_cache
-- Memoizes (lat, lon) -> clima_id at ~1km resolution. The Köppen-Geiger source
-- raster is ~1km; rounding to 2 decimal places (~1.1km at equator) matches.
CREATE TABLE clima_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    clima_id UUID NOT NULL,
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE clima_lookup_cache IS 'Optional cache of (lat, lon) -> clima_id at ~1km grid. The in-process raster lookup is fast; this just lets queries join without recomputing.';

-- solo_lookup_cache
-- Memoizes PronaSolos point-query responses to avoid repeat HTTP calls for the
-- same coordinate cell. Required when PronaSolos is the data source.
CREATE TABLE solo_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    solo_id UUID NOT NULL,
    source VARCHAR(20) NOT NULL DEFAULT 'pronasolos',
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE solo_lookup_cache IS 'Cache of (lat, lon) -> solo_id from PronaSolos. Avoids redundant HTTP calls for the same coordinate cell.';
COMMENT ON COLUMN solo_lookup_cache.source IS 'Origin of the cached classification: pronasolos, manual, etc.';

-- solo_deteccao
-- Append-only audit log of every PronaSolos soil-detection lookup. The service
-- queries the EMBRAPA GeoServer WFS layer geonode:brasil_solos_5m_20201104 with
-- a point-in-polygon filter at (latitude, longitude); one row is written here
-- per lookup -- success, no-coverage, no-match or HTTP error alike -- capturing
-- the raw SiBCS attributes returned so any detection can be audited later.
-- solo_lookup_cache holds the fast (cell -> solo_id) memo; this is the full
-- history behind it.
CREATE TABLE solo_deteccao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    -- Raw PronaSolos (SiBCS) attributes from the matched soil-map polygon.
    pronasolos_simbolos VARCHAR(50),
    pronasolos_ordem VARCHAR(100),
    pronasolos_subordem VARCHAR(100),
    pronasolos_grande_grupo VARCHAR(100),
    pronasolos_classe_dom VARCHAR(255),
    pronasolos_leg_desc TEXT,
    resposta_bruta JSONB,
    solo_id UUID,
    status VARCHAR(20) NOT NULL,
    erro_mensagem TEXT,
    http_status INTEGER,
    wfs_layer VARCHAR(120) NOT NULL DEFAULT 'geonode:brasil_solos_5m_20201104',
    source VARCHAR(20) NOT NULL DEFAULT 'pronasolos',
    detected_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE solo_deteccao IS 'Audit log of PronaSolos soil-detection lookups (EMBRAPA GeoServer WFS point queries).';
COMMENT ON COLUMN solo_deteccao.resposta_bruta IS 'Full raw "properties" object of the matched PronaSolos feature (all components: comp1..3, ordem2..3, etc.).';
COMMENT ON COLUMN solo_deteccao.status IS 'sucesso | sem_dados (point outside coverage) | sem_correspondencia (polygon found but ordem maps to no solo row) | erro (WFS/network failure)';
COMMENT ON COLUMN solo_deteccao.solo_id IS 'Resolved `solo` reference row; NULL unless status = sucesso.';

-- clima_previsao_cache
-- Caches EMBRAPA ClimAPI weather-forecast responses. Unlike `clima` (a stable
-- Köppen classification), this is short-range GFS forecast data: ClimAPI
-- refreshes it every ~6h and it only spans ±10 days. Rows therefore carry an
-- expires_at and are re-fetched on demand. This is NOT a classification and is
-- intentionally not referenced by observacao_localizacao.
CREATE TABLE clima_previsao_cache (
    lat_rounded DECIMAL(4, 1) NOT NULL,
    lon_rounded DECIMAL(5, 1) NOT NULL,
    data_execucao DATE NOT NULL,
    previsao JSONB NOT NULL,
    source VARCHAR(20) NOT NULL DEFAULT 'climapi',
    fetched_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP(3) NOT NULL,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE clima_previsao_cache IS 'Cache of EMBRAPA ClimAPI weather forecast (short-range GFS, +/-10 days). Ephemeral; refreshed once expired. Grid rounded to ~0.1 deg (ClimAPI native grid is ~25 km).';
COMMENT ON COLUMN clima_previsao_cache.data_execucao IS 'GFS model run date the cached forecast was generated from.';
COMMENT ON COLUMN clima_previsao_cache.previsao IS 'Assembled ClimAPI forecast payload: per-variable time series.';

-- clima_previsao_log
-- Append-only request log for EMBRAPA ClimAPI. ClimAPI's forecast endpoint
-- (/ncep-gfs/{variavel}/{data}/{longitude}/{latitude}) is per-variable, so one
-- assembled forecast costs several HTTP calls. Each getForecast operation writes
-- one row here recording how many ClimAPI requests it spent -- required to track
-- the platform quota (the free tier allows only 1.000 requests/month).
CREATE TABLE clima_previsao_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    lat_rounded DECIMAL(4, 1) NOT NULL,
    lon_rounded DECIMAL(5, 1) NOT NULL,
    data_execucao DATE,
    variaveis JSONB,
    requisicoes_api INTEGER NOT NULL DEFAULT 0,
    from_cache BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL,
    erro_mensagem TEXT,
    http_status INTEGER,
    source VARCHAR(20) NOT NULL DEFAULT 'climapi',
    requested_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE clima_previsao_log IS 'Request log for EMBRAPA ClimAPI forecast lookups; requisicoes_api tracks free-tier quota consumption (1.000/month).';
COMMENT ON COLUMN clima_previsao_log.variaveis IS 'GFS variables requested in this operation, e.g. ["tmax2m","tmin2m","apcpsfc"].';
COMMENT ON COLUMN clima_previsao_log.requisicoes_api IS 'Number of ClimAPI HTTP calls this operation made (0 when served from clima_previsao_cache).';
COMMENT ON COLUMN clima_previsao_log.status IS 'sucesso | parcial (some variables failed) | erro | cache';

-- municipio_lookup_cache
-- Memoizes (lat, lon) -> IBGE município. ZARC zoning is published per município
-- (not per coordinate), so a planting's coordinate must first be reverse-geocoded
-- to a 7-digit IBGE code. This caches that resolution at ~1km grid to avoid
-- repeat HTTP against the reverse-geocode service.
CREATE TABLE municipio_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    municipio_ibge VARCHAR(7) NOT NULL,
    municipio_nome VARCHAR(120),
    uf VARCHAR(2) NOT NULL,
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE municipio_lookup_cache IS 'Cache of (lat, lon) -> IBGE município. Avoids repeat reverse-geocode HTTP for the same coordinate cell; required because ZARC keys on município, not coordinates.';

-- zarc_recomendacao
-- Official ZARC (Zoneamento Agrícola de Risco Climático, MAPA/Embrapa) planting
-- window. One row per (crop, município, soil class, cultivar cycle group, safra,
-- risk level): `decendios` lists the 10-day periods (1..36) in which planting
-- that crop keeps climate-frustration risk at or below `risco_pct`. Populated
-- from MAPA portarias or refreshed from the ZARC API via ZarcService.refreshSafra.
CREATE TABLE zarc_recomendacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zarc_crop_code VARCHAR(60) NOT NULL,
    cultura_nome VARCHAR(120),
    municipio_ibge VARCHAR(7) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    solo_tipo SMALLINT NOT NULL,
    ciclo_grupo VARCHAR(40) NOT NULL DEFAULT 'todos',
    manejo VARCHAR(40) NOT NULL DEFAULT 'sequeiro',
    safra VARCHAR(9) NOT NULL,
    risco_pct SMALLINT NOT NULL,
    decendios JSONB NOT NULL,
    fonte_portaria VARCHAR(255),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT zarc_recomendacao_chave
        UNIQUE (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, manejo, safra, risco_pct)
);

COMMENT ON TABLE zarc_recomendacao IS 'Official ZARC planting windows (MAPA/Embrapa). Reference data; populated by the open-data importer. One row per crop/município/soil/cycle/manejo/safra/risk level.';
COMMENT ON COLUMN zarc_recomendacao.solo_tipo IS 'Raw ZARC Cod_Solo. Crop-dependent: a 3-class scheme (1=arenoso,2=médio,3=argiloso) or a finer 6-class scheme (11..16). solo.zarc_solo_tipo (1/2/3) is expanded to the matching codes at query time.';
COMMENT ON COLUMN zarc_recomendacao.manejo IS 'Management system: sequeiro (rainfed) or irrigado.';
COMMENT ON COLUMN zarc_recomendacao.risco_pct IS 'Climate-frustration risk threshold this window holds to: 20, 30 or 40 (%).';
COMMENT ON COLUMN zarc_recomendacao.decendios IS 'JSON array of safe 10-day periods, numbered 1..36 across the year (3 per month).';

-- municipio
-- IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name
-- to a 7-digit município code for ZARC lookups. Seeded by the ZARC importer.
CREATE TABLE municipio (
    geocodigo VARCHAR(7) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    nome_normalizado VARCHAR(120) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE municipio IS 'IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name to a município code for ZARC lookups.';
COMMENT ON COLUMN municipio.nome_normalizado IS 'Lowercased, accent-stripped name for tolerant matching against geocoder output.';

-- Seed: standard Köppen-Geiger codes (30 classes).
INSERT INTO clima (koppen_code, koppen_label, descricao_pt) VALUES
    ('Af',  'Tropical rainforest',          'Tropical úmido (chuvas o ano todo)'),
    ('Am',  'Tropical monsoon',             'Tropical de monção'),
    ('Aw',  'Tropical savanna, dry winter', 'Tropical de savana com inverno seco'),
    ('As',  'Tropical savanna, dry summer', 'Tropical de savana com verão seco'),
    ('BWh', 'Hot desert',                   'Desértico quente'),
    ('BWk', 'Cold desert',                  'Desértico frio'),
    ('BSh', 'Hot semi-arid',                'Semiárido quente'),
    ('BSk', 'Cold semi-arid',               'Semiárido frio'),
    ('Csa', 'Hot-summer Mediterranean',     'Mediterrâneo de verão quente'),
    ('Csb', 'Warm-summer Mediterranean',    'Mediterrâneo de verão ameno'),
    ('Csc', 'Cool-summer Mediterranean',    'Mediterrâneo de verão fresco'),
    ('Cwa', 'Monsoon humid subtropical',    'Subtropical úmido com inverno seco'),
    ('Cwb', 'Subtropical highland, dry winter', 'Subtropical de altitude com inverno seco'),
    ('Cwc', 'Cold subtropical highland',    'Subtropical de altitude frio'),
    ('Cfa', 'Humid subtropical',            'Subtropical úmido'),
    ('Cfb', 'Oceanic',                      'Oceânico temperado'),
    ('Cfc', 'Subpolar oceanic',             'Oceânico subpolar'),
    ('Dsa', 'Hot, dry-summer continental',  'Continental de verão quente e seco'),
    ('Dsb', 'Warm, dry-summer continental', 'Continental de verão ameno e seco'),
    ('Dsc', 'Dry-summer subarctic',         'Subártico de verão seco'),
    ('Dsd', 'Dry-summer extreme subarctic', 'Subártico extremo de verão seco'),
    ('Dwa', 'Hot, dry-winter continental',  'Continental de verão quente e inverno seco'),
    ('Dwb', 'Warm, dry-winter continental', 'Continental de verão ameno e inverno seco'),
    ('Dwc', 'Dry-winter subarctic',         'Subártico de inverno seco'),
    ('Dwd', 'Dry-winter extreme subarctic', 'Subártico extremo de inverno seco'),
    ('Dfa', 'Hot summer humid continental', 'Continental úmido de verão quente'),
    ('Dfb', 'Warm summer humid continental','Continental úmido de verão ameno'),
    ('Dfc', 'Subarctic',                    'Subártico'),
    ('Dfd', 'Extreme subarctic',            'Subártico extremo'),
    ('ET',  'Tundra',                       'Tundra'),
    ('EF',  'Ice cap',                      'Calota polar');

-- Seed: SiBCS main orders (13 classes). Admins may add sub-orders later.
INSERT INTO solo (sibcs_code, sibcs_label, descricao_pt, created_by) VALUES
    ('L', 'Latossolos',    'Solos profundos, bem drenados, intemperizados; comuns no Cerrado.',  '00000000-0000-0000-0000-000000000001'),
    ('P', 'Argissolos',    'Solos com horizonte B textural; gradiente textural marcante.',       '00000000-0000-0000-0000-000000000001'),
    ('N', 'Nitossolos',    'Solos profundos, argilosos, derivados de rochas básicas.',           '00000000-0000-0000-0000-000000000001'),
    ('C', 'Cambissolos',   'Solos pouco desenvolvidos com horizonte B incipiente.',              '00000000-0000-0000-0000-000000000001'),
    ('R', 'Neossolos',     'Solos jovens, pouco desenvolvidos (rasos ou arenosos).',             '00000000-0000-0000-0000-000000000001'),
    ('F', 'Plintossolos',  'Solos com plintita (concreções de ferro); frequentes em planícies.', '00000000-0000-0000-0000-000000000001'),
    ('V', 'Vertissolos',   'Solos argilosos expansivos; rachaduras profundas em estações secas.','00000000-0000-0000-0000-000000000001'),
    ('G', 'Gleissolos',    'Solos hidromórficos, encharcados; comuns em várzeas.',               '00000000-0000-0000-0000-000000000001'),
    ('O', 'Organossolos',  'Solos com alto teor de matéria orgânica; turfas.',                   '00000000-0000-0000-0000-000000000001'),
    ('E', 'Espodossolos',  'Solos arenosos com horizonte B espódico; comuns em restingas.',      '00000000-0000-0000-0000-000000000001'),
    ('S', 'Planossolos',   'Solos com horizonte B planossólico; má drenagem.',                   '00000000-0000-0000-0000-000000000001'),
    ('M', 'Chernossolos',  'Solos férteis com horizonte A chernozêmico (escuro, rico).',         '00000000-0000-0000-0000-000000000001'),
    ('T', 'Luvissolos',    'Solos com horizonte B textural e alta saturação por bases.',         '00000000-0000-0000-0000-000000000001');

-- Seed: solo.zarc_solo_tipo — approximate order-level mapping of the 13 seeded
-- SiBCS orders onto ZARC's three textural classes (by typical/dominant texture
-- of each order). SiBCS order does NOT strictly determine texture, so this is a
-- starting default — refine per soil survey where finer data exists.
-- Organossolos ('O') is left NULL: ZARC's mineral-texture scheme does not cover
-- organic soils.
UPDATE solo SET zarc_solo_tipo = 1 WHERE sibcs_code IN ('R', 'E');                      -- arenoso
UPDATE solo SET zarc_solo_tipo = 2 WHERE sibcs_code IN ('P', 'C', 'F', 'G', 'S', 'T');  -- médio
UPDATE solo SET zarc_solo_tipo = 3 WHERE sibcs_code IN ('L', 'N', 'V', 'M');            -- argiloso

-- =============================================================================
-- OBSERVATION LOCATION (shared geographic context)
-- =============================================================================
-- Replaces the 8-column geographic block (city/state/country/lat/lon/clima_id/
-- solo_id/solo_source) that previously appeared on every especie_* observation
-- table. Each observation row references one location via localizacao_id.
--
-- The application's ObservacaoLocalizacaoService creates a row here at
-- observation insert time:
--   1. derives clima_id from (lat, lon) via in-process Köppen lookup
--   2. derives solo_id from (lat, lon) via a PronaSolos point query (cached) or
--      accepts the user's manual override; solo_source records the origin.
-- =============================================================================
CREATE TABLE observacao_localizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima_id UUID,
    solo_id UUID,
    solo_source VARCHAR(20),
    solo_deteccao_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE observacao_localizacao IS 'Geographic context shared across all especie_* observation tables. One row per observation; clima/solo are derived from coords.';
COMMENT ON COLUMN observacao_localizacao.solo_source IS 'Origin of solo_id: pronasolos | user | expert | unknown';
COMMENT ON COLUMN observacao_localizacao.solo_deteccao_id IS 'The PronaSolos detection (solo_deteccao) that produced solo_id; NULL for manual/expert overrides.';

-- especie
-- unificada_para_id: when set, this row is a merged-away duplicate (a typo in
-- nome_cientifico) and points at the especie that replaced it. Merges chain —
-- that target may itself be a tombstone — so follow unificada_para_id to the
-- active canonical. Such rows are tombstones; list/search queries filter them out.
CREATE TABLE especie (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_cientifico VARCHAR(255),
    genero VARCHAR(100),
    familia VARCHAR(100),
    zarc_crop_code VARCHAR(60),
    variedade VARCHAR(255),
    unificada_para_id UUID,
    localizacao_id UUID,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- especie_unificacao
-- Audit log of species-merge operations. When an admin merges a duplicate
-- especie into the canonical one, every child row is re-pointed to the
-- canonical especie, the duplicate gets unificada_para_id set, and one row is
-- written here recording who did it and when.
--   nome_cientifico/genero/familia_duplicado: snapshot of the duplicate especie
--                   at merge time — lets undo recreate it even if its row was
--                   altered or re-merged since.
--   rows_movidas:   { "<table>": ["<row id>", ...] } — every re-pointed row, so
--                   the merge can be undone exactly.
--   rows_removidas: { "<table>": [ {full row}, ... ] } — rows deleted to avoid a
--                   UNIQUE conflict (especie_mes_evento), snapshotted for undo.
--   desfeita_em / desfeita_por: set when the merge is undone (kept for audit).
CREATE TABLE especie_unificacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_duplicada_id UUID NOT NULL,
    especie_canonica_id UUID NOT NULL,
    nome_cientifico_duplicado VARCHAR(255),
    genero_duplicado VARCHAR(100),
    familia_duplicado VARCHAR(100),
    nome_cientifico_canonico VARCHAR(255),
    motivo TEXT,
    rows_movidas JSONB NOT NULL DEFAULT '{}',
    rows_removidas JSONB NOT NULL DEFAULT '{}',
    unified_by UUID NOT NULL,
    unified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    desfeita_em TIMESTAMP(3),
    desfeita_por UUID
);

COMMENT ON TABLE especie_unificacao IS 'Audit history of species-merge (deduplication) operations';

-- variedade (variety/cultivar within a species)
-- A variety is a named sub-population of a species selected by farmers or
-- breeders. is_crioula marks traditional landrace varieties — maintained by
-- farming communities, adapted to local conditions, distinct from commercial
-- cultivars. nome is nullable to allow recording informally-named varieties.
CREATE TABLE variedade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    nome VARCHAR(255),
    is_crioula BOOLEAN NOT NULL DEFAULT FALSE,
    localizacao_id UUID,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE variedade IS 'Variety/cultivar within a species. is_crioula marks traditional landrace varieties.';
COMMENT ON COLUMN variedade.nome IS 'Variety name; NULL = unnamed or informally known variety.';
COMMENT ON COLUMN variedade.is_crioula IS 'TRUE = traditional landrace selected and maintained by farming communities.';

-- especie_nome_popular
CREATE TABLE especie_nome_popular (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    nome_popular VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE especie_nome_popular IS 'Popular/common names for species';

-- especie_variedade_activity_log
CREATE TABLE especie_variedade_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    dado_botanico_id UUID NOT NULL,
    id_no_dado_botanico UUID NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    activity_by UUID NOT NULL,
    activity_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_columns TEXT,
    column_data JSONB
);

COMMENT ON TABLE especie_variedade_activity_log IS 'Tracks all user activities (create, update, delete) on crowdsourced botanical data, at species or variety level';
COMMENT ON COLUMN especie_variedade_activity_log.variedade_id IS 'Set when the activity targets a specific variety; NULL for species-level data';
COMMENT ON COLUMN especie_variedade_activity_log.activity_type IS 'Type of activity: create, update, delete, merge, etc.';
COMMENT ON COLUMN especie_variedade_activity_log.modified_columns IS 'Comma-separated list of modified column names';
COMMENT ON COLUMN especie_variedade_activity_log.column_data IS 'JSON object with column names and values that were changed';

-- parte_da_planta
CREATE TABLE parte_da_planta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parte_da_planta VARCHAR(100) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

-- =============================================================================
-- BOTANICAL OBSERVATION VOCABULARIES (admin-extensible reference tables)
-- =============================================================================
-- Each especie_* observation table previously stored its main attribute as a
-- free-text VARCHAR(255). These reference tables replace that pattern with
-- controlled vocabularies — same shape as parte_da_planta. created_by is
-- nullable so seed rows don't need a placeholder user; the API enforces
-- non-null on user-added entries.
-- =============================================================================

-- luz: light requirements
CREATE TABLE luz (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    luz VARCHAR(100) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO luz (luz, descricao_pt, created_by) VALUES
    ('Sol pleno',     'Exposição direta ao sol durante a maior parte do dia.',     '00000000-0000-0000-0000-000000000001'),
    ('Meia-sombra',   'Algumas horas de sol direto e algumas horas de sombra.',    '00000000-0000-0000-0000-000000000001'),
    ('Sombra',        'Sem exposição direta ao sol; luz indireta.',                '00000000-0000-0000-0000-000000000001'),
    ('Sol filtrado',  'Luz solar filtrada por copas de árvores ou tela.',          '00000000-0000-0000-0000-000000000001');

-- necessidade_agua: water requirements
CREATE TABLE necessidade_agua (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    necessidade_agua VARCHAR(100) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO necessidade_agua (necessidade_agua, descricao_pt, created_by) VALUES
    ('Baixa',       'Tolerante à seca; rega esporádica.',          '00000000-0000-0000-0000-000000000001'),
    ('Média',       'Rega regular, evitando encharcamento.',       '00000000-0000-0000-0000-000000000001'),
    ('Alta',        'Solo sempre úmido; rega frequente.',          '00000000-0000-0000-0000-000000000001'),
    ('Muito alta',  'Aquática ou de áreas alagadas.',              '00000000-0000-0000-0000-000000000001');

-- polinizacao: pollination types
CREATE TABLE polinizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    polinizacao VARCHAR(100) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO polinizacao (polinizacao, descricao_pt, created_by) VALUES
    ('Anemofilia',         'Polinização pelo vento.',                                  '00000000-0000-0000-0000-000000000001'),
    ('Entomofilia',        'Polinização por insetos (abelhas, besouros, mariposas).',  '00000000-0000-0000-0000-000000000001'),
    ('Ornitofilia',        'Polinização por pássaros (beija-flores).',                 '00000000-0000-0000-0000-000000000001'),
    ('Quiropterofilia',    'Polinização por morcegos.',                                '00000000-0000-0000-0000-000000000001'),
    ('Hidrofilia',         'Polinização pela água.',                                   '00000000-0000-0000-0000-000000000001'),
    ('Autopolinização',    'A própria flor se poliniza.',                              '00000000-0000-0000-0000-000000000001'),
    ('Cleistogamia',       'Polinização dentro de flores fechadas.',                   '00000000-0000-0000-0000-000000000001');

-- propagacao: propagation methods
CREATE TABLE propagacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    propagacao VARCHAR(100) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO propagacao (propagacao, descricao_pt, created_by) VALUES
    ('Semente',             'Reprodução sexuada por sementes.',                  '00000000-0000-0000-0000-000000000001'),
    ('Estaca',              'Pedaço de caule, ramo ou raiz que enraíza.',        '00000000-0000-0000-0000-000000000001'),
    ('Divisão de touceira', 'Separação de plantas-mãe que formam touceira.',     '00000000-0000-0000-0000-000000000001'),
    ('Mergulhia',           'Galho enraíza enquanto preso à planta-mãe.',        '00000000-0000-0000-0000-000000000001'),
    ('Enxertia',            'União de garfo e porta-enxerto.',                   '00000000-0000-0000-0000-000000000001'),
    ('Bulbo',               'Propagação por bulbos.',                            '00000000-0000-0000-0000-000000000001'),
    ('Rizoma',              'Propagação por rizomas.',                           '00000000-0000-0000-0000-000000000001'),
    ('Tubérculo',           'Propagação por tubérculos.',                        '00000000-0000-0000-0000-000000000001'),
    ('Cultura de tecidos',  'Micropropagação in vitro.',                         '00000000-0000-0000-0000-000000000001');

-- habitat_natural: natural habitats / Brazilian biomes
CREATE TABLE habitat_natural (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    habitat_natural VARCHAR(150) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO habitat_natural (habitat_natural, descricao_pt, created_by) VALUES
    ('Mata Atlântica',         'Bioma de florestas tropicais costeiras.',            '00000000-0000-0000-0000-000000000001'),
    ('Cerrado',                'Bioma de savana brasileira.',                        '00000000-0000-0000-0000-000000000001'),
    ('Caatinga',               'Bioma semi-árido do nordeste.',                      '00000000-0000-0000-0000-000000000001'),
    ('Amazônia',               'Bioma de floresta tropical úmida.',                  '00000000-0000-0000-0000-000000000001'),
    ('Pampa',                  'Bioma de campos sulinos.',                           '00000000-0000-0000-0000-000000000001'),
    ('Pantanal',               'Bioma de planície alagada.',                         '00000000-0000-0000-0000-000000000001'),
    ('Restinga',               'Vegetação costeira sobre solos arenosos.',           '00000000-0000-0000-0000-000000000001'),
    ('Mangue',                 'Ecossistema costeiro de transição.',                 '00000000-0000-0000-0000-000000000001'),
    ('Campos de altitude',     'Vegetação rupestre em altitudes elevadas.',          '00000000-0000-0000-0000-000000000001'),
    ('Mata de araucárias',     'Floresta ombrófila mista.',                          '00000000-0000-0000-0000-000000000001'),
    ('Várzea',                 'Áreas alagadas periodicamente.',                     '00000000-0000-0000-0000-000000000001'),
    ('Cultivada',              'Espécie introduzida ou cultivada (não-nativa).',     '00000000-0000-0000-0000-000000000001');

-- uso_economico: economic uses
CREATE TABLE uso_economico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uso_economico VARCHAR(150) NOT NULL UNIQUE,
    descricao_pt TEXT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO uso_economico (uso_economico, descricao_pt, created_by) VALUES
    ('Alimentação humana',                'Frutas, verduras, grãos, raízes, etc.',                '00000000-0000-0000-0000-000000000001'),
    ('Alimentação animal',                'Forragem, ração, suplemento.',                         '00000000-0000-0000-0000-000000000001'),
    ('Forrageira',                        'Pastagem para animais.',                               '00000000-0000-0000-0000-000000000001'),
    ('Medicinal',                         'Uso fitoterápico ou farmacológico.',                   '00000000-0000-0000-0000-000000000001'),
    ('Ornamental',                        'Paisagismo, jardinagem, flor de corte.',               '00000000-0000-0000-0000-000000000001'),
    ('Madeireira',                        'Produção de madeira para construção ou móveis.',       '00000000-0000-0000-0000-000000000001'),
    ('Fibras',                            'Produção de fibras têxteis ou estruturais.',           '00000000-0000-0000-0000-000000000001'),
    ('Tinturaria',                        'Produção de corantes naturais.',                       '00000000-0000-0000-0000-000000000001'),
    ('Apícola',                           'Plantas melíferas para abelhas.',                      '00000000-0000-0000-0000-000000000001'),
    ('Adubação verde',                    'Cobertura ou enriquecimento do solo.',                 '00000000-0000-0000-0000-000000000001'),
    ('Cercas vivas',                      'Demarcação de áreas com plantas.',                     '00000000-0000-0000-0000-000000000001'),
    ('Quebra-vento',                      'Proteção contra ventos.',                              '00000000-0000-0000-0000-000000000001'),
    ('Recuperação de áreas degradadas',   'Restauração ecológica.',                               '00000000-0000-0000-0000-000000000001'),
    ('Combustível',                       'Lenha ou carvão.',                                     '00000000-0000-0000-0000-000000000001'),
    ('Cosméticos',                        'Óleos, extratos para cuidados pessoais.',              '00000000-0000-0000-0000-000000000001');

-- Marco Legal taxonomy block — same six columns appear on every crowdsourced
-- botanical contribution table. See API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md
-- and API/docs/politica_conhecimento_tradicional.md.

-- especie_habitat_natural
CREATE TABLE especie_habitat_natural (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    habitat_natural_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_habitat_natural IS 'Natural habitats where species are found';

-- especie_polinizacao
CREATE TABLE especie_polinizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    polinizacao_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_polinizacao IS 'Pollination types and methods';

-- especie_preferencia_solo
-- preferencia_solo: free-text description of the soil this species prefers
-- (a species attribute). The soil observed at a report location is separate —
-- it lives on observacao_localizacao, referenced here via localizacao_id.
CREATE TABLE especie_preferencia_solo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    preferencia_solo TEXT NOT NULL,
    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_preferencia_solo IS 'Soil type preferences';

-- especie_luz
CREATE TABLE especie_luz (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    luz_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_luz IS 'Light requirements (full sun, partial shade, shade, etc.)';

-- especie_necessidade_agua
CREATE TABLE especie_necessidade_agua (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    necessidade_agua_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_necessidade_agua IS 'Water requirements (low, medium, high, etc.)';

-- especie_uso_economico
CREATE TABLE especie_uso_economico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    uso_economico_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_uso_economico IS 'Economic uses of the species';

-- especie_propagacao
CREATE TABLE especie_propagacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    propagacao_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

COMMENT ON TABLE especie_propagacao IS 'Propagation methods (seed, cutting, division, etc.)';

-- referencia
CREATE TABLE referencia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255),
    ano INTEGER,
    link VARCHAR(500),
    editora VARCHAR(255),
    autor VARCHAR(255),
    capitulo VARCHAR(255)
);

-- propriedade_medicinal
CREATE TABLE propriedade_medicinal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    propriedade VARCHAR(255) NOT NULL,
    descricao TEXT,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

-- especie_propriedade_medicinal (crowdsourced botanical data — see
-- API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md for the design
-- behind the tipo_conhecimento taxonomy and the non-voting validation).
CREATE TABLE especie_propriedade_medicinal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    propriedade_medicinal_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Marco Legal da Biodiversidade taxonomy (Lei 13.123/2015). See
    -- API/docs/politica_conhecimento_tradicional.md for the full posture.
    --   experiencia_pessoal → contributor's own observation; default
    --   fonte_publicada     → cited public source (fonte_citacao required at app layer)
    -- The conhecimento_tradicional category was deliberately removed from
    -- the platform — see politica_conhecimento_tradicional.md § 1.3.
    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,           -- contributor attestation at submission
    attestation_at         TIMESTAMP(3),                             -- when the attestation was given

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

-- propriedade_agroecologica
CREATE TABLE propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    descricao TEXT,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

INSERT INTO propriedade_agroecologica (nome, descricao, created_by) VALUES
    ('Fixadora de nitrogênio',      'Fixa nitrogênio atmosférico no solo (leguminosas e simbiontes).',  '00000000-0000-0000-0000-000000000001'),
    ('Atrai polinizadores',         'Flores que atraem abelhas e outros polinizadores.',                '00000000-0000-0000-0000-000000000001'),
    ('Repelente de pragas',         'Afasta insetos-praga de cultivos vizinhos.',                       '00000000-0000-0000-0000-000000000001'),
    ('Planta companheira',          'Beneficia o crescimento de espécies cultivadas próximas.',         '00000000-0000-0000-0000-000000000001'),
    ('Cobertura de solo',           'Protege o solo da erosão e da perda de umidade.',                  '00000000-0000-0000-0000-000000000001'),
    ('Adubo verde',                 'Incorporada ao solo para enriquecê-lo com matéria orgânica.',      '00000000-0000-0000-0000-000000000001'),
    ('Quebra-vento',                'Reduz a velocidade do vento e protege outros cultivos.',           '00000000-0000-0000-0000-000000000001'),
    ('Atrai inimigos naturais',     'Abriga predadores e parasitoides que controlam pragas.',           '00000000-0000-0000-0000-000000000001'),
    ('Descompactadora de solo',     'Raízes profundas que rompem camadas compactadas.',                 '00000000-0000-0000-0000-000000000001'),
    ('Acumuladora de nutrientes',   'Concentra nutrientes do subsolo nas folhas (planta dinâmica).',    '00000000-0000-0000-0000-000000000001'),
    ('Controle de plantas espontâneas', 'Suprime o crescimento de plantas indesejadas.',                '00000000-0000-0000-0000-000000000001'),
    ('Atrai fauna',                 'Fornece alimento ou abrigo para aves e outros animais.',           '00000000-0000-0000-0000-000000000001');

-- especie_propriedade_agroecologica (crowdsourced botanical data — see the
-- strategy + Marco Legal taxonomy notes above on especie_propriedade_medicinal).
CREATE TABLE especie_propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    propriedade_agroecologica_id UUID NOT NULL,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Marco Legal da Biodiversidade taxonomy. See politica_conhecimento_tradicional.md.
    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

-- especie_mes_evento (crowdsourced phenological events — see the strategy
-- + Marco Legal taxonomy notes above on especie_propriedade_medicinal).
CREATE TABLE especie_mes_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    tipo_evento VARCHAR(50) NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Marco Legal da Biodiversidade taxonomy. See politica_conhecimento_tradicional.md.
    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    -- Confirmation by a credentialed reviewer surfaces as a badge on the
    -- entry; non-confirmed entries still display. FK constraint on revisor_id
    -- is added in the FK block at the bottom of this file.
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT,

    -- Phase 5 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md: the consensus
    -- signal is "N independent contributors said this". For that to surface,
    -- multiple users must be able to add the same (tipo_evento, mes) for the
    -- same especie — each user's row stands as one independent observation.
    -- The same user still can't double-add the same combination (the
    -- uniqueness includes created_by). Pre-Phase 5 this was per (especie,
    -- variedade, tipo_evento, mes).
    UNIQUE(especie_id, variedade_id, tipo_evento, mes, created_by)
);

COMMENT ON TABLE especie_mes_evento IS 'Unified table for phenological events (planting, flowering, fruiting)';
COMMENT ON COLUMN especie_mes_evento.tipo_evento IS 'Event type: plantio, floracao, frutificacao';
COMMENT ON COLUMN especie_mes_evento.mes IS 'Month number 1-12 (1=January, 12=December)';

-- especie_dias_plantio_colheita (crowdsourced botanical data — see the
-- strategy + Marco Legal taxonomy notes above on especie_propriedade_medicinal).
CREATE TABLE especie_dias_plantio_colheita (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    dias_min INTEGER,
    dias_max INTEGER,
    parte_da_planta_id UUID,

    localizacao_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Marco Legal da Biodiversidade taxonomy. See politica_conhecimento_tradicional.md.
    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT
);

-- especie_dicas_cultivo (crowdsourced cultivation tips — a YouTube video link
-- and/or a free-text tip on how to grow this species/variety). Unlike the other
-- especie_* tables this is how-to guidance rather than a geo-located observation,
-- so it carries no localizacao_id. Marco Legal taxonomy applies like every other
-- contribution. At least one of (video_url, texto) must be present.
CREATE TABLE especie_dicas_cultivo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    video_url TEXT,
    texto TEXT,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Marco Legal da Biodiversidade taxonomy. See politica_conhecimento_tradicional.md.
    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    -- Reviewer hierarchy (Phase 4 — revisor_botanico funcionalidade).
    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT,

    -- A dica must carry a video link, a text tip, or both — never empty.
    CONSTRAINT chk_especie_dicas_cultivo_has_content
        CHECK (video_url IS NOT NULL OR texto IS NOT NULL)
);

COMMENT ON TABLE especie_dicas_cultivo IS 'Crowdsourced cultivation tips (YouTube video and/or free text)';

-- =============================================================================
-- BOTANICAL DISCUSSION THREADS (Phase 6 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY)
-- =============================================================================
-- One thread per "cell": (especie, dimensao_tipo, optional regiao_chave). A
-- cell maps to one of the 11 categoria keys used by EspecieProfileService
-- (habitat_natural, luz, ..., propriedade_agroecologica). The dimensao_tipo
-- enum is NOT enforced in the schema — service-side validation
-- (DiscussaoBotanicaService) is the source of truth, matching the rest of
-- the especie_* tables where the categoria registry lives in TypeScript.
--
-- regiao_chave is the same UF granularity used by the Phase 5 consensus
-- rollup. NULL means "any region" (cross-UF discussion).
--
-- Soft-delete (`removido` + `removido_por` + `removido_em`) keeps the audit
-- trail intact and preserves reply threading; the corpo is redacted at the
-- service layer when reading. Moderators (`moderacao / gerenciar`) are the
-- only callers permitted to flip removido on someone else's message.
CREATE TABLE botanical_discussao (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id    UUID NOT NULL,
    dimensao_tipo VARCHAR(40) NOT NULL,
    regiao_chave  VARCHAR(40),
    criado_por    UUID NOT NULL,
    criado_em     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    corpo         TEXT NOT NULL,
    em_resposta_a UUID,
    removido      BOOLEAN NOT NULL DEFAULT FALSE,
    removido_por  UUID,
    removido_em   TIMESTAMP(3)
);

CREATE INDEX idx_botanical_discussao_cell
    ON botanical_discussao (especie_id, dimensao_tipo, regiao_chave, criado_em);
CREATE INDEX idx_botanical_discussao_em_resposta_a
    ON botanical_discussao (em_resposta_a)
    WHERE em_resposta_a IS NOT NULL;
CREATE INDEX idx_botanical_discussao_criado_por
    ON botanical_discussao (criado_por);
-- Moderation queue feed: pending (non-removido) messages ordered by recency.
CREATE INDEX idx_botanical_discussao_pending_moderation
    ON botanical_discussao (criado_em DESC)
    WHERE removido = FALSE;

ALTER TABLE botanical_discussao
ADD CONSTRAINT fk_botanical_discussao_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE botanical_discussao
ADD CONSTRAINT fk_botanical_discussao_criado_por
    FOREIGN KEY (criado_por) REFERENCES usuario(id) ON DELETE CASCADE;
-- Self-reference for reply threading. ON DELETE CASCADE would cascade through
-- a thread when the root is deleted; with soft-delete the actual DB-level
-- delete is rare, so the cascade is acceptable (and keeps orphaned replies
-- from accumulating in pathological cases).
ALTER TABLE botanical_discussao
ADD CONSTRAINT fk_botanical_discussao_em_resposta_a
    FOREIGN KEY (em_resposta_a) REFERENCES botanical_discussao(id) ON DELETE CASCADE;
ALTER TABLE botanical_discussao
ADD CONSTRAINT fk_botanical_discussao_removido_por
    FOREIGN KEY (removido_por) REFERENCES usuario(id) ON DELETE SET NULL;

COMMENT ON TABLE botanical_discussao IS 'Phase 6 threaded discussion per (especie, dimensao_tipo, optional regiao_chave). See API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md.';
COMMENT ON COLUMN botanical_discussao.dimensao_tipo IS 'One of the 11 categoria keys used by EspecieProfileService (habitat_natural, luz, ..., propriedade_agroecologica). Validated service-side.';
COMMENT ON COLUMN botanical_discussao.regiao_chave IS 'UF code (e.g. SP, RJ). NULL = cross-region discussion. Matches the Phase 5 consensus granularity.';
COMMENT ON COLUMN botanical_discussao.removido IS 'Soft-delete flag. corpo is redacted at the service layer when removido=TRUE. Moderators (moderacao/gerenciar) are the only callers permitted to remove others'' messages.';

-- =============================================================================
-- MARKETPLACE SYSTEM (MVP)
-- =============================================================================

-- unidade (units of measurement)
CREATE TABLE unidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unidade VARCHAR(50) NOT NULL UNIQUE
);

COMMENT ON TABLE unidade IS 'Units of measurement for products (kg, unidade, muda, pacote, etc.)';

-- Seed common Brazilian units used by Colheita / Post. Idempotent.
INSERT INTO unidade (unidade) VALUES
    ('kg'),
    ('g'),
    ('unidade'),
    ('dúzia'),
    ('maço'),
    ('mão'),
    ('l'),
    ('ml'),
    ('cabeça'),
    ('pé'),
    ('caixa'),
    ('pacote')
ON CONFLICT (unidade) DO NOTHING;

-- produto_titulo (product titles)
CREATE TABLE produto_titulo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    titulo VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_titulo IS 'Product title history';

-- produto_descricao (product descriptions)
CREATE TABLE produto_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_descricao IS 'Product description history';

-- produto_preco_unitario (price history per variant)
-- Each row is one price change on a specific produto_unidade_tipo. The price
-- is per pack of that tipo — not per base unit. So a tipo with
-- quantidade_por_unidade=0.2 (a 200 g pack) priced at R$ 1.20 means the buyer
-- pays R$ 1.20 for that pack, end of story; there is no per-kg derivation.
-- Latest row by (produto_unidade_tipo_id, created_at desc) is the active price.
CREATE TABLE produto_preco_unitario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_unidade_tipo_id UUID NOT NULL,
    preco_unitario DECIMAL(10,2) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_preco_unitario IS 'Per-variant price history. preco_unitario is per pack of the linked produto_unidade_tipo (not per base unit).';

-- produto_venda (product listings for sale)
-- The listing-level row. Stock + granularity + price all live one level down,
-- on produto_unidade_tipo (the variant the seller offers — "1 kg pack at R$ 5",
-- "200 g pack at R$ 1.20", etc.). Each tipo carries its own price history
-- (produto_preco_unitario.produto_unidade_tipo_id) and its own queue of
-- inventory rows (produto_unidade). SKIP LOCKED operates per-tipo so claims
-- are race-safe without serializing concurrent buyers of different variants.
CREATE TABLE produto_venda (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_vendedor_id UUID,
    usuario_vendedor_id UUID,
    grupo_origem_id UUID,
    usuario_origem_id UUID,
    especie_id UUID,
    variedade_id UUID,
    -- Optional provenance links: the seller may tie a crioula-seed listing to
    -- the plantio (planting) and/or colheita (harvest) the seeds came from, so
    -- the produto card can link to that record. Buyers can only open the linked
    -- record when it is super_public — the link flow promotes it on linking.
    -- ON DELETE SET NULL so deleting a plantio/colheita just unlinks the listing.
    plantio_id UUID,
    colheita_id UUID,
    processamento_id UUID,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    destaque BOOLEAN NOT NULL DEFAULT FALSE,
    -- Seed-listing flags. `semente_crioula` is the buyer-facing tick from
    -- Mercado.vue's create-produto modal — it narrows the listing to the
    -- legally exempt category (sementes crioulas / locais / tradicionais
    -- under Lei 11.326/2006 + Decreto 10.586/2020 for family farmers), as
    -- opposed to commercial seed sales which require RENASEM registration
    -- under Lei 10.711/2003. `is_doacao` further marks the listing as a
    -- free donation (skips the PIX flow client-side); the troca/doação of
    -- sementes crioulas between farmers is the canonical use case but the
    -- flag may be set on any produto.
    -- A listing with `semente_crioula = true` is only visible publicly once
    -- the seller has an approved row in `usuario_sementes_autorizacao` (the
    -- moderation queue verifies the seller's DAP/CAF or equivalent proof of
    -- family-farmer status).
    semente_crioula BOOLEAN NOT NULL DEFAULT FALSE,
    is_doacao BOOLEAN NOT NULL DEFAULT FALSE,
    -- Self-attestation that this listing complies with Lei 10.711/2003 (Sementes
    -- e Mudas). Only required when `semente_crioula = true`; the create-produto modal
    -- shows the checkbox conditionally. Recorded as a timestamp (NULL = never
    -- attested) so the row also captures *when* the seller declared compliance —
    -- gives a paper trail if the listing is later disputed. The column is
    -- additive to the per-seller usuario_sementes_autorizacao gate; the gate
    -- proves "this user may sell sementes", the attestation proves "the seller
    -- declared that this specific listing complies".
    compliance_attested_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_venda IS 'Product listings from sellers';
COMMENT ON COLUMN produto_venda.destaque IS 'Featured/highlighted product';
COMMENT ON COLUMN produto_venda.semente_crioula IS 'Seller declared this listing is a semente crioula (traditional/landrace seed — Lei 11.326/2006 + Decreto 10.586/2020 family-farmer exemption from RENASEM). Gated by usuario_sementes_autorizacao.';
COMMENT ON COLUMN produto_venda.is_doacao IS 'Listing is a donation (no PIX); typically combined with semente_crioula for seed exchanges between farmers.';
COMMENT ON COLUMN produto_venda.compliance_attested_at IS 'When the seller declared this listing complies with Lei 10.711/2003 and related regulations. Required when semente_crioula=true.';

-- produto_unidade_tipo (variant offered for a listing)
-- A seller's listing can offer multiple variants — "1 kg pack at R$ 5",
-- "200 g pack at R$ 1.20", "cesto de 5 kg at R$ 22" — each modeled as one
-- produto_unidade_tipo row. Each tipo has its own unit (kg / maço / unidade
-- / …), its own granularity (quantidade_por_unidade) and its own price
-- history (produto_preco_unitario.produto_unidade_tipo_id) and its own
-- inventory queue (produto_unidade rows, each FK back to the tipo).
--
-- The buyer transacts on a tipo, not on the listing — when they add to cart,
-- carrinho_item.produto_unidade_tipo_id identifies the variant. The SKIP
-- LOCKED stock claim is also scoped per tipo, so concurrent buyers of
-- different variants on the same listing never block each other.
CREATE TABLE produto_unidade_tipo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    unidade_id UUID NOT NULL,
    -- The granularity in the base unit's terms: 1.0 for a 1 kg pack;
    -- 0.2 for a 200 g pack; 1.0 for a single muda (when unidade=unidade).
    -- Must be > 0; precision matches produto_preco_unitario.preco_unitario.
    quantidade_por_unidade DECIMAL(14,4) NOT NULL
        CHECK (quantidade_por_unidade > 0),
    -- Optional human label for the variant ("Cesto duplo", "Pack pequeno").
    -- The frontend falls back to "<quantidade> <unidade>" when this is NULL.
    rotulo VARCHAR(120),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_unidade_tipo IS 'Variant offered for a listing (granularity + unidade + price). The buyer transacts on this, not on produto_venda directly.';
COMMENT ON COLUMN produto_unidade_tipo.quantidade_por_unidade IS 'Granularity in base-unit terms: 1.0 for a 1 kg pack, 0.2 for a 200 g pack, etc.';

CREATE INDEX idx_produto_unidade_tipo_produto_ativo
    ON produto_unidade_tipo (produto_id)
    WHERE ativo = TRUE AND deleted_at IS NULL;

-- produto_unidade (inventory queue — one row per pack)
-- Each row is one physical pack of stock for a specific variant. The status
-- column drives the SKIP LOCKED claim flow:
--
--    disponivel ──claim──► reservado ──confirm──► vendido
--                              │                     │
--                              │                     ├──refund──► devolvido
--                              ├──ttl-expire──► disponivel
--                              │
--                              └──cancel──► disponivel
--
--    retirado is for the seller pulling stock back off the market (e.g.
--    spoilage); not entered through the normal purchase flow.
--
-- The claim query (CompraService.claimUnits):
--   WITH picked AS (
--       SELECT id FROM produto_unidade
--        WHERE produto_unidade_tipo_id = $1 AND status = 'disponivel'
--        LIMIT $2
--        FOR UPDATE SKIP LOCKED
--   )
--   UPDATE produto_unidade SET status='reservado', reservado_por=$3,
--          reservado_em=NOW(), compra_produto_id=$4
--    WHERE id IN (SELECT id FROM picked)
--   RETURNING id;
--
-- Returning fewer rows than requested means stock ran out mid-claim; the
-- caller rolls back the transaction and throws Quantidade indisponível.
--
-- The lote + notas columns are per-pack provenance hooks — useful for
-- sementes crioulas later (which colheita, mãe-planta, etc.) but always
-- nullable.
CREATE TABLE produto_unidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_unidade_tipo_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'disponivel'
        CHECK (status IN ('disponivel', 'reservado', 'vendido', 'devolvido', 'retirado')),
    reservado_por UUID,
    reservado_em TIMESTAMP(3),
    compra_produto_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retirado_em TIMESTAMP(3),
    devolvido_em TIMESTAMP(3),
    lote VARCHAR(120),
    notas TEXT
);

COMMENT ON TABLE produto_unidade IS 'Per-pack inventory queue. SKIP LOCKED is scoped per produto_unidade_tipo_id so concurrent buyers of different variants never block each other.';
COMMENT ON COLUMN produto_unidade.status IS 'disponivel | reservado | vendido | devolvido | retirado';

-- The partial index is what makes SKIP LOCKED fast: the scan reads only
-- disponivel rows for the tipo we're claiming against, not the full table.
CREATE INDEX idx_produto_unidade_claim
    ON produto_unidade (produto_unidade_tipo_id)
    WHERE status = 'disponivel';
-- For TTL cleanup (expire stale reservations whose PIX never confirmed).
CREATE INDEX idx_produto_unidade_reservado_ttl
    ON produto_unidade (reservado_em)
    WHERE status = 'reservado';
-- For "what units fulfill this purchase line?" lookups.
CREATE INDEX idx_produto_unidade_compra_produto
    ON produto_unidade (compra_produto_id)
    WHERE compra_produto_id IS NOT NULL;

-- produto_imagem (product images)
CREATE TABLE produto_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_imagem IS 'Images associated with products';
COMMENT ON COLUMN produto_imagem.principal IS 'Main/primary product image';

-- usuario_sementes_autorizacao
-- Authorization queue for users who want to list `produto_venda.semente_crioula = true`
-- rows. Brazil's Lei 10.711/2003 (Lei de Sementes e Mudas) and Decreto 10.586/2020
-- regulate who can commercialize seeds; commercial sales generally require RENASEM
-- registration with MAPA, while family farmers / sementes crioulas have separate
-- (more permissive) rules. The seller submits a request + documents
-- (`documento_imagem` rows), another user with moderation privileges reviews them
-- and approves/rejects. On approval the API inserts a `notificacao` row of type
-- 'sementes_autorizado' pointing at this row (ref_tipo='usuario_sementes_autorizacao').
-- A user may have multiple requests over time (e.g. after a rejection) — the
-- "is the user currently authorized?" query looks for the most recent row with
-- status='aprovada'.
CREATE TABLE usuario_sementes_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- Lei 11.326/2006 + Decreto 10.586/2020 recognize three traditional
    -- categories of family farmers entitled to commercialize sementes crioulas
    -- without RENASEM registration:
    --   assentado  → beneficiary of agrarian-reform settlement (INCRA)
    --   indigena   → indigenous person living in a recognized territory
    --   quilombola → member of a recognized quilombola community
    --   outro      → other family-farmer category (DAP/CAF general)
    -- The reviewer cross-checks the attached documents against the claimed
    -- categoria when deciding whether to approve.
    categoria VARCHAR(20)
        CHECK (categoria IN ('assentado', 'indigena', 'quilombola', 'outro')),
    -- pendente   : awaiting moderator review
    -- aprovada   : reviewer accepted the documents; user may now list sementes
    -- rejeitada  : reviewer found the documents insufficient (rejection_reason filled)
    -- revogada   : a moderator later revoked a previously-approved authorization
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT
);

CREATE INDEX idx_usuario_sementes_autorizacao_user_status
    ON usuario_sementes_autorizacao (usuario_id, status);
CREATE INDEX idx_usuario_sementes_autorizacao_pending
    ON usuario_sementes_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE usuario_sementes_autorizacao IS 'Requests + reviews for the right to list semente_crioula. Backs the seed-seller moderation queue.';
COMMENT ON COLUMN usuario_sementes_autorizacao.status IS 'pendente → aprovada/rejeitada/revogada. Latest aprovada row = active authorization.';
COMMENT ON COLUMN usuario_sementes_autorizacao.observacao IS 'Free-text note the requester attached (e.g. species being sold, source of seeds).';

-- documento_imagem
-- Image-backed documents attached to a seed-seller authorization request: CPF,
-- RENASEM certificate, DAP (Declaração de Aptidão ao Pronaf), photos of the
-- lavoura, etc. The reviewer examines these before approving. `imagem_id`
-- points at the existing `imagem` table (same upload pipeline the rest of the
-- app uses); `descricao` lets the requester label each document
-- ("RENASEM_2026.pdf-photo", "DAP", "Foto do plantio").
CREATE TABLE documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_documento_imagem_autorizacao ON documento_imagem (autorizacao_id);

COMMENT ON TABLE documento_imagem IS 'Image-backed verification documents attached to a usuario_sementes_autorizacao request.';

-- denuncia — generic moderation report against any moderatable target. Replaces
-- the old denuncia_produto + denuncia_usuario. Exactly one target FK is set
-- (exclusive arc): produto / usuario / plantio / colheita / processamento /
-- planta_ou_semente. There is NO inline denounced/allowed column on those
-- tables anymore — a target is "denounced" while it has a denúncia row with
-- status pendente|procedente (derived in the services). mensagem_id/conversa_id
-- optionally cite the offending chat message for user reports.
CREATE TABLE denuncia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID,
    usuario_id UUID,
    plantio_id UUID,
    colheita_id UUID,
    processamento_id UUID,
    planta_ou_semente_id UUID,
    denunciante_id UUID NOT NULL,
    mensagem_id UUID,
    conversa_id UUID,
    motivo VARCHAR(40) NOT NULL
        CHECK (motivo IN ('ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro')),
    detalhe TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'procedente', 'improcedente')),
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    -- e.g. 'remover_produto', 'banir_usuario', 'avisar_vendedor', 'nenhuma'
    action_taken VARCHAR(40),
    -- Exactly one target FK must be set (exclusive arc).
    CONSTRAINT denuncia_alvo_unico CHECK (
        (produto_id IS NOT NULL)::int
      + (usuario_id IS NOT NULL)::int
      + (plantio_id IS NOT NULL)::int
      + (colheita_id IS NOT NULL)::int
      + (processamento_id IS NOT NULL)::int
      + (planta_ou_semente_id IS NOT NULL)::int = 1
    )
);

CREATE INDEX idx_denuncia_status ON denuncia (status, created_at);
-- Per-target-type indexes back the "is this target denounced?" derivation.
CREATE INDEX idx_denuncia_produto       ON denuncia (produto_id, status)            WHERE produto_id IS NOT NULL;
CREATE INDEX idx_denuncia_usuario       ON denuncia (usuario_id, status)            WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_denuncia_plantio       ON denuncia (plantio_id, status)            WHERE plantio_id IS NOT NULL;
CREATE INDEX idx_denuncia_colheita      ON denuncia (colheita_id, status)           WHERE colheita_id IS NOT NULL;
CREATE INDEX idx_denuncia_processamento ON denuncia (processamento_id, status)      WHERE processamento_id IS NOT NULL;
CREATE INDEX idx_denuncia_planta        ON denuncia (planta_ou_semente_id, status)  WHERE planta_ou_semente_id IS NOT NULL;
-- One denúncia per (target, denunciante) — re-reporting the same target hits these.
CREATE UNIQUE INDEX uq_denuncia_produto_user       ON denuncia (produto_id, denunciante_id)            WHERE produto_id IS NOT NULL;
CREATE UNIQUE INDEX uq_denuncia_usuario_user       ON denuncia (usuario_id, denunciante_id)            WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_denuncia_plantio_user       ON denuncia (plantio_id, denunciante_id)            WHERE plantio_id IS NOT NULL;
CREATE UNIQUE INDEX uq_denuncia_colheita_user      ON denuncia (colheita_id, denunciante_id)           WHERE colheita_id IS NOT NULL;
CREATE UNIQUE INDEX uq_denuncia_processamento_user ON denuncia (processamento_id, denunciante_id)      WHERE processamento_id IS NOT NULL;
CREATE UNIQUE INDEX uq_denuncia_planta_user        ON denuncia (planta_ou_semente_id, denunciante_id)  WHERE planta_ou_semente_id IS NOT NULL;

COMMENT ON TABLE denuncia IS 'Generic moderation reports. Exactly one target FK set; per-entity denounced state derives from rows with status pendente|procedente.';

-- plantio (planting records)
-- visibility defaults to 'private': planting records are personal by default;
-- the user opts in to share. The three levels are:
--   'private'      → only the creator can view
--   'public'       → friends (mutual followers) can view; non-friends cannot
--   'super_public' → anyone can view (subject to blocks)
-- Moderation state ("denounced") is derived from the `denuncia` table, not an
-- inline column. Visibility changes are tracked in plantio_public for audit.
CREATE TABLE plantio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    grupo_id UUID,
    planta_ou_semente_id UUID,
    localizacao_id UUID,
    data_plantio DATE,
    descricao TEXT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'super_public')),
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE plantio IS 'Planting records. visibility=private by default — owner must opt in to share.';
COMMENT ON COLUMN plantio.visibility IS 'private | public | super_public — see usuario_follow + usuario_block for enforcement.';

-- plantio_public (visibility-change history for plantio)
-- One row per visibility change. Lets us reconstruct who set what visibility
-- and when. Matches planta_ou_semente_public. Table name kept for continuity
-- but the column is now `visibility` (string), not `public` (boolean).
CREATE TABLE plantio_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plantio_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public', 'super_public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE plantio_public IS 'History of visibility changes for planting records';

-- planta_ou_semente (individual plant or seed instances)
-- visibility levels:
--   'private'      → only the creator can view
--   'public'       → friends (mutual followers) can view
--   'super_public' → anyone can view (subject to blocks)
CREATE TABLE planta_ou_semente (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    grupo_id UUID,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'super_public')),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

COMMENT ON TABLE planta_ou_semente IS 'Individual plant or seed instances';
COMMENT ON COLUMN planta_ou_semente.deleted_at IS 'Soft-delete marker — when set, the plant card is hidden but recoverable; NULL = active.';
COMMENT ON COLUMN planta_ou_semente.visibility IS 'private | public | super_public — see usuario_follow + usuario_block for enforcement.';

-- planta_ou_semente_public (visibility-change history)
CREATE TABLE planta_ou_semente_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    planta_ou_semente_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public', 'super_public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE planta_ou_semente_public IS 'History of visibility changes for plant/seed instances';

-- =============================================================================
-- LGPD / MARCO CIVIL — multi-contributor visibility consent
-- =============================================================================
-- A planta_ou_semente whose data (name, description, photos, etc.) has
-- contributions from more than one user CANNOT be made public unilaterally.
-- Brazilian law requires the consent of every data subject before their
-- personal contributions are exposed:
--   * LGPD (Lei nº 13.709/2018) — Art. 7º, I and Art. 8º on consent.
--   * Marco Civil da Internet (Lei nº 12.965/2014) — Art. 7º on user control
--     over personal data.
-- The two tables below implement a unanimous-consent voting flow: any
-- contributor can propose a non-private visibility level; every other
-- contributor must vote 'yes' before the change takes effect. A single 'no'
-- (or any not-yet-voted contributor) keeps the proposal pending. The
-- application layer is responsible for: (a) locking the planta to 'private'
-- while no proposal is approved, (b) auto-superseding older pending
-- proposals when a new one is opened, (c) updating planta_ou_semente.visibility
-- atomically once a proposal reaches unanimous approval.

-- planta_visibility_proposal (proposed visibility-change awaiting consent)
CREATE TABLE planta_visibility_proposal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    planta_ou_semente_id UUID NOT NULL,
    proposed_visibility VARCHAR(20) NOT NULL
        CHECK (proposed_visibility IN ('public', 'super_public')),
    proposed_by UUID NOT NULL,
    proposed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- pending  : awaiting votes
    -- approved : every contributor voted 'yes'; visibility was applied
    -- rejected : at least one contributor voted 'no'
    -- cancelled: proposer (or contributor with same status) cancelled the proposal
    -- superseded: a newer proposal replaced this one before resolution
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'superseded')),
    resolved_at TIMESTAMP(3),
    resolved_by UUID
);

CREATE INDEX idx_planta_visibility_proposal_planta_status
    ON planta_visibility_proposal (planta_ou_semente_id, status);

COMMENT ON TABLE planta_visibility_proposal IS 'Multi-contributor visibility-consent proposals — see LGPD/Marco Civil note above.';
COMMENT ON COLUMN planta_visibility_proposal.proposed_visibility IS 'Target level (only public or super_public — going back to private never needs consent).';
COMMENT ON COLUMN planta_visibility_proposal.status IS 'Lifecycle state — only one row per planta_ou_semente_id should be pending at a time.';

-- planta_visibility_vote (one row per contributor per proposal)
CREATE TABLE planta_visibility_vote (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id UUID NOT NULL,
    voter_id UUID NOT NULL,
    vote VARCHAR(10) NOT NULL
        CHECK (vote IN ('yes', 'no')),
    voted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (proposal_id, voter_id)
);

CREATE INDEX idx_planta_visibility_vote_proposal ON planta_visibility_vote (proposal_id);
CREATE INDEX idx_planta_visibility_vote_voter    ON planta_visibility_vote (voter_id);

COMMENT ON TABLE planta_visibility_vote IS 'A contributor''s yes/no vote on a planta_visibility_proposal. Unanimous yes is required for the proposal to be approved.';

-- gasto (expenses)
-- Each expense is attributed directly to a planting, a harvest, and/or a plant
-- (at least one is required). The previous gasto_aplicado junction was dropped:
-- a single expense is not split across multiple plantings, so direct nullable
-- FKs are simpler and let totals be aggregated without a join.
CREATE TABLE gasto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    valor DECIMAL(14,4) NOT NULL,
    descricao TEXT,
    data_gasto DATE,
    plantio_id UUID,
    colheita_id UUID,
    processamento_id UUID,
    planta_ou_semente_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    -- An expense must point at least at one of: a planting, a harvest, a
    -- processing step or a plant.
    CONSTRAINT chk_gasto_alvo CHECK (
        plantio_id IS NOT NULL OR colheita_id IS NOT NULL
        OR processamento_id IS NOT NULL OR planta_ou_semente_id IS NOT NULL
    )
);

COMMENT ON TABLE gasto IS 'Expense records, each attributed to a planting, harvest and/or plant.';
COMMENT ON COLUMN gasto.valor IS 'Amount spent (renamed from the old `gasto` column to avoid table==column name).';
COMMENT ON COLUMN gasto.data_gasto IS 'Optional date the expense refers to (separate from when it was recorded).';

-- Postgres does not auto-index FK columns; index the attribution targets so
-- "total gasto deste plantio/colheita/planta" stays cheap.
CREATE INDEX idx_gasto_plantio_id ON gasto (plantio_id) WHERE plantio_id IS NOT NULL;
CREATE INDEX idx_gasto_colheita_id ON gasto (colheita_id) WHERE colheita_id IS NOT NULL;
CREATE INDEX idx_gasto_processamento_id ON gasto (processamento_id) WHERE processamento_id IS NOT NULL;
CREATE INDEX idx_gasto_planta_ou_semente_id ON gasto (planta_ou_semente_id) WHERE planta_ou_semente_id IS NOT NULL;
CREATE INDEX idx_gasto_created_by ON gasto (created_by);

-- atividade_financeira (manual finance entries)
-- Standalone gasto/ganho rows added from the "Minhas finanças" screen, not
-- attached to any plantio/colheita/processamento/planta. `tipo` says which
-- side of the ledger the amount lands on.
CREATE TABLE atividade_financeira (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(10) NOT NULL,
    nome VARCHAR(255) NOT NULL,
    categoria VARCHAR(255),
    processo_rotulo VARCHAR(255),
    valor DECIMAL(14,4) NOT NULL,
    data_atividade DATE,
    especie_id UUID,
    produto_artesanal_id UUID,
    plantio_id UUID,
    colheita_id UUID,
    processamento_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    CONSTRAINT chk_atividade_financeira_tipo CHECK (tipo IN ('gasto', 'ganho'))
);

COMMENT ON TABLE atividade_financeira IS 'Manual finance entries (expense or income) added from the Minhas finanças screen, unattached to any production record.';
COMMENT ON COLUMN atividade_financeira.tipo IS 'gasto (expense) or ganho (income).';
COMMENT ON COLUMN atividade_financeira.categoria IS 'Grouping key of the atividade avulsa this lançamento belongs to; NULL on legacy/species-attached rows (they group by nome, which then doubles as title and category).';
COMMENT ON COLUMN atividade_financeira.processo_rotulo IS 'Free-text sub-group ("processamento") label inside an atividade avulsa — display-only.';
COMMENT ON COLUMN atividade_financeira.data_atividade IS 'Optional date the entry refers to (separate from when it was recorded).';
COMMENT ON COLUMN atividade_financeira.especie_id IS 'Optional species attribution — set when the entry was added from a species row; NULL for standalone category entries.';
COMMENT ON COLUMN atividade_financeira.produto_artesanal_id IS 'Optional produto-artesanal attribution — set when the entry was added from a produto artesanal row; NULL otherwise. At most one of especie_id/produto_artesanal_id is set.';
COMMENT ON COLUMN atividade_financeira.plantio_id IS 'Optional link to a concrete plantio the amount counts toward. At most one of plantio_id/colheita_id/processamento_id is set.';
COMMENT ON COLUMN atividade_financeira.colheita_id IS 'Optional link to a concrete colheita the amount counts toward.';
COMMENT ON COLUMN atividade_financeira.processamento_id IS 'Optional link to a concrete processamento the amount counts toward.';

CREATE INDEX idx_atividade_financeira_created_by ON atividade_financeira (created_by);
CREATE INDEX idx_atividade_financeira_especie_id ON atividade_financeira (especie_id) WHERE especie_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_produto_artesanal_id ON atividade_financeira (produto_artesanal_id) WHERE produto_artesanal_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_plantio_id ON atividade_financeira (plantio_id) WHERE plantio_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_colheita_id ON atividade_financeira (colheita_id) WHERE colheita_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_processamento_id ON atividade_financeira (processamento_id) WHERE processamento_id IS NOT NULL;

-- colheita (harvest records)
-- visibility defaults to 'private': harvest records are personal by default.
-- Same moderation + audit pattern as plantio. See plantio comments for the
-- meaning of each visibility level.
CREATE TABLE colheita (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID,
    variedade_id UUID,
    plantio_id UUID,
    grupo_id UUID,
    data_colheita DATE,
    quantidade_colhida DECIMAL(14,4),
    unidade_id UUID,
    descricao TEXT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'super_public')),
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    colhido_por UUID
);

COMMENT ON TABLE colheita IS 'Harvest records. visibility=private by default — owner must opt in to share.';
COMMENT ON COLUMN colheita.visibility IS 'private | public | super_public — see usuario_follow + usuario_block for enforcement.';

-- colheita_public (visibility-change history for colheita)
CREATE TABLE colheita_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colheita_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public', 'super_public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE colheita_public IS 'History of visibility changes for harvest records';

-- planta_nome (plant names)
CREATE TABLE planta_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    planta_ou_semente_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE planta_nome IS 'Names/titles for plants';

-- planta_descricao (plant descriptions)
CREATE TABLE planta_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    planta_ou_semente_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE planta_descricao IS 'Descriptions for plants';

-- planta_imagem (plant images)
CREATE TABLE planta_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    planta_ou_semente_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE planta_imagem IS 'Images associated with plants';

-- =============================================================================
-- PRODUTO ARTESANAL — handmade/processed products. Same core+history+image
-- pattern as planta_ou_semente, but NOT linked to a species and with no
-- plantio/colheita stages — only processamentos hang off it.
-- =============================================================================
CREATE TABLE produto_artesanal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'super_public')),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

COMMENT ON TABLE produto_artesanal IS 'Handmade/artisanal products — same pattern as planta_ou_semente but with no species and only processamentos as children.';
COMMENT ON COLUMN produto_artesanal.deleted_at IS 'Soft-delete marker — when set, the card is hidden but recoverable; NULL = active.';

-- produto_artesanal_public (visibility-change history)
CREATE TABLE produto_artesanal_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public', 'super_public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_public IS 'History of visibility changes for artisanal products';

-- produto_artesanal_nome (names/titles, append-only history)
CREATE TABLE produto_artesanal_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_nome IS 'Names/titles for artisanal products';

-- produto_artesanal_descricao (descriptions, append-only history)
CREATE TABLE produto_artesanal_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_descricao IS 'Descriptions for artisanal products';

-- produto_artesanal_imagem (product images)
CREATE TABLE produto_artesanal_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_artesanal_imagem IS 'Images associated with artisanal products';

-- plantio_imagem (planting-event images)
-- Captures the state of the field at the time of planting (bare soil, sowing,
-- seedlings going in). Distinct from planta_imagem, which documents the plant
-- itself over its lifetime.
CREATE TABLE plantio_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plantio_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    data_da_imagem DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE plantio_imagem IS 'Images of a planting event (evidence of when/where it happened).';
COMMENT ON COLUMN plantio_imagem.principal IS 'Main/primary image for this planting.';
COMMENT ON COLUMN plantio_imagem.data_da_imagem IS 'Optional date the photo was taken (distinct from upload time in created_at).';

-- colheita_imagem (harvest-event images)
-- Captures the harvest itself (yield photos, baskets full, weighing). Useful
-- for provenance and verifying quantidade_colhida values claimed in `colheita`.
CREATE TABLE colheita_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colheita_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    data_da_imagem DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE colheita_imagem IS 'Images of a harvest event (evidence of yield, provenance for marketplace listings).';
COMMENT ON COLUMN colheita_imagem.principal IS 'Main/primary image for this harvest.';
COMMENT ON COLUMN colheita_imagem.data_da_imagem IS 'Optional date the photo was taken (distinct from upload time in created_at).';

-- plantio_comentario (dated user comments on a planting)
-- The user can attach multiple comments to the same plantio over time
-- (e.g. observation logs). data_do_comentario lets the comment refer to a
-- specific day, separate from the upload time in created_at.
CREATE TABLE plantio_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plantio_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    data_do_comentario DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE plantio_comentario IS 'Dated user comments on a planting (observation log).';
COMMENT ON COLUMN plantio_comentario.data_do_comentario IS 'Optional date the comment refers to (separate from when it was written).';

-- colheita_comentario (dated user comments on a harvest)
CREATE TABLE colheita_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colheita_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    data_do_comentario DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE colheita_comentario IS 'Dated user comments on a harvest (observation log).';
COMMENT ON COLUMN colheita_comentario.data_do_comentario IS 'Optional date the comment refers to (separate from when it was written).';

-- processamento (post-harvest seed processing / beneficiamento)
-- Links to the colheita whose seeds were processed: extraction, fermentation,
-- drying, cleaning, treatment, storage. Carries the buyer-facing trust data for
-- sementes crioulas (germination rate + lote). Same moderation + 3-tier
-- visibility + soft-delete pattern as colheita.
CREATE TABLE processamento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colheita_id UUID,
    -- A processamento can belong to a colheita OR to a produto_artesanal (or neither).
    produto_artesanal_id UUID,
    especie_id UUID,
    variedade_id UUID,
    grupo_id UUID,
    -- Free-form label (UI suggests extracao/fermentacao/secagem/limpeza/
    -- tratamento/armazenamento/fabricacao/pintura/outro, but users may type
    -- their own). The old CHECK-list was dropped when tipo became free-form.
    tipo VARCHAR(30),
    data_processamento DATE,
    taxa_germinacao DECIMAL(5,2),
    lote VARCHAR(120),
    descricao TEXT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'super_public')),
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE processamento IS 'Post-harvest seed processing (beneficiamento) linked to a colheita. taxa_germinacao + lote are the buyer-facing trust data for sementes crioulas.';
COMMENT ON COLUMN processamento.tipo IS 'extracao | fermentacao | secagem | limpeza | tratamento | armazenamento | outro';
COMMENT ON COLUMN processamento.taxa_germinacao IS 'Germination-test result as a percentage (0–100).';
COMMENT ON COLUMN processamento.visibility IS 'private | public | super_public — same enforcement as colheita.';

-- processamento_public (visibility-change history for processamento)
CREATE TABLE processamento_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    processamento_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public', 'super_public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE processamento_public IS 'History of visibility changes for processing records';

-- processamento_imagem (processing-event images)
CREATE TABLE processamento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    processamento_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    data_da_imagem DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE processamento_imagem IS 'Images of a processing event (drying racks, germination test, packaging/lote).';
COMMENT ON COLUMN processamento_imagem.principal IS 'Main/primary image for this processing.';
COMMENT ON COLUMN processamento_imagem.data_da_imagem IS 'Optional date the photo was taken (distinct from upload time in created_at).';

-- processamento_comentario (dated user comments on a processing)
CREATE TABLE processamento_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    processamento_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    data_do_comentario DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE processamento_comentario IS 'Dated user comments on a processing (observation log).';
COMMENT ON COLUMN processamento_comentario.data_do_comentario IS 'Optional date the comment refers to (separate from when it was written).';

-- compra (orders/purchases)
CREATE TABLE compra (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_comprador_id UUID NOT NULL,
    grupo_comprador_id UUID,
    usuario_vendedor_id UUID,
    grupo_vendedor_id UUID,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    endereco_id UUID,
    status VARCHAR(50) DEFAULT 'pending',
    payment_method VARCHAR(50),
    total_amount DECIMAL(14,4),
    paid_at TIMESTAMP(3)
);

COMMENT ON TABLE compra IS 'Customer orders. Current state is `status` (denormalized cache); the full who/when transition history — including reverts — lives in compra_status_evento.';
COMMENT ON COLUMN compra.status IS 'Current order status (cache of the latest compra_status_evento): pending, pago, separado, conferido, entregue, cancelado, reembolsado.';

-- compra_status_evento (append-only audit log of every status transition).
-- Source of truth for the order workflow history: each forward step, payment,
-- cancellation, refund AND revert appends one immutable row, so undoing a step
-- is recorded rather than erasing it. `compra.status` mirrors the latest row.
CREATE TABLE compra_status_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    de_status VARCHAR(50),                 -- NULL on the 'criar' (creation) event
    para_status VARCHAR(50) NOT NULL,
    acao VARCHAR(20) NOT NULL,             -- criar|pagar|separar|conferir|entregar|reverter|cancelar|reembolsar
    ator_id UUID,                          -- usuario who triggered it; NULL = PIX webhook/system
    nota TEXT,
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_compra_status_evento_compra ON compra_status_evento (compra_id, criado_em);

COMMENT ON TABLE compra_status_evento IS 'Append-only history of compra status transitions (forward, revert, cancel, refund). Source of truth for the order audit timeline; compra.status is the cache.';

-- compra_produto (order line items — one row per cart line, per variant)
-- post_id is the produto_venda (listing) snapshot at purchase time;
-- produto_unidade_tipo_id is the variant the buyer actually purchased.
-- quantidade is the number of packs in this line. The N specific
-- produto_unidade rows that fulfill the line link back via
-- produto_unidade.compra_produto_id (so the per-pack identity is recoverable
-- — useful for refund-individual-pack flows or sementes-crioulas lot tracing).
-- preco_unitario_snapshot is now per pack (not per base unit), matching
-- the new pricing model on produto_preco_unitario.
-- quantidade_por_unidade_snapshot preserves the granularity at purchase
-- time even if the seller later changes the tipo (e.g. reshapes 200 g packs
-- to 250 g packs).
CREATE TABLE compra_produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    post_id UUID NOT NULL,                 -- produto_venda.id (the listing)
    produto_unidade_tipo_id UUID NOT NULL, -- the variant transacted on
    quantidade INTEGER NOT NULL,           -- packs of this variant
    preco_unitario_snapshot DECIMAL(14,4) NOT NULL,
    quantidade_por_unidade_snapshot DECIMAL(14,4) NOT NULL,
    titulo_snapshot VARCHAR(255),
    descricao_snapshot TEXT,
    unidade_snapshot VARCHAR(50),
    rotulo_snapshot VARCHAR(120),
    nao_entregue BOOLEAN NOT NULL DEFAULT FALSE,
    nao_entregue_informado_por UUID,
    nao_entregue_informado_at TIMESTAMP(3),
    nao_entregue_note TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE compra_produto IS 'Order line item — one row per (compra, variant) tuple. The specific packs fulfilling the line are produto_unidade rows with compra_produto_id=this.id.';
COMMENT ON COLUMN compra_produto.preco_unitario_snapshot IS 'Price per pack at time of purchase (NOT per base unit).';
COMMENT ON COLUMN compra_produto.quantidade_por_unidade_snapshot IS 'Granularity of the variant at purchase time (e.g. 0.2 for a 200 g pack).';
COMMENT ON COLUMN compra_produto.titulo_snapshot IS 'Listing title at time of purchase';
COMMENT ON COLUMN compra_produto.descricao_snapshot IS 'Listing description at time of purchase';
COMMENT ON COLUMN compra_produto.unidade_snapshot IS 'Base unit at time of purchase (kg, unidade, maço, etc.)';
COMMENT ON COLUMN compra_produto.rotulo_snapshot IS 'Variant label at time of purchase (e.g. "Cesto duplo"); NULL when the variant had no label.';
COMMENT ON COLUMN compra_produto.nao_entregue IS 'Flag indicating item was not delivered';
COMMENT ON COLUMN compra_produto.nao_entregue_informado_por IS 'User who reported the item as not delivered';
COMMENT ON COLUMN compra_produto.nao_entregue_informado_at IS 'When the non-delivery was reported';
COMMENT ON COLUMN compra_produto.nao_entregue_note IS 'Notes or reason why the item was not delivered';

-- compra_produto_imagem_snapshot (product images at time of purchase)
CREATE TABLE compra_produto_imagem_snapshot (
    compra_produto_id UUID NOT NULL,
    produto_imagem_id UUID NOT NULL
);

COMMENT ON TABLE compra_produto_imagem_snapshot IS 'Snapshot of product images at time of purchase';

-- pagamento_pix (PIX payments with webhook support)
CREATE TABLE pagamento_pix (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL UNIQUE,
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    qr_code_text TEXT,
    qr_code_image_url VARCHAR(500),
    txid VARCHAR(100) UNIQUE,
    end_to_end_id VARCHAR(100),
    pix_amount DECIMAL(14,4) NOT NULL,
    pix_status VARCHAR(50) DEFAULT 'pending',
    expires_at TIMESTAMP(3),
    paid_at TIMESTAMP(3),
    seller_amount DECIMAL(14,4),
    platform_amount DECIMAL(14,4),
    splits JSONB,
    last_webhook_type VARCHAR(50),
    last_webhook_payload JSONB,
    last_webhook_at TIMESTAMP(3),
    webhook_count INTEGER DEFAULT 0,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE pagamento_pix IS 'PIX payment details with webhook integration and payment splits';
COMMENT ON COLUMN pagamento_pix.txid IS 'PIX transaction ID from payment provider';
COMMENT ON COLUMN pagamento_pix.end_to_end_id IS 'PIX end-to-end transaction identifier';
COMMENT ON COLUMN pagamento_pix.splits IS 'JSON object containing payment split details for marketplace commission';
COMMENT ON COLUMN pagamento_pix.last_webhook_payload IS 'Last webhook payload received from payment provider';
COMMENT ON COLUMN pagamento_pix.webhook_count IS 'Total number of webhooks received for this payment';

-- avaliacao_produto (product reviews)
CREATE TABLE avaliacao_produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(produto_id, usuario_id)
);

COMMENT ON TABLE avaliacao_produto IS 'Product reviews and ratings';
COMMENT ON COLUMN avaliacao_produto.nota IS 'Rating from 1 to 5 stars';

-- avaliacao_produto_comentario (product review comments)
CREATE TABLE avaliacao_produto_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    avaliacao_produto_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE avaliacao_produto_comentario IS 'Comments on product reviews';

-- avaliacao_vendedor (seller reviews)
CREATE TABLE avaliacao_vendedor (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_vendedor_id UUID,
    grupo_vendedor_id UUID,
    comprador_id UUID NOT NULL,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(usuario_vendedor_id, grupo_vendedor_id, comprador_id)
);

COMMENT ON TABLE avaliacao_vendedor IS 'Seller reviews and ratings';
COMMENT ON COLUMN avaliacao_vendedor.nota IS 'Rating from 1 to 5 stars';

-- avaliacao_vendedor_comentario (seller review comments)
CREATE TABLE avaliacao_vendedor_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    avaliacao_vendedor_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE avaliacao_vendedor_comentario IS 'Comments on seller reviews';

-- carrinho_item — persistent shopping cart, one row per (usuario, variant).
-- The frontend Pinia store hydrates from /auth/carrinho on login so the cart
-- survives reloads and re-logins. quantidade is the desired pack count for
-- the variant; actual stock availability is re-checked by
-- CompraService.createFromCart at checkout (which runs the SKIP LOCKED
-- claim per variant). produto_unidade_tipo_id cascades on tipo delete so a
-- cart can never reference a removed variant.
CREATE TABLE carrinho_item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    produto_unidade_tipo_id UUID NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(usuario_id, produto_unidade_tipo_id),
    FOREIGN KEY (produto_unidade_tipo_id) REFERENCES produto_unidade_tipo(id) ON DELETE CASCADE
);

CREATE INDEX carrinho_item_usuario_id_idx ON carrinho_item(usuario_id);

COMMENT ON TABLE carrinho_item IS 'Persistent shopping cart — one row per (usuario, variant)';

-- notificacao (Phase 11a) — one row per notification delivered to one user.
-- ref_tipo/ref_id are a soft link (no FK) to the originating entity, which
-- varies by tipo: compra | produto_venda | avaliacao | conversa.
CREATE TABLE notificacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    tipo VARCHAR(40) NOT NULL,
    titulo VARCHAR(160) NOT NULL,
    corpo TEXT,
    ref_tipo VARCHAR(40),
    ref_id UUID,
    dados JSONB,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    lida_at TIMESTAMP(3),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE notificacao IS 'Per-user notifications (order events, reviews, chat). ref_tipo/ref_id soft-link the source entity.';

CREATE INDEX idx_notificacao_usuario_unread ON notificacao (usuario_id, lida, created_at DESC);

-- conversa (Phase 11b) — one chat thread per order (compra). Participants are the
-- order's buyer and seller; compra_id is nullable to allow future product-question
-- threads (produto_venda-scoped) reusing the same table.
CREATE TABLE conversa (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID,
    usuario_comprador_id UUID NOT NULL,
    usuario_vendedor_id UUID NOT NULL,
    last_message_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT conversa_compra_unica UNIQUE (compra_id)
);

COMMENT ON TABLE conversa IS 'Buyer<->seller chat thread scoped to an order (one per compra).';

CREATE INDEX idx_conversa_comprador ON conversa (usuario_comprador_id, last_message_at DESC);
CREATE INDEX idx_conversa_vendedor  ON conversa (usuario_vendedor_id, last_message_at DESC);
-- Direct (orderless) buyer<->seller threads have compra_id IS NULL. Allow only
-- one such thread per (buyer, seller) pair so "message the seller" from a
-- product card is get-or-create and race-safe. Order-scoped threads keep their
-- own uniqueness via conversa_compra_unica.
CREATE UNIQUE INDEX uq_conversa_direct
    ON conversa (usuario_comprador_id, usuario_vendedor_id)
    WHERE compra_id IS NULL;

-- mensagem (Phase 11b) — one chat message; remetente_id is one of the thread's two
-- participants; `lida` is set when the recipient reads it.
CREATE TABLE mensagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversa_id UUID NOT NULL,
    remetente_id UUID NOT NULL,
    corpo TEXT NOT NULL,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    lida_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Soft-delete. The sender may delete their own message within 15 minutes of
    -- sending it (enforced in ChatService); the row stays so the thread keeps a
    -- placeholder ("mensagem removida") instead of leaving a gap.
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

COMMENT ON TABLE mensagem IS 'A single chat message within a conversa.';
COMMENT ON COLUMN mensagem.deleted IS 'Soft-deleted by the sender (only allowed within 15 min of created_at).';

CREATE INDEX idx_mensagem_conversa ON mensagem (conversa_id, created_at);

-- (User reports now live in the generic `denuncia` table via usuario_id.)

-- Badges and achievements for gamification
CREATE TABLE contributor_badge (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    badge_name VARCHAR(100) NOT NULL UNIQUE,
    badge_description TEXT NOT NULL,
    badge_icon VARCHAR(100),
    badge_level VARCHAR(20) NOT NULL,
    requirements JSONB NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE contributor_badge IS 'Badges to recognize quality contributions and encourage participation';
COMMENT ON COLUMN contributor_badge.badge_level IS 'bronze, silver, gold, platinum';

-- Track which badges users have earned
CREATE TABLE usuario_badge (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    badge_id UUID NOT NULL,
    earned_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(usuario_id, badge_id)
);

COMMENT ON TABLE usuario_badge IS 'Badges earned by contributors';

-- device_detail
CREATE TABLE device_detail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint_hash VARCHAR(128),
    MAC_address VARCHAR(17),
    user_agent TEXT,
    device_type VARCHAR(50),
    screen_resolution VARCHAR(20),
    screen_color_depth INTEGER,
    pixel_ratio DECIMAL(3,2),
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);

-- sessao_detail
CREATE TABLE sessao_detail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    sessao_id UUID,
    device_detail_id UUID,
    logout_time TIMESTAMP(3),
    two_factor_attempt_id UUID,
    login_attempt_id UUID,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    revoked BOOLEAN DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    revoked_reason VARCHAR(100),
    suspicious_device_id UUID
);

-- sessao_ip_log — one row per IP change observed on a session
CREATE TABLE sessao_ip_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sessao_id UUID NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    recorded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- termos_de_uso (master table for terms of use documents)
CREATE TABLE termos_de_uso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_limite TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE termos_de_uso IS 'Master table for terms of use document versions';

-- usuario_termos_de_uso (user acceptance records)
CREATE TABLE usuario_termos_de_uso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termos_de_uso_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    signed BOOLEAN NOT NULL DEFAULT FALSE,
    signed_at TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE usuario_termos_de_uso IS 'Terms of use acceptance records by users';

-- politica_de_privacidade (master table for privacy policy documents)
CREATE TABLE politica_de_privacidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_limite TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE politica_de_privacidade IS 'Master table for privacy policy document versions';

-- usuario_politica_de_privacidade (user acceptance records)
CREATE TABLE usuario_politica_de_privacidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    politica_de_privacidade_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    signed BOOLEAN NOT NULL DEFAULT FALSE,
    signed_at TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE usuario_politica_de_privacidade IS 'Privacy policy acceptance records by users';

-- suspicious_activity_log
CREATE TABLE suspicious_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_detail_id UUID, -- Made optional to log IP spoofing from unknown devices
    sessao_id UUID,
    login_attempt_id UUID,
    two_factor_attempt_id UUID,
    password_reset_attempt_id UUID,
    forbidden_user_activity_log_id UUID,
    risk_score INTEGER,
    reason VARCHAR(255),
    auto_action_taken VARCHAR(100),
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    review_note TEXT,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);

-- auto_action_log: Dedicated audit log for automated security actions
CREATE TABLE auto_action_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Link to suspicious activity that triggered this action
    suspicious_activity_log_id UUID NOT NULL,
    
    -- Action details
    action_type VARCHAR(50) NOT NULL,
    action_status VARCHAR(20) NOT NULL DEFAULT 'executed',
    
    -- Context
    device_detail_id UUID, -- Made optional for IP spoofing from unknown devices
    usuario_id UUID,
    ip_address VARCHAR(45),
    
    -- Security details
    risk_score INTEGER NOT NULL,
    threat_reason VARCHAR(255) NOT NULL,
    
    -- Action results (JSONB for flexibility)
    action_result JSONB NOT NULL DEFAULT '{}',
    
    -- Linked security events (for traceability)
    sessao_id UUID,
    login_attempt_id UUID,
    two_factor_attempt_id UUID,
    password_reset_attempt_id UUID,
    
    -- Review information
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    review_note TEXT,
    
    -- Execution details
    executed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    execution_time_ms INTEGER,
    error_message TEXT,
    
    -- Timestamps
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ip_block
CREATE TABLE ip_block (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- IP address to block (supports IPv4 and IPv6)
    ip_address VARCHAR(45) NOT NULL,
    
    -- Block timing
    blocked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP(3) NOT NULL,
    
    -- Block reason and severity
    reason TEXT NOT NULL,
    risk_score INTEGER,
    
    -- Who/what blocked this IP
    blocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    auto_action_log_id UUID REFERENCES auto_action_log(id) ON DELETE CASCADE,
    
    -- Unblock information
    unblocked_at TIMESTAMP(3),
    unblocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    unblock_reason TEXT,
    
    -- Timestamps
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for fast IP block lookups
CREATE INDEX idx_ip_block_active ON ip_block(ip_address, expires_at) 
    WHERE unblocked_at IS NULL;
CREATE INDEX idx_ip_block_lookup ON ip_block(ip_address, blocked_at);
CREATE INDEX idx_ip_block_auto_action ON ip_block(auto_action_log_id);

COMMENT ON TABLE ip_block IS 'Tracks blocked IP addresses with time-based expiry and manual unblock support';
COMMENT ON INDEX idx_ip_block_active IS 'Fast lookup for active (non-expired, non-unblocked) IP blocks';

-- tabela
CREATE TABLE tabela (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(100) NOT NULL UNIQUE
);

-- dado_botanico
CREATE TABLE dado_botanico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(100) NOT NULL UNIQUE
);

-- dado_botanico_voto
CREATE TABLE dado_botanico_voto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    dado_botanico_id UUID NOT NULL,
    id_no_dado_botanico UUID NOT NULL,
    up_or_down_vote BOOLEAN NOT NULL,
    is_expert BOOLEAN NOT NULL DEFAULT FALSE,
    note TEXT,
    voted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(usuario_id, dado_botanico_id, id_no_dado_botanico)
);

COMMENT ON TABLE dado_botanico_voto IS 'Tracks user votes (upvotes/downvotes) on crowdsourced species data';
COMMENT ON COLUMN dado_botanico_voto.up_or_down_vote IS 'TRUE = upvote, FALSE = downvote';
COMMENT ON COLUMN dado_botanico_voto.is_expert IS 'TRUE if this vote should be counted as an expert vote';
COMMENT ON COLUMN dado_botanico_voto.id_no_dado_botanico IS 'The UUID of the specific record being voted on';
COMMENT ON COLUMN dado_botanico_voto.note IS 'Optional note explaining the vote or providing additional context';

-- dado_botanico_referencia
CREATE TABLE dado_botanico_referencia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    dado_botanico_id UUID NOT NULL,
    id_no_dado_botanico UUID NOT NULL,
    referencia_id UUID NOT NULL
);

COMMENT ON TABLE dado_botanico_referencia IS 'Links references/citations to botanical data entries';

-- tabela_modificada
CREATE TABLE tabela_modificada (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tabela_id UUID NOT NULL,
    id_na_tabela_modificada UUID
);

-- user_activity_log
CREATE TABLE user_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sessao_detail_id UUID,
    usuario_id UUID,
    device_detail_id UUID,
    ip_address VARCHAR(45),
    timestamp TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    http_method VARCHAR(10),
    endpoint VARCHAR(255),
    status_code INTEGER,
    tabela_modificada_id UUID,
    usuario_termos_de_uso_id UUID,
    usuario_politica_de_privacidade_id UUID
);

-- usuario_nome
CREATE TABLE usuario_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nome VARCHAR(255) NOT NULL
);

-- login_attempt
CREATE TABLE login_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    device_detail_id UUID,
    email VARCHAR(255),
    success BOOLEAN NOT NULL,
    attempt_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    failure_reason VARCHAR(255)
);


-- usuario_lockout
CREATE TABLE usuario_lockout (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    locked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_until TIMESTAMP(3) NOT NULL,
    reason VARCHAR(255),
    device_detail_id UUID,
    locked_by UUID,
    unlocked_at TIMESTAMP(3),
    unlocked_by UUID
);

-- usuario_trusted_device
CREATE TABLE usuario_trusted_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    trusted BOOLEAN NOT NULL DEFAULT TRUE,
    trusted_by UUID,
    untrusted_at TIMESTAMP(3),
    untrusted_by UUID
);

-- usuario_forbidden_device
CREATE TABLE usuario_forbidden_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forbidden_by UUID,
    unforbidden BOOLEAN NOT NULL DEFAULT FALSE,
    unforbidden_at TIMESTAMP(3),
    unforbidden_by UUID
);

-- forbidden_device
CREATE TABLE forbidden_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forbidden_by UUID,
    unforbidden BOOLEAN NOT NULL DEFAULT FALSE,
    unforbidden_at TIMESTAMP(3),
    unforbidden_by UUID
);

-- two_factor_attempt
CREATE TABLE two_factor_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID,
    attempt_type VARCHAR(30) NOT NULL,
    method VARCHAR(20),
    success BOOLEAN NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    failure_reason VARCHAR(255)
);

-- two_factor_email_otp
CREATE TABLE two_factor_email_otp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- two_factor_recovery
CREATE TABLE two_factor_recovery (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMP(3) NOT NULL,
    completed_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_two_factor_mobile_enabled
CREATE TABLE usuario_two_factor_mobile_enabled (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    enabled BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- usuario_two_factor_mobile_required
CREATE TABLE usuario_two_factor_mobile_required (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    required BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- usuario_two_factor_email_enabled
CREATE TABLE usuario_two_factor_email_enabled (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    enabled BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- password_reset_token
CREATE TABLE password_reset_token (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    revoked BOOLEAN DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- password_reset_attempt
CREATE TABLE password_reset_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    email VARCHAR(100) NOT NULL,
    success BOOLEAN NOT NULL,
    ip_address VARCHAR(45),
    failure_reason VARCHAR(255),
    attempted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    device_detail_asking_id UUID,
    device_detail_confirmation_id UUID
);

-- usuario_password
CREATE TABLE usuario_password (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    senha_hash VARCHAR(128) NOT NULL,
    device_detail_id UUID,
    created_by UUID NOT NULL,
    is_one_time BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_endereco
CREATE TABLE usuario_endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    endereco_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_imagem
CREATE TABLE usuario_imagem (
    usuario_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT FALSE
);

-- =============================================================================
-- SOCIAL GRAPH (follow + block)
-- =============================================================================
-- usuario_follow is asymmetric: A follows B is a one-way edge.
-- A "friend" for visibility purposes is a MUTUAL follow (A follows B AND
-- B follows A). The "public" visibility level on plantas/plantios/colheitas
-- maps to "visible to friends".
--
-- usuario_block is asymmetric: blocker_id has chosen to block blocked_id,
-- meaning the blocked user cannot view the blocker's content. Blocks override
-- friendships and super_public — a blocked user sees nothing from the blocker.
-- =============================================================================

CREATE TABLE usuario_follow (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    follower_id UUID NOT NULL,
    followed_id UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (follower_id, followed_id),
    CHECK (follower_id <> followed_id)
);

COMMENT ON TABLE usuario_follow IS 'One-way follow relationships. Mutual = friendship for visibility purposes.';
COMMENT ON COLUMN usuario_follow.follower_id IS 'The user doing the following.';
COMMENT ON COLUMN usuario_follow.followed_id IS 'The user being followed.';

CREATE TABLE usuario_block (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    blocker_id UUID NOT NULL,
    blocked_id UUID NOT NULL,
    reason TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

COMMENT ON TABLE usuario_block IS 'User blocks. blocker_id has hidden their content from blocked_id.';
COMMENT ON COLUMN usuario_block.reason IS 'Optional free-text reason captured at block time (for the blockers own records).';

-- usuario_funcionalidade_acesso
CREATE TABLE usuario_funcionalidade_acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    funcionalidade_id UUID NOT NULL,
    acesso_id UUID NOT NULL,
    granted_by UUID NOT NULL,
    granted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);


-- =============================================================================
-- FOREIGN KEY CONSTRAINTS
-- =============================================================================

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_expert_verified_by
    FOREIGN KEY (expert_verified_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_is_vendedor
ADD CONSTRAINT fk_usuario_is_vendedor_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_is_vendedor
ADD CONSTRAINT fk_usuario_is_vendedor_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_commission
ADD CONSTRAINT fk_usuario_commission_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_commission
ADD CONSTRAINT fk_usuario_commission_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo
ADD CONSTRAINT fk_grupo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_commission
ADD CONSTRAINT fk_grupo_commission_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_commission
ADD CONSTRAINT fk_grupo_commission_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- grupo_bio (renamed from grupo_descricao). Append-only history; no soft-
-- delete columns, so only the grupo_id and created_by FKs.
ALTER TABLE grupo_bio
ADD CONSTRAINT fk_grupo_bio_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_bio
ADD CONSTRAINT fk_grupo_bio_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- usuario_bio
ALTER TABLE usuario_bio
ADD CONSTRAINT fk_usuario_bio_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_funcionalidade_id
    FOREIGN KEY (funcionalidade_id)
    REFERENCES funcionalidade(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_acesso_id
    FOREIGN KEY (acesso_id)
    REFERENCES acesso(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_granted_by
    FOREIGN KEY (granted_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_grupo_fornecedor_id
    FOREIGN KEY (grupo_fornecedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_usuario_fornecedor_id
    FOREIGN KEY (usuario_fornecedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_added_by
    FOREIGN KEY (added_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_added_by
    FOREIGN KEY (added_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE imagem
ADD CONSTRAINT fk_imagem_uploaded_by
    FOREIGN KEY (uploaded_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE endereco
ADD CONSTRAINT fk_endereco_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE propriedade_medicinal
ADD CONSTRAINT fk_propriedade_medicinal_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE propriedade_medicinal
ADD CONSTRAINT fk_propriedade_medicinal_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE propriedade_agroecologica
ADD CONSTRAINT fk_propriedade_agroecologica_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE propriedade_agroecologica
ADD CONSTRAINT fk_propriedade_agroecologica_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE especie
ADD CONSTRAINT fk_especie_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE especie
ADD CONSTRAINT fk_especie_unificada_para_id
    FOREIGN KEY (unificada_para_id)
    REFERENCES especie(id)
    ON DELETE SET NULL;

ALTER TABLE especie
ADD CONSTRAINT fk_especie_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE especie
ADD CONSTRAINT fk_especie_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE variedade
ADD CONSTRAINT fk_variedade_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_unificacao
ADD CONSTRAINT fk_especie_unificacao_duplicada_id
    FOREIGN KEY (especie_duplicada_id) REFERENCES especie(id) ON DELETE RESTRICT;
ALTER TABLE especie_unificacao
ADD CONSTRAINT fk_especie_unificacao_canonica_id
    FOREIGN KEY (especie_canonica_id) REFERENCES especie(id) ON DELETE RESTRICT;
ALTER TABLE especie_unificacao
ADD CONSTRAINT fk_especie_unificacao_unified_by
    FOREIGN KEY (unified_by) REFERENCES usuario(id) ON DELETE RESTRICT;
ALTER TABLE especie_unificacao
ADD CONSTRAINT fk_especie_unificacao_desfeita_por
    FOREIGN KEY (desfeita_por) REFERENCES usuario(id) ON DELETE SET NULL;

CREATE INDEX idx_especie_unificada_para_id ON especie(unificada_para_id) WHERE unificada_para_id IS NOT NULL;
CREATE INDEX idx_especie_unificacao_canonica ON especie_unificacao(especie_canonica_id);
CREATE INDEX idx_especie_unificacao_duplicada ON especie_unificacao(especie_duplicada_id);
CREATE INDEX idx_especie_unificacao_unified_at ON especie_unificacao(unified_at);

ALTER TABLE variedade
ADD CONSTRAINT fk_variedade_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE variedade
ADD CONSTRAINT fk_variedade_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE variedade
ADD CONSTRAINT fk_variedade_banned_by
    FOREIGN KEY (banned_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE especie_nome_popular
ADD CONSTRAINT fk_especie_nome_popular_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_nome_popular
ADD CONSTRAINT fk_especie_nome_popular_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_variedade_activity_log
ADD CONSTRAINT fk_especie_variedade_activity_log_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_variedade_activity_log
ADD CONSTRAINT fk_especie_variedade_activity_log_variedade_id
    FOREIGN KEY (variedade_id)
    REFERENCES variedade(id)
    ON DELETE SET NULL;

ALTER TABLE especie_variedade_activity_log
ADD CONSTRAINT fk_especie_variedade_activity_log_dado_botanico_id
    FOREIGN KEY (dado_botanico_id)
    REFERENCES dado_botanico(id)
    ON DELETE RESTRICT;

ALTER TABLE especie_variedade_activity_log
ADD CONSTRAINT fk_especie_variedade_activity_log_activity_by
    FOREIGN KEY (activity_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE parte_da_planta
ADD CONSTRAINT fk_parte_da_planta_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE parte_da_planta
ADD CONSTRAINT fk_parte_da_planta_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE especie_habitat_natural
ADD CONSTRAINT fk_especie_habitat_natural_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_habitat_natural
ADD CONSTRAINT fk_especie_habitat_natural_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_habitat_natural
ADD CONSTRAINT fk_especie_habitat_natural_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_polinizacao
ADD CONSTRAINT fk_especie_polinizacao_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_polinizacao
ADD CONSTRAINT fk_especie_polinizacao_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_polinizacao
ADD CONSTRAINT fk_especie_polinizacao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_preferencia_solo
ADD CONSTRAINT fk_especie_preferencia_solo_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_preferencia_solo
ADD CONSTRAINT fk_especie_preferencia_solo_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_preferencia_solo
ADD CONSTRAINT fk_especie_preferencia_solo_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_luz
ADD CONSTRAINT fk_especie_luz_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_luz
ADD CONSTRAINT fk_especie_luz_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_luz
ADD CONSTRAINT fk_especie_luz_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_necessidade_agua
ADD CONSTRAINT fk_especie_necessidade_agua_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_necessidade_agua
ADD CONSTRAINT fk_especie_necessidade_agua_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_necessidade_agua
ADD CONSTRAINT fk_especie_necessidade_agua_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_uso_economico
ADD CONSTRAINT fk_especie_uso_economico_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_uso_economico
ADD CONSTRAINT fk_especie_uso_economico_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_uso_economico
ADD CONSTRAINT fk_especie_uso_economico_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_propagacao
ADD CONSTRAINT fk_especie_propagacao_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_propagacao
ADD CONSTRAINT fk_especie_propagacao_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_propagacao
ADD CONSTRAINT fk_especie_propagacao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_propriedade_id
    FOREIGN KEY (propriedade_medicinal_id) REFERENCES propriedade_medicinal(id) ON DELETE CASCADE;
ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_propriedade_id
    FOREIGN KEY (propriedade_agroecologica_id) REFERENCES propriedade_agroecologica(id) ON DELETE CASCADE;
ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_mes_evento
ADD CONSTRAINT fk_especie_mes_evento_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_mes_evento
ADD CONSTRAINT fk_especie_mes_evento_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_mes_evento
ADD CONSTRAINT fk_especie_mes_evento_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_parte_da_planta_id
    FOREIGN KEY (parte_da_planta_id) REFERENCES parte_da_planta(id) ON DELETE SET NULL;
ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE especie_dicas_cultivo
ADD CONSTRAINT fk_especie_dicas_cultivo_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
ALTER TABLE especie_dicas_cultivo
ADD CONSTRAINT fk_especie_dicas_cultivo_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE especie_dicas_cultivo
ADD CONSTRAINT fk_especie_dicas_cultivo_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE usuario_badge
ADD CONSTRAINT fk_usuario_badge_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_badge
ADD CONSTRAINT fk_usuario_badge_badge_id
    FOREIGN KEY (badge_id)
    REFERENCES contributor_badge(id)
    ON DELETE CASCADE;

ALTER TABLE sessao_ip_log
ADD CONSTRAINT fk_sessao_ip_log_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE CASCADE;

ALTER TABLE termos_de_uso
ADD CONSTRAINT fk_termos_de_uso_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE termos_de_uso
ADD CONSTRAINT fk_termos_de_uso_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_termos_de_uso
ADD CONSTRAINT fk_usuario_termos_de_uso_termos_de_uso_id
    FOREIGN KEY (termos_de_uso_id)
    REFERENCES termos_de_uso(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_termos_de_uso
ADD CONSTRAINT fk_usuario_termos_de_uso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE politica_de_privacidade
ADD CONSTRAINT fk_politica_de_privacidade_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE politica_de_privacidade
ADD CONSTRAINT fk_politica_de_privacidade_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_politica_de_privacidade
ADD CONSTRAINT fk_usuario_politica_de_privacidade_politica_de_privacidade_id
    FOREIGN KEY (politica_de_privacidade_id)
    REFERENCES politica_de_privacidade(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_politica_de_privacidade
ADD CONSTRAINT fk_usuario_politica_de_privacidade_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_two_factor_attempt_id
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_login_attempt_id
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_suspicious_device_id
    FOREIGN KEY (suspicious_device_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_login_attempt_id
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_two_factor_attempt_id
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_password_reset_attempt_id
    FOREIGN KEY (password_reset_attempt_id)
    REFERENCES password_reset_attempt(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_forbidden_user_activity_log_id
    FOREIGN KEY (forbidden_user_activity_log_id)
    REFERENCES user_activity_log(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- auto_action_log foreign keys
ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_suspicious_activity
    FOREIGN KEY (suspicious_activity_log_id)
    REFERENCES suspicious_activity_log(id)
    ON DELETE CASCADE;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_device_detail
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_sessao
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_login_attempt
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_two_factor_attempt
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_password_reset_attempt
    FOREIGN KEY (password_reset_attempt_id)
    REFERENCES password_reset_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE tabela_modificada
ADD CONSTRAINT fk_tabela_modificada_tabela_id
    FOREIGN KEY (tabela_id)
    REFERENCES tabela(id)
    ON DELETE RESTRICT;

ALTER TABLE dado_botanico_voto
ADD CONSTRAINT fk_dado_botanico_voto_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE dado_botanico_voto
ADD CONSTRAINT fk_dado_botanico_voto_dado_botanico_id
    FOREIGN KEY (dado_botanico_id)
    REFERENCES dado_botanico(id)
    ON DELETE RESTRICT;

ALTER TABLE dado_botanico_referencia
ADD CONSTRAINT fk_dado_botanico_referencia_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE dado_botanico_referencia
ADD CONSTRAINT fk_dado_botanico_referencia_dado_botanico_id
    FOREIGN KEY (dado_botanico_id)
    REFERENCES dado_botanico(id)
    ON DELETE RESTRICT;

ALTER TABLE dado_botanico_referencia
ADD CONSTRAINT fk_dado_botanico_referencia_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE CASCADE;

-- Marketplace Foreign Keys
ALTER TABLE produto_titulo
ADD CONSTRAINT fk_produto_titulo_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_titulo
ADD CONSTRAINT fk_produto_titulo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_descricao
ADD CONSTRAINT fk_produto_descricao_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_descricao
ADD CONSTRAINT fk_produto_descricao_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_preco_unitario
ADD CONSTRAINT fk_produto_preco_unitario_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_preco_unitario
ADD CONSTRAINT fk_produto_preco_unitario_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- produto_unidade_tipo FKs (Phase A — multi-variant marketplace).
ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_unidade_id
    FOREIGN KEY (unidade_id)
    REFERENCES unidade(id)
    ON DELETE RESTRICT;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- produto_unidade FKs (the SKIP LOCKED inventory queue).
ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_reservado_por
    FOREIGN KEY (reservado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE SET NULL;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_grupo_origem_id
    FOREIGN KEY (grupo_origem_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_usuario_origem_id
    FOREIGN KEY (usuario_origem_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;

-- Provenance links — deleting the plantio/colheita unlinks the listing.
ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_plantio_id
    FOREIGN KEY (plantio_id) REFERENCES plantio(id) ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_colheita_id
    FOREIGN KEY (colheita_id) REFERENCES colheita(id) ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_processamento_id
    FOREIGN KEY (processamento_id) REFERENCES processamento(id) ON DELETE SET NULL;

-- unidade_id moved to produto_unidade_tipo — no FK on produto_venda for it.

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- usuario_sementes_autorizacao FKs
ALTER TABLE usuario_sementes_autorizacao
ADD CONSTRAINT fk_usuario_sementes_autorizacao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_sementes_autorizacao
ADD CONSTRAINT fk_usuario_sementes_autorizacao_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- documento_imagem FKs
ALTER TABLE documento_imagem
ADD CONSTRAINT fk_documento_imagem_autorizacao_id
    FOREIGN KEY (autorizacao_id)
    REFERENCES usuario_sementes_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE documento_imagem
ADD CONSTRAINT fk_documento_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

-- denuncia FKs — one per possible target, all ON DELETE CASCADE so a denúncia
-- disappears with its target. Plus denunciante/reviewer (usuario) and the
-- optional cited message/conversa.
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_produto_id
    FOREIGN KEY (produto_id) REFERENCES produto_venda(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_plantio_id
    FOREIGN KEY (plantio_id) REFERENCES plantio(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_colheita_id
    FOREIGN KEY (colheita_id) REFERENCES colheita(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_processamento_id
    FOREIGN KEY (processamento_id) REFERENCES processamento(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id) REFERENCES planta_ou_semente(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_denunciante_id
    FOREIGN KEY (denunciante_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_mensagem_id
    FOREIGN KEY (mensagem_id) REFERENCES mensagem(id) ON DELETE SET NULL;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_conversa_id
    FOREIGN KEY (conversa_id) REFERENCES conversa(id) ON DELETE SET NULL;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_reviewed_by
    FOREIGN KEY (reviewed_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- plantio_imagem FKs
ALTER TABLE plantio_imagem
ADD CONSTRAINT fk_plantio_imagem_plantio_id
    FOREIGN KEY (plantio_id)
    REFERENCES plantio(id)
    ON DELETE CASCADE;

ALTER TABLE plantio_imagem
ADD CONSTRAINT fk_plantio_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE plantio_imagem
ADD CONSTRAINT fk_plantio_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE plantio_imagem
ADD CONSTRAINT fk_plantio_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- colheita_imagem FKs
ALTER TABLE colheita_imagem
ADD CONSTRAINT fk_colheita_imagem_colheita_id
    FOREIGN KEY (colheita_id)
    REFERENCES colheita(id)
    ON DELETE CASCADE;

ALTER TABLE colheita_imagem
ADD CONSTRAINT fk_colheita_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE colheita_imagem
ADD CONSTRAINT fk_colheita_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE colheita_imagem
ADD CONSTRAINT fk_colheita_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- plantio_comentario FKs
ALTER TABLE plantio_comentario
ADD CONSTRAINT fk_plantio_comentario_plantio_id
    FOREIGN KEY (plantio_id) REFERENCES plantio(id) ON DELETE CASCADE;
ALTER TABLE plantio_comentario
ADD CONSTRAINT fk_plantio_comentario_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE plantio_comentario
ADD CONSTRAINT fk_plantio_comentario_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- colheita_comentario FKs
ALTER TABLE colheita_comentario
ADD CONSTRAINT fk_colheita_comentario_colheita_id
    FOREIGN KEY (colheita_id) REFERENCES colheita(id) ON DELETE CASCADE;
ALTER TABLE colheita_comentario
ADD CONSTRAINT fk_colheita_comentario_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE colheita_comentario
ADD CONSTRAINT fk_colheita_comentario_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_plantio_planta_ou_semente_id ON plantio(planta_ou_semente_id);

ALTER TABLE plantio
ADD CONSTRAINT fk_plantio_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- plantio_public: visibility-history FKs
ALTER TABLE plantio_public
ADD CONSTRAINT fk_plantio_public_plantio_id
    FOREIGN KEY (plantio_id)
    REFERENCES plantio(id)
    ON DELETE CASCADE;

ALTER TABLE plantio_public
ADD CONSTRAINT fk_plantio_public_public_by
    FOREIGN KEY (public_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_ou_semente
ADD CONSTRAINT fk_planta_ou_semente_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE planta_ou_semente
ADD CONSTRAINT fk_planta_ou_semente_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;

ALTER TABLE planta_ou_semente
ADD CONSTRAINT fk_planta_ou_semente_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE planta_ou_semente
ADD CONSTRAINT fk_planta_ou_semente_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_ou_semente
ADD CONSTRAINT fk_planta_ou_semente_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE planta_ou_semente_public
ADD CONSTRAINT fk_planta_ou_semente_public_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE planta_ou_semente_public
ADD CONSTRAINT fk_planta_ou_semente_public_public_by
    FOREIGN KEY (public_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- planta_visibility_proposal / planta_visibility_vote: LGPD-consent voting FKs
ALTER TABLE planta_visibility_proposal
ADD CONSTRAINT fk_planta_visibility_proposal_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE planta_visibility_proposal
ADD CONSTRAINT fk_planta_visibility_proposal_proposed_by
    FOREIGN KEY (proposed_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_visibility_proposal
ADD CONSTRAINT fk_planta_visibility_proposal_resolved_by
    FOREIGN KEY (resolved_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE planta_visibility_vote
ADD CONSTRAINT fk_planta_visibility_vote_proposal_id
    FOREIGN KEY (proposal_id)
    REFERENCES planta_visibility_proposal(id)
    ON DELETE CASCADE;

ALTER TABLE planta_visibility_vote
ADD CONSTRAINT fk_planta_visibility_vote_voter_id
    FOREIGN KEY (voter_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id)
    REFERENCES produto_artesanal(id)
    ON DELETE SET NULL;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_plantio_id
    FOREIGN KEY (plantio_id)
    REFERENCES plantio(id)
    ON DELETE CASCADE;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_colheita_id
    FOREIGN KEY (colheita_id)
    REFERENCES colheita(id)
    ON DELETE CASCADE;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_processamento_id
    FOREIGN KEY (processamento_id)
    REFERENCES processamento(id)
    ON DELETE CASCADE;

ALTER TABLE gasto
ADD CONSTRAINT fk_gasto_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_plantio_id
    FOREIGN KEY (plantio_id)
    REFERENCES plantio(id)
    ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_unidade_id
    FOREIGN KEY (unidade_id)
    REFERENCES unidade(id)
    ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_colhido_por
    FOREIGN KEY (colhido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE colheita
ADD CONSTRAINT fk_colheita_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- colheita_public: visibility-history FKs
ALTER TABLE colheita_public
ADD CONSTRAINT fk_colheita_public_colheita_id
    FOREIGN KEY (colheita_id)
    REFERENCES colheita(id)
    ON DELETE CASCADE;

ALTER TABLE colheita_public
ADD CONSTRAINT fk_colheita_public_public_by
    FOREIGN KEY (public_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- processamento FKs
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_colheita_id
    FOREIGN KEY (colheita_id) REFERENCES colheita(id) ON DELETE SET NULL;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE SET NULL;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_especie_id
    FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE SET NULL;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_variedade_id
    FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE SET NULL;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE processamento
ADD CONSTRAINT fk_processamento_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- processamento_imagem FKs
ALTER TABLE processamento_imagem
ADD CONSTRAINT fk_processamento_imagem_processamento_id
    FOREIGN KEY (processamento_id) REFERENCES processamento(id) ON DELETE CASCADE;
ALTER TABLE processamento_imagem
ADD CONSTRAINT fk_processamento_imagem_imagem_id
    FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE CASCADE;
ALTER TABLE processamento_imagem
ADD CONSTRAINT fk_processamento_imagem_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE processamento_imagem
ADD CONSTRAINT fk_processamento_imagem_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- processamento_comentario FKs
ALTER TABLE processamento_comentario
ADD CONSTRAINT fk_processamento_comentario_processamento_id
    FOREIGN KEY (processamento_id) REFERENCES processamento(id) ON DELETE CASCADE;
ALTER TABLE processamento_comentario
ADD CONSTRAINT fk_processamento_comentario_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE processamento_comentario
ADD CONSTRAINT fk_processamento_comentario_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- processamento_public FKs
ALTER TABLE processamento_public
ADD CONSTRAINT fk_processamento_public_processamento_id
    FOREIGN KEY (processamento_id) REFERENCES processamento(id) ON DELETE CASCADE;
ALTER TABLE processamento_public
ADD CONSTRAINT fk_processamento_public_public_by
    FOREIGN KEY (public_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE planta_nome
ADD CONSTRAINT fk_planta_nome_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE planta_nome
ADD CONSTRAINT fk_planta_nome_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_descricao
ADD CONSTRAINT fk_planta_descricao_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE planta_descricao
ADD CONSTRAINT fk_planta_descricao_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_imagem
ADD CONSTRAINT fk_planta_imagem_planta_ou_semente_id
    FOREIGN KEY (planta_ou_semente_id)
    REFERENCES planta_ou_semente(id)
    ON DELETE CASCADE;

ALTER TABLE planta_imagem
ADD CONSTRAINT fk_planta_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE planta_imagem
ADD CONSTRAINT fk_planta_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE planta_imagem
ADD CONSTRAINT fk_planta_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- produto_artesanal FKs
ALTER TABLE produto_artesanal
ADD CONSTRAINT fk_produto_artesanal_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal
ADD CONSTRAINT fk_produto_artesanal_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- produto_artesanal_public FKs
ALTER TABLE produto_artesanal_public
ADD CONSTRAINT fk_produto_artesanal_public_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_public
ADD CONSTRAINT fk_produto_artesanal_public_public_by
    FOREIGN KEY (public_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_nome FKs
ALTER TABLE produto_artesanal_nome
ADD CONSTRAINT fk_produto_artesanal_nome_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_nome
ADD CONSTRAINT fk_produto_artesanal_nome_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_descricao FKs
ALTER TABLE produto_artesanal_descricao
ADD CONSTRAINT fk_produto_artesanal_descricao_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_descricao
ADD CONSTRAINT fk_produto_artesanal_descricao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_imagem FKs
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_imagem_id
    FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_usuario_comprador_id
    FOREIGN KEY (usuario_comprador_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_grupo_comprador_id
    FOREIGN KEY (grupo_comprador_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_ator_id
    FOREIGN KEY (ator_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_post_id
    FOREIGN KEY (post_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE RESTRICT;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_nao_entregue_informado_por
    FOREIGN KEY (nao_entregue_informado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra_produto_imagem_snapshot
ADD CONSTRAINT fk_compra_produto_imagem_snapshot_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto_imagem_snapshot
ADD CONSTRAINT fk_compra_produto_imagem_snapshot_produto_imagem_id
    FOREIGN KEY (produto_imagem_id)
    REFERENCES produto_imagem(id)
    ON DELETE CASCADE;

ALTER TABLE pagamento_pix
ADD CONSTRAINT fk_pagamento_pix_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto_comentario
ADD CONSTRAINT fk_avaliacao_produto_comentario_avaliacao_produto_id
    FOREIGN KEY (avaliacao_produto_id)
    REFERENCES avaliacao_produto(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto_comentario
ADD CONSTRAINT fk_avaliacao_produto_comentario_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_comprador_id
    FOREIGN KEY (comprador_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor_comentario
ADD CONSTRAINT fk_avaliacao_vendedor_comentario_avaliacao_vendedor_id
    FOREIGN KEY (avaliacao_vendedor_id)
    REFERENCES avaliacao_vendedor(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor_comentario
ADD CONSTRAINT fk_avaliacao_vendedor_comentario_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- notificacao FKs (Phase 11a)
ALTER TABLE notificacao
ADD CONSTRAINT fk_notificacao_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE notificacao
ADD CONSTRAINT fk_notificacao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- conversa / mensagem FKs (Phase 11b)
ALTER TABLE conversa
ADD CONSTRAINT fk_conversa_compra_id
    FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;

ALTER TABLE conversa
ADD CONSTRAINT fk_conversa_usuario_comprador_id
    FOREIGN KEY (usuario_comprador_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE conversa
ADD CONSTRAINT fk_conversa_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE mensagem
ADD CONSTRAINT fk_mensagem_conversa_id
    FOREIGN KEY (conversa_id) REFERENCES conversa(id) ON DELETE CASCADE;

ALTER TABLE mensagem
ADD CONSTRAINT fk_mensagem_remetente_id
    FOREIGN KEY (remetente_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE mensagem
ADD CONSTRAINT fk_mensagem_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_sessao_detail_id
    FOREIGN KEY (sessao_detail_id)
    REFERENCES sessao_detail(id)
    ON DELETE CASCADE;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_tabela_modificada_id
    FOREIGN KEY (tabela_modificada_id)
    REFERENCES tabela_modificada(id)
    ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_termos_de_uso_id
    FOREIGN KEY (usuario_termos_de_uso_id)
    REFERENCES usuario_termos_de_uso(id)
    ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_politica_de_privacidade_id
    FOREIGN KEY (usuario_politica_de_privacidade_id)
    REFERENCES usuario_politica_de_privacidade(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_nome
ADD CONSTRAINT fk_usuario_nome_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_added_by
    FOREIGN KEY (added_by) REFERENCES usuario(id) ON DELETE RESTRICT;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_added_by
    FOREIGN KEY (added_by) REFERENCES usuario(id) ON DELETE RESTRICT;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;


ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_locked_by
    FOREIGN KEY (locked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_unlocked_by
    FOREIGN KEY (unlocked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_forbidden_by
    FOREIGN KEY (forbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_unforbidden_by
    FOREIGN KEY (unforbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_trusted_by
    FOREIGN KEY (trusted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_untrusted_by
    FOREIGN KEY (untrusted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_forbidden_by
    FOREIGN KEY (forbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_unforbidden_by
    FOREIGN KEY (unforbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE two_factor_attempt
ADD CONSTRAINT fk_two_factor_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE two_factor_attempt
ADD CONSTRAINT fk_two_factor_attempt_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE two_factor_email_otp
ADD CONSTRAINT fk_two_factor_email_otp_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE two_factor_recovery
ADD CONSTRAINT fk_two_factor_recovery_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

CREATE INDEX idx_two_factor_recovery_usuario_status ON two_factor_recovery(usuario_id, status);

-- usuario_two_factor_mobile_enabled FKs
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfme_usuario_id ON usuario_two_factor_mobile_enabled(usuario_id, activated_at DESC);

-- usuario_two_factor_mobile_required FKs
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfmr_usuario_id ON usuario_two_factor_mobile_required(usuario_id, activated_at DESC);

-- usuario_two_factor_email_enabled FKs
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfee_usuario_id ON usuario_two_factor_email_enabled(usuario_id, activated_at DESC);

ALTER TABLE password_reset_token
ADD CONSTRAINT fk_password_reset_token_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE password_reset_token
ADD CONSTRAINT fk_password_reset_token_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_device_detail_asking_id
    FOREIGN KEY (device_detail_asking_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_device_detail_confirmation_id
    FOREIGN KEY (device_detail_confirmation_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- usuario_follow FKs
ALTER TABLE usuario_follow
ADD CONSTRAINT fk_usuario_follow_follower_id
    FOREIGN KEY (follower_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_follow
ADD CONSTRAINT fk_usuario_follow_followed_id
    FOREIGN KEY (followed_id) REFERENCES usuario(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_usuario_follow_follower ON usuario_follow(follower_id);
CREATE INDEX IF NOT EXISTS idx_usuario_follow_followed ON usuario_follow(followed_id);

-- usuario_block FKs
ALTER TABLE usuario_block
ADD CONSTRAINT fk_usuario_block_blocker_id
    FOREIGN KEY (blocker_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_block
ADD CONSTRAINT fk_usuario_block_blocked_id
    FOREIGN KEY (blocked_id) REFERENCES usuario(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_usuario_block_blocker ON usuario_block(blocker_id);
CREATE INDEX IF NOT EXISTS idx_usuario_block_blocked ON usuario_block(blocked_id);

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_funcionalidade_id
    FOREIGN KEY (funcionalidade_id)
    REFERENCES funcionalidade(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_acesso_id
    FOREIGN KEY (acesso_id)
    REFERENCES acesso(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_granted_by
    FOREIGN KEY (granted_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;


-- Run this with: psql $DATABASE_URL -f prisma/migrations/add_performance_indexes.sql

-- UserActivityLog indexes (heavily queried)
CREATE INDEX IF NOT EXISTS idx_user_activity_log_timestamp ON user_activity_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_usuario_timestamp ON user_activity_log(usuario_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_device_timestamp ON user_activity_log(device_detail_id, timestamp DESC) WHERE device_detail_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_activity_log_tabela_modificada ON user_activity_log(tabela_modificada_id) WHERE tabela_modificada_id IS NOT NULL;

-- LoginAttempt indexes
CREATE INDEX IF NOT EXISTS idx_login_attempt_time ON login_attempt(attempt_time DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempt_usuario_time ON login_attempt(usuario_id, attempt_time DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_login_attempt_success_time ON login_attempt(success, attempt_time DESC);

-- TwoFactorAttempt indexes
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_created ON two_factor_attempt(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_usuario_created ON two_factor_attempt(usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_method_created ON two_factor_attempt(method, created_at DESC) WHERE method IS NOT NULL;

-- SuspiciousActivityLog indexes
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_created ON suspicious_activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_device_created ON suspicious_activity_log(device_detail_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_risk_score ON suspicious_activity_log(risk_score DESC) WHERE risk_score IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_reason ON suspicious_activity_log(reason) WHERE reason IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_reviewed ON suspicious_activity_log(reviewed_by, reviewed_at DESC) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_unreviewed ON suspicious_activity_log(created_at DESC) WHERE reviewed_by IS NULL;

-- AutoActionLog indexes
CREATE INDEX IF NOT EXISTS idx_auto_action_log_suspicious_activity ON auto_action_log(suspicious_activity_log_id);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_action_type ON auto_action_log(action_type);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_device ON auto_action_log(device_detail_id);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_usuario ON auto_action_log(usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auto_action_log_action_status ON auto_action_log(action_status);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_executed_at ON auto_action_log(executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_risk_score ON auto_action_log(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_stats ON auto_action_log(action_type, action_status, executed_at);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_reviewed ON auto_action_log(reviewed_by, reviewed_at DESC) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auto_action_log_unreviewed ON auto_action_log(executed_at DESC) WHERE reviewed_by IS NULL;

-- UsuarioLockout indexes
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_usuario_locked_until ON usuario_lockout(usuario_id, locked_until DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_locked_until ON usuario_lockout(locked_until DESC);

-- Sessao indexes for active session queries
CREATE INDEX IF NOT EXISTS idx_sessao_usuario_revoked ON sessao(usuario_id, revoked);
CREATE INDEX IF NOT EXISTS idx_sessao_expires ON sessao(expires_at DESC);

-- ForbiddenDevice indexes
CREATE INDEX IF NOT EXISTS idx_forbidden_device_unforbidden ON forbidden_device(unforbidden);
CREATE INDEX IF NOT EXISTS idx_usuario_forbidden_device_usuario_unforbidden ON usuario_forbidden_device(usuario_id, unforbidden);

CREATE INDEX IF NOT EXISTS idx_usuario_badge_usuario ON usuario_badge(usuario_id);

-- especie_mes_evento indexes
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_especie_id ON especie_mes_evento(especie_id);
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_tipo ON especie_mes_evento(tipo_evento);
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_especie_tipo ON especie_mes_evento(especie_id, tipo_evento);

-- especie_habitat_natural indexes
CREATE INDEX IF NOT EXISTS idx_especie_habitat_natural_especie_id ON especie_habitat_natural(especie_id);

-- especie_polinizacao indexes
CREATE INDEX IF NOT EXISTS idx_especie_polinizacao_especie_id ON especie_polinizacao(especie_id);

-- especie_preferencia_solo indexes
CREATE INDEX IF NOT EXISTS idx_especie_preferencia_solo_especie_id ON especie_preferencia_solo(especie_id);

-- especie_luz indexes
CREATE INDEX IF NOT EXISTS idx_especie_luz_especie_id ON especie_luz(especie_id);

-- especie_necessidade_agua indexes
CREATE INDEX IF NOT EXISTS idx_especie_necessidade_agua_especie_id ON especie_necessidade_agua(especie_id);

-- especie_uso_economico indexes
CREATE INDEX IF NOT EXISTS idx_especie_uso_economico_especie_id ON especie_uso_economico(especie_id);

-- especie_propagacao indexes
CREATE INDEX IF NOT EXISTS idx_especie_propagacao_especie_id ON especie_propagacao(especie_id);

-- especie_dicas_cultivo indexes
CREATE INDEX IF NOT EXISTS idx_especie_dicas_cultivo_especie_id ON especie_dicas_cultivo(especie_id);

-- variedade indexes
CREATE INDEX IF NOT EXISTS idx_variedade_especie_id ON variedade(especie_id);

-- especie_*_variedade_id indexes (partial — most rows will be species-level)
CREATE INDEX IF NOT EXISTS idx_especie_habitat_natural_variedade_id          ON especie_habitat_natural(variedade_id)          WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_polinizacao_variedade_id              ON especie_polinizacao(variedade_id)              WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_preferencia_solo_variedade_id         ON especie_preferencia_solo(variedade_id)         WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_luz_variedade_id                      ON especie_luz(variedade_id)                      WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_necessidade_agua_variedade_id         ON especie_necessidade_agua(variedade_id)         WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_uso_economico_variedade_id            ON especie_uso_economico(variedade_id)            WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_propagacao_variedade_id               ON especie_propagacao(variedade_id)               WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_propriedade_medicinal_variedade_id    ON especie_propriedade_medicinal(variedade_id)    WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_propriedade_agroecologica_variedade_id ON especie_propriedade_agroecologica(variedade_id) WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_variedade_id               ON especie_mes_evento(variedade_id)               WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_dias_plantio_colheita_variedade_id    ON especie_dias_plantio_colheita(variedade_id)    WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_dicas_cultivo_variedade_id            ON especie_dicas_cultivo(variedade_id)            WHERE variedade_id IS NOT NULL;

-- produto_artesanal indexes
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_created_by ON produto_artesanal(created_by);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_nome_pid ON produto_artesanal_nome(produto_artesanal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_descricao_pid ON produto_artesanal_descricao(produto_artesanal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_imagem_pid ON produto_artesanal_imagem(produto_artesanal_id);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_public_pid ON produto_artesanal_public(produto_artesanal_id, public_at);
CREATE INDEX IF NOT EXISTS idx_processamento_produto_artesanal_id ON processamento(produto_artesanal_id) WHERE produto_artesanal_id IS NOT NULL;

-- entity variedade_id indexes (partial — most rows identify only species)
CREATE INDEX IF NOT EXISTS idx_planta_ou_semente_variedade_id ON planta_ou_semente(variedade_id) WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_plantio_variedade_id           ON plantio(variedade_id)           WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_colheita_variedade_id          ON colheita(variedade_id)          WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_variedade_id           ON produto_venda(variedade_id)           WHERE variedade_id IS NOT NULL;

-- especie_variedade_activity_log indexes
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_especie_id ON especie_variedade_activity_log(especie_id);
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_variedade_id ON especie_variedade_activity_log(variedade_id) WHERE variedade_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_tabela_item ON especie_variedade_activity_log(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_activity_by ON especie_variedade_activity_log(activity_by);
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_activity_at ON especie_variedade_activity_log(activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_especie_variedade_activity_log_activity_type ON especie_variedade_activity_log(activity_type);

-- dado_botanico_voto indexes
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_usuario_id ON dado_botanico_voto(usuario_id);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_tabela_item ON dado_botanico_voto(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_voted_at ON dado_botanico_voto(voted_at DESC);

-- dado_botanico_referencia indexes
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_usuario_id ON dado_botanico_referencia(usuario_id);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_tabela_item ON dado_botanico_referencia(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_referencia_id ON dado_botanico_referencia(referencia_id);

-- Marketplace indexes
CREATE INDEX IF NOT EXISTS idx_produto_grupo_vendedor_id ON produto_venda(grupo_vendedor_id) WHERE grupo_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_usuario_vendedor_id ON produto_venda(usuario_vendedor_id) WHERE usuario_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_especie_id ON produto_venda(especie_id) WHERE especie_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_ativo ON produto_venda(ativo) WHERE ativo = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_destaque ON produto_venda(destaque, created_at DESC) WHERE destaque = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_created_at ON produto_venda(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_produto_imagem_produto_id ON produto_imagem(produto_id);
CREATE INDEX IF NOT EXISTS idx_produto_imagem_ordem ON produto_imagem(produto_id, ordem);
CREATE INDEX IF NOT EXISTS idx_plantio_imagem_plantio_id ON plantio_imagem(plantio_id);
CREATE INDEX IF NOT EXISTS idx_plantio_imagem_ordem ON plantio_imagem(plantio_id, ordem);
CREATE INDEX IF NOT EXISTS idx_colheita_imagem_colheita_id ON colheita_imagem(colheita_id);
CREATE INDEX IF NOT EXISTS idx_colheita_imagem_ordem ON colheita_imagem(colheita_id, ordem);

-- Comment indexes: list by plantio/colheita ordered by data, fall back to created_at
CREATE INDEX IF NOT EXISTS idx_plantio_comentario_plantio_id   ON plantio_comentario(plantio_id, data_do_comentario DESC NULLS LAST, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_colheita_comentario_colheita_id ON colheita_comentario(colheita_id, data_do_comentario DESC NULLS LAST, created_at DESC);

-- Public-feed indexes: support "show me super-public plantings/harvests, newest first"
-- queries. Partial indexes keep them small. The "not denounced" condition is no
-- longer a column (moderation state derives from the `denuncia` table), so it's
-- applied in the query, not the index predicate.
-- Note: 'public' (friends-only) content does NOT live in these indexes — that
-- query path is per-friend and goes through the application's friend lookup.
CREATE INDEX IF NOT EXISTS idx_plantio_public_feed
    ON plantio(created_at DESC)
    WHERE visibility = 'super_public' AND deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_colheita_public_feed
    ON colheita(created_at DESC)
    WHERE visibility = 'super_public' AND deleted = FALSE;

-- Soft-delete filter indexes: fast "active plantios for this plant".
CREATE INDEX IF NOT EXISTS idx_plantio_planta_active
    ON plantio(planta_ou_semente_id, created_at DESC)
    WHERE deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_plantio_planta_deleted
    ON plantio(planta_ou_semente_id, deleted_at DESC)
    WHERE deleted = TRUE;

-- Visibility-history lookups (e.g., "show me when a planting was made public").
CREATE INDEX IF NOT EXISTS idx_plantio_public_plantio_id  ON plantio_public(plantio_id, public_at DESC);
CREATE INDEX IF NOT EXISTS idx_colheita_public_colheita_id ON colheita_public(colheita_id, public_at DESC);

CREATE INDEX IF NOT EXISTS idx_compra_usuario_comprador_id ON compra(usuario_comprador_id);
CREATE INDEX IF NOT EXISTS idx_compra_status ON compra(status);
CREATE INDEX IF NOT EXISTS idx_compra_timestamp ON compra(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_compra_paid_at ON compra(paid_at DESC) WHERE paid_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_compra_produto_compra_id ON compra_produto(compra_id);
CREATE INDEX IF NOT EXISTS idx_compra_produto_post_id ON compra_produto(post_id);

CREATE INDEX IF NOT EXISTS idx_pagamento_pix_compra_id ON pagamento_pix(compra_id);
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_status ON pagamento_pix(pix_status);
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_txid ON pagamento_pix(txid) WHERE txid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_end_to_end_id ON pagamento_pix(end_to_end_id) WHERE end_to_end_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_produto_id ON avaliacao_produto(produto_id);
CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_usuario_id ON avaliacao_produto(usuario_id);

CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_usuario_vendedor_id ON avaliacao_vendedor(usuario_vendedor_id) WHERE usuario_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_grupo_vendedor_id ON avaliacao_vendedor(grupo_vendedor_id) WHERE grupo_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_comprador_id ON avaliacao_vendedor(comprador_id);

-- TabelaModificada index for activity log joins
CREATE INDEX IF NOT EXISTS idx_tabela_modificada_tabela_id ON tabela_modificada(tabela_id);

ANALYZE user_activity_log;
ANALYZE login_attempt;
ANALYZE two_factor_attempt;
ANALYZE suspicious_activity_log;
ANALYZE auto_action_log;
ANALYZE usuario_lockout;
ANALYZE sessao;
ANALYZE forbidden_device;
ANALYZE tabela_modificada;


-- =============================================================================
-- SEED: funcionalidade & acesso
-- =============================================================================
-- These rows must exist before any grant can be issued.
-- INSERT ... ON CONFLICT DO NOTHING makes this script safe to re-run.

INSERT INTO acesso (acesso) VALUES
    ('gerenciar'),
    ('visualizar')
ON CONFLICT (acesso) DO NOTHING;

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('plantas'),
    ('seguranca'),
    ('compliance'),
    ('produtos'),
    ('financeiro'),
    ('pessoas'),
    ('perfil')
ON CONFLICT (funcionalidade) DO NOTHING;

-- =============================================================================
-- SEED: tabela (metadata for all tables in the database)
-- =============================================================================
-- This table is used for activity logging and table references.
-- It lists all tables that should be tracked in the user_activity_log system.

INSERT INTO tabela (nome) VALUES
    ('usuario'),
    ('usuario_social_profile'),
    ('usuario_whatsapp'),
    ('usuario_bio'),
    ('usuario_is_vendedor'),
    ('usuario_nome'),
    ('usuario_password'),
    ('usuario_commission'),
    ('usuario_endereco'),
    ('usuario_imagem'),
    ('usuario_funcionalidade_acesso'),
    ('usuario_lockout'),
    ('usuario_trusted_device'),
    ('usuario_forbidden_device'),
    ('usuario_two_factor_mobile_enabled'),
    ('usuario_two_factor_mobile_required'),
    ('usuario_two_factor_email_enabled'),
    ('sessao'),
    ('sessao_detail'),
    ('sessao_ip_log'),
    ('device_detail'),
    ('forbidden_device'),
    ('suspicious_activity_log'),
    ('auto_action_log'),
    ('login_attempt'),
    ('two_factor_attempt'),
    ('two_factor_email_otp'),
    ('two_factor_recovery'),
    ('password_reset_token'),
    ('password_reset_attempt'),
    ('termos_de_uso'),
    ('politica_de_privacidade'),
    ('grupo'),
    ('grupo_nome'),
    ('grupo_bio'),
    ('grupo_commission'),
    ('grupo_endereco'),
    ('grupo_imagem'),
    ('grupo_usuario_funcionalidade_acesso'),
    ('grupo_ou_usuario_fornece'),
    ('grupo_whatsapp'),
    ('grupo_social_profile'),
    ('imagem'),
    ('endereco'),
    ('especie'),
    ('variedade'),
    ('parte_da_planta'),
    ('especie_habitat_natural'),
    ('especie_polinizacao'),
    ('especie_preferencia_solo'),
    ('especie_luz'),
    ('especie_necessidade_agua'),
    ('especie_uso_economico'),
    ('especie_propagacao'),
    ('referencia'),
    ('propriedade_medicinal'),
    ('especie_propriedade_medicinal'),
    ('propriedade_agroecologica'),
    ('especie_propriedade_agroecologica'),
    ('especie_mes_evento'),
    ('especie_dias_plantio_colheita'),
    ('especie_dicas_cultivo'),
    ('botanical_discussao'),
    ('contributor_badge'),
    ('usuario_badge'),
    ('funcionalidade'),
    ('acesso'),
    ('tabela'),
    ('tabela_modificada'),
    ('dado_botanico'),
    ('dado_botanico_voto'),
    ('dado_botanico_referencia'),
    ('especie_variedade_activity_log'),
    ('user_activity_log'),
    ('unidade'),
    ('produto_venda'),
    ('produto_unidade_tipo'),
    ('produto_unidade'),
    ('produto_titulo'),
    ('produto_descricao'),
    ('produto_preco_unitario'),
    ('produto_imagem'),
    ('usuario_sementes_autorizacao'),
    ('documento_imagem'),
    ('denuncia'),
    ('compra'),
    ('compra_produto'),
    ('compra_produto_imagem_snapshot'),
    ('pagamento_pix'),
    ('avaliacao_produto'),
    ('avaliacao_produto_comentario'),
    ('avaliacao_vendedor'),
    ('avaliacao_vendedor_comentario')
ON CONFLICT (nome) DO NOTHING;

-- =============================================================================
-- SEED: dado_botanico (metadata for all botanical data tables)
-- =============================================================================
-- This table lists all tables that contain botanical data that can receive votes and references.

-- All especie_* observation tables register here so their rows can receive
-- votes via dado_botanico_voto and citations via dado_botanico_referencia.
INSERT INTO dado_botanico (nome) VALUES
    ('especie_habitat_natural'),
    ('especie_polinizacao'),
    ('especie_preferencia_solo'),
    ('especie_luz'),
    ('especie_necessidade_agua'),
    ('especie_uso_economico'),
    ('especie_propagacao'),
    ('especie_propriedade_medicinal'),
    ('especie_propriedade_agroecologica'),
    ('especie_mes_evento'),
    ('especie_dias_plantio_colheita'),
    ('especie_dicas_cultivo')
ON CONFLICT (nome) DO NOTHING;

-- =============================================================================
-- FOREIGN KEYS & INDEXES: geographic context normalization
-- =============================================================================
-- The per-observation 8-column geographic block was extracted into
-- `observacao_localizacao`. clima_id / solo_id FKs now live there; each
-- especie_* observation references a location via localizacao_id.
-- =============================================================================

-- solo: moderation FKs
ALTER TABLE solo
ADD CONSTRAINT fk_solo_banned_by
    FOREIGN KEY (banned_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE solo
ADD CONSTRAINT fk_solo_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- Lookup-cache FKs (reference-table integrity)
ALTER TABLE clima_lookup_cache
ADD CONSTRAINT fk_clima_lookup_cache_clima_id
    FOREIGN KEY (clima_id) REFERENCES clima(id) ON DELETE CASCADE;
ALTER TABLE solo_lookup_cache
ADD CONSTRAINT fk_solo_lookup_cache_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE CASCADE;

-- observacao_localizacao: clima/solo FKs (one row per observation)
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_clima_id
    FOREIGN KEY (clima_id) REFERENCES clima(id) ON DELETE SET NULL;
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE SET NULL;
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_solo_deteccao_id
    FOREIGN KEY (solo_deteccao_id) REFERENCES solo_deteccao(id) ON DELETE SET NULL;

-- solo_deteccao: resolved-classification FK (PronaSolos detection log)
ALTER TABLE solo_deteccao
ADD CONSTRAINT fk_solo_deteccao_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE SET NULL;

-- localizacao_id FKs on every especie_* observation table
ALTER TABLE especie_habitat_natural
ADD CONSTRAINT fk_especie_habitat_natural_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_polinizacao
ADD CONSTRAINT fk_especie_polinizacao_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_preferencia_solo
ADD CONSTRAINT fk_especie_preferencia_solo_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_luz
ADD CONSTRAINT fk_especie_luz_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_necessidade_agua
ADD CONSTRAINT fk_especie_necessidade_agua_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_uso_economico
ADD CONSTRAINT fk_especie_uso_economico_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_propagacao
ADD CONSTRAINT fk_especie_propagacao_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_mes_evento
ADD CONSTRAINT fk_especie_mes_evento_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;

-- Indexes
CREATE INDEX idx_observacao_localizacao_clima_id ON observacao_localizacao(clima_id);
CREATE INDEX idx_observacao_localizacao_solo_id  ON observacao_localizacao(solo_id);
CREATE INDEX idx_observacao_localizacao_lat_lon  ON observacao_localizacao(latitude, longitude);

-- clima_previsao_cache: index on expires_at for stale-row eviction sweeps
CREATE INDEX idx_clima_previsao_cache_expires_at ON clima_previsao_cache(expires_at);

-- solo_deteccao: cell lookups, recency sweeps and classification rollups
CREATE INDEX idx_solo_deteccao_lat_lon     ON solo_deteccao(lat_rounded, lon_rounded);
CREATE INDEX idx_solo_deteccao_detected_at ON solo_deteccao(detected_at);
CREATE INDEX idx_solo_deteccao_solo_id     ON solo_deteccao(solo_id);
CREATE INDEX idx_observacao_localizacao_solo_deteccao_id ON observacao_localizacao(solo_deteccao_id);

-- zarc_recomendacao: assessments filter by município, then by crop
CREATE INDEX idx_zarc_recomendacao_municipio ON zarc_recomendacao(municipio_ibge);
CREATE INDEX idx_zarc_recomendacao_crop      ON zarc_recomendacao(zarc_crop_code);

-- municipio: tolerant name lookups from geocoder output
CREATE INDEX idx_municipio_nome_uf ON municipio(nome_normalizado, uf);

-- plantio: index for joins through the planting's location
CREATE INDEX IF NOT EXISTS idx_plantio_localizacao_id ON plantio(localizacao_id) WHERE localizacao_id IS NOT NULL;

-- clima_previsao_log: monthly quota rollups by requested_at; cell lookups
CREATE INDEX idx_clima_previsao_log_requested_at ON clima_previsao_log(requested_at);
CREATE INDEX idx_clima_previsao_log_lat_lon      ON clima_previsao_log(lat_rounded, lon_rounded);

CREATE INDEX idx_especie_habitat_natural_localizacao_id          ON especie_habitat_natural(localizacao_id);
CREATE INDEX idx_especie_polinizacao_localizacao_id              ON especie_polinizacao(localizacao_id);
CREATE INDEX idx_especie_preferencia_solo_localizacao_id         ON especie_preferencia_solo(localizacao_id);
CREATE INDEX idx_especie_luz_localizacao_id                      ON especie_luz(localizacao_id);
CREATE INDEX idx_especie_necessidade_agua_localizacao_id         ON especie_necessidade_agua(localizacao_id);
CREATE INDEX idx_especie_uso_economico_localizacao_id            ON especie_uso_economico(localizacao_id);
CREATE INDEX idx_especie_propagacao_localizacao_id               ON especie_propagacao(localizacao_id);
CREATE INDEX idx_especie_propriedade_medicinal_localizacao_id    ON especie_propriedade_medicinal(localizacao_id);
CREATE INDEX idx_especie_propriedade_agroecologica_localizacao_id ON especie_propriedade_agroecologica(localizacao_id);
CREATE INDEX idx_especie_mes_evento_localizacao_id               ON especie_mes_evento(localizacao_id);
CREATE INDEX idx_especie_dias_plantio_colheita_localizacao_id    ON especie_dias_plantio_colheita(localizacao_id);

-- =============================================================================
-- FOREIGN KEYS & INDEXES: observation-attribute normalization
-- =============================================================================
-- Replaces the previous free-text VARCHAR(255) attribute on each especie_*
-- observation table with FKs into controlled-vocabulary reference tables
-- (luz, necessidade_agua, polinizacao, propagacao, habitat_natural, uso_economico).
-- ON DELETE RESTRICT: vocabulary rows shouldn't be hard-deleted while
-- observations reference them — admins should set `banned=true` instead.
-- =============================================================================

-- Reference-table moderation FKs (banned_by, created_by → usuario)
ALTER TABLE luz
ADD CONSTRAINT fk_luz_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE luz
ADD CONSTRAINT fk_luz_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE necessidade_agua
ADD CONSTRAINT fk_necessidade_agua_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE necessidade_agua
ADD CONSTRAINT fk_necessidade_agua_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE polinizacao
ADD CONSTRAINT fk_polinizacao_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE polinizacao
ADD CONSTRAINT fk_polinizacao_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE propagacao
ADD CONSTRAINT fk_propagacao_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE propagacao
ADD CONSTRAINT fk_propagacao_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE habitat_natural
ADD CONSTRAINT fk_habitat_natural_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE habitat_natural
ADD CONSTRAINT fk_habitat_natural_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE uso_economico
ADD CONSTRAINT fk_uso_economico_banned_by  FOREIGN KEY (banned_by)  REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE uso_economico
ADD CONSTRAINT fk_uso_economico_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- Observation-attribute FKs
ALTER TABLE especie_habitat_natural
ADD CONSTRAINT fk_especie_habitat_natural_habitat_natural_id
    FOREIGN KEY (habitat_natural_id) REFERENCES habitat_natural(id) ON DELETE RESTRICT;

ALTER TABLE especie_polinizacao
ADD CONSTRAINT fk_especie_polinizacao_polinizacao_id
    FOREIGN KEY (polinizacao_id) REFERENCES polinizacao(id) ON DELETE RESTRICT;

ALTER TABLE especie_luz
ADD CONSTRAINT fk_especie_luz_luz_id
    FOREIGN KEY (luz_id) REFERENCES luz(id) ON DELETE RESTRICT;

ALTER TABLE especie_necessidade_agua
ADD CONSTRAINT fk_especie_necessidade_agua_necessidade_agua_id
    FOREIGN KEY (necessidade_agua_id) REFERENCES necessidade_agua(id) ON DELETE RESTRICT;

ALTER TABLE especie_uso_economico
ADD CONSTRAINT fk_especie_uso_economico_uso_economico_id
    FOREIGN KEY (uso_economico_id) REFERENCES uso_economico(id) ON DELETE RESTRICT;

ALTER TABLE especie_propagacao
ADD CONSTRAINT fk_especie_propagacao_propagacao_id
    FOREIGN KEY (propagacao_id) REFERENCES propagacao(id) ON DELETE RESTRICT;

-- Indexes for FK joins and filter queries
CREATE INDEX idx_especie_habitat_natural_habitat_natural_id   ON especie_habitat_natural(habitat_natural_id);
CREATE INDEX idx_especie_polinizacao_polinizacao_id           ON especie_polinizacao(polinizacao_id);
CREATE INDEX idx_especie_luz_luz_id                           ON especie_luz(luz_id);
CREATE INDEX idx_especie_necessidade_agua_necessidade_agua_id ON especie_necessidade_agua(necessidade_agua_id);
CREATE INDEX idx_especie_uso_economico_uso_economico_id       ON especie_uso_economico(uso_economico_id);
CREATE INDEX idx_especie_propagacao_propagacao_id             ON especie_propagacao(propagacao_id);

