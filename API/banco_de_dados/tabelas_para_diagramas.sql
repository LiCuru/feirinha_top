// Database Schema for dbdiagram.io
// Generated from criacao_das_tabelas.sql
// Full UUID Schema - Auto-generated

Table usuario [headercolor: #4B82B0] {
  id uuid [pk]
  username_slug varchar(100) [unique, note: 'URL-safe: lowercase a-z, 0-9, hyphens only. Min 2 chars']
  cpf varchar(14)
  genero varchar(20)
  data_de_nascimento date
  email varchar(100) [not null, unique]
  email_validado boolean [default: false]
  website varchar(255)
  pix_key varchar(255)
  pix_key_type varchar(20)
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  two_factor_secret varchar(64)
  two_factor_backup_codes text
  two_factor_used_backup_codes text
  two_factor_recovery_token varchar(64)
  two_factor_recovery_expires timestamp(3)
  expert_verified boolean [default: false]
  expert_verified_by uuid [ref: > usuario.id]
  expert_verified_at timestamp(3)
  perfil_publico boolean [not null, default: false, note: 'Opt-in public storefront. When true, /u/<slug> is viewable by logged-out visitors.']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_social_profile [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  social_profile varchar(255) [not null]
  on_display boolean [not null, default: true]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table usuario_whatsapp [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  whatsapp_number varchar(30) [not null]
  on_display boolean [not null, default: true]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table usuario_bio [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  bio text [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_is_vendedor [headercolor: #4B82B0] {
  usuario_id uuid [not null]
  is_vendedor boolean [not null]
  created_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table sessao [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token varchar(255) [not null, unique]
  expires_at timestamp(3) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  last_used_at timestamp(3)
  ip_address varchar(45)
  ip_change_count int [default: 0]
  trusted_device boolean [default: false]
  device_detail_id uuid [ref: > device_detail.id]
  device_type varchar(20)
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
}

Table grupo [headercolor: #9B59B6] {
  id uuid [pk]
  username_slug varchar(100) [unique]
  cnpj varchar(18)
  created_by uuid [ref: > usuario.id]
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  pix_key varchar(255)
  pix_key_type varchar(20)
  is_vendedor boolean [default: false]
}

Table grupo_commission [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by uuid [not null, ref: > usuario.id]
}

Table grupo_nome [headercolor: #9B59B6] {
  grupo_id uuid [not null, ref: > grupo.id]
  nome varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table grupo_bio [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  bio text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table grupo_endereco [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  endereco_id uuid [not null, ref: > endereco.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_at timestamp(3)
  deleted_by uuid [ref: > usuario.id]
}

Table grupo_imagem [headercolor: #9B59B6] {
  grupo_id uuid [not null, ref: > grupo.id]
  imagem_id uuid [not null, ref: > imagem.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_at timestamp(3)
  deleted_by uuid [ref: > usuario.id]
}

Table grupo_usuario_funcionalidade_acesso [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  usuario_id uuid [not null, ref: > usuario.id]
  funcionalidade_id uuid [not null, ref: > funcionalidade.id]
  acesso_id uuid [not null, ref: > acesso.id]
  granted_by uuid [not null, ref: > usuario.id]
  granted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  accepted_at timestamp(3) [default: `CURRENT_TIMESTAMP`, note: 'NULL = pending invitation awaiting the invitee; set = active grant']
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table grupo_ou_usuario_fornece [headercolor: #9B59B6] {
  grupo_vendedor_id uuid [not null, ref: > grupo.id]
  grupo_fornecedor_id uuid [ref: > grupo.id]
  usuario_fornecedor_id uuid [ref: > usuario.id]
  modified_by uuid [not null, ref: > usuario.id]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table grupo_whatsapp [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  whatsapp_number varchar(30) [not null]
  on_display boolean [not null, default: true]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table grupo_social_profile [headercolor: #9B59B6] {
  id uuid [pk]
  grupo_id uuid [not null, ref: > grupo.id]
  social_profile varchar(255) [not null]
  added_by uuid [not null, ref: > usuario.id]
  added_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table funcionalidade [headercolor: #6A1B9A] {
  id uuid [pk]
  funcionalidade varchar(100) [not null, unique]
}

Table acesso [headercolor: #7B1FA2] {
  id uuid [pk]
  acesso varchar(50) [not null, unique]
}

Table usuario_commission [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  commission_percent decimal(5,2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  created_by uuid [not null]
}

Table imagem [headercolor: #000000] {
  id uuid [pk]
  imagem_url varchar(255) [not null]
  video_url text [note: 'Optional YouTube link; when set this row is a video (imagem_url = thumbnail).']
  uploaded_by uuid [not null]
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  file_size int
  mime_type varchar(100)
  auto_description text
  ai_confidence decimal(3,2)
  approved boolean [not null, default: false]
  deleted boolean [not null, default: false]
  reason_disapproved varchar(100)
}

Table endereco [headercolor: #011B4E] {
  id uuid [pk]
  cep varchar(10) [not null]
  logradouro varchar(255)
  complemento varchar(255)
  bairro varchar(255)
  localidade varchar(255)
  uf varchar(2)
  estado varchar(255)
  regiao varchar(255)
  ibge_code varchar(10)
  nome varchar(255)
  latitude decimal(10,8)
  longitude decimal(11,8)
  created_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

// =============================================================================
// GEOGRAPHIC CONTEXT REFERENCE TABLES
// =============================================================================
// clima: Köppen-Geiger classification, derived from (latitude, longitude) at
//        observation insert time via in-process raster lookup. Stable attribute.
// solo:  SiBCS classification, derived from coordinates via a PronaSolos point
//        query against the EMBRAPA GeoServer WFS (cached; every lookup logged in
//        solo_deteccao); user can override the suggestion with on-site observation.
// clima_previsao_cache: short-range weather forecast (EMBRAPA ClimAPI) — ephemeral
//        GFS data, kept as a time-bounded cache, not a classification.
// clima_previsao_log: per-request log of ClimAPI calls (free-tier quota control).
// =============================================================================

Table clima [headercolor: #e84393, note: 'Köppen-Geiger climate classifications. Seeded reference table.'] {
  id uuid [pk]
  koppen_code varchar(5) [not null, unique, note: 'Standard code: Af, Am, Aw, BWh, Cfa, Dwa, ET, EF, etc.']
  koppen_label varchar(100) [not null]
  descricao_pt text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table solo [headercolor: #e84393, note: 'SiBCS (EMBRAPA) soil classifications. Seeded with the 13 main orders; admins may extend.'] {
  id uuid [pk]
  sibcs_code varchar(20) [unique]
  sibcs_label varchar(255) [not null]
  descricao_pt text
  zarc_solo_tipo smallint [note: 'ZARC textural class: 1=arenoso, 2=médio, 3=argiloso; null when unmapped']
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table clima_lookup_cache [headercolor: #e84393, note: 'Cache of (lat, lon) -> clima_id at ~1km grid.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  clima_id uuid [not null, ref: > clima.id]
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (lat_rounded, lon_rounded) [pk, name: 'pk_clima_lookup_cache']
  }
}

Table solo_lookup_cache [headercolor: #e84393, note: 'Cache of (lat, lon) -> solo_id from PronaSolos.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  solo_id uuid [not null, ref: > solo.id]
  source varchar(20) [not null, default: 'pronasolos']
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (lat_rounded, lon_rounded) [pk, name: 'pk_solo_lookup_cache']
  }
}

Table solo_deteccao [headercolor: #16A085, note: 'Audit log of PronaSolos soil-detection lookups (EMBRAPA GeoServer WFS point queries).'] {
  id uuid [pk]
  latitude decimal(10,8) [not null]
  longitude decimal(11,8) [not null]
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  pronasolos_simbolos varchar(50)
  pronasolos_ordem varchar(100)
  pronasolos_subordem varchar(100)
  pronasolos_grande_grupo varchar(100)
  pronasolos_classe_dom varchar(255)
  pronasolos_leg_desc text
  resposta_bruta jsonb [note: 'Full raw "properties" object of the matched PronaSolos feature']
  solo_id uuid [ref: > solo.id, note: 'Resolved reference row; null unless status = sucesso']
  status varchar(20) [not null, note: 'sucesso | sem_dados | sem_correspondencia | erro']
  erro_mensagem text
  http_status integer
  wfs_layer varchar(120) [not null, default: 'geonode:brasil_solos_5m_20201104']
  source varchar(20) [not null, default: 'pronasolos']
  detected_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (lat_rounded, lon_rounded) [name: 'idx_solo_deteccao_lat_lon']
    detected_at [name: 'idx_solo_deteccao_detected_at']
    solo_id [name: 'idx_solo_deteccao_solo_id']
  }
}

Table clima_previsao_cache [headercolor: #e84393, note: 'Cache of EMBRAPA ClimAPI weather forecast (short-range GFS, +/-10 days). Ephemeral — refreshed once expired, not attached to observations.'] {
  lat_rounded decimal(4,1) [not null]
  lon_rounded decimal(5,1) [not null]
  data_execucao date [not null, note: 'GFS model run date the forecast came from']
  previsao jsonb [not null, note: 'Assembled forecast payload: per-variable time series']
  source varchar(20) [not null, default: 'climapi']
  fetched_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  expires_at timestamp(3) [not null, note: 'ClimAPI refreshes every ~6h; row is stale after this']

  indexes {
    (lat_rounded, lon_rounded) [pk, name: 'pk_clima_previsao_cache']
    expires_at [name: 'idx_clima_previsao_cache_expires_at']
  }
}

Table clima_previsao_log [headercolor: #e84393, note: 'Request log for EMBRAPA ClimAPI; requisicoes_api tracks free-tier quota (1.000/month).'] {
  id uuid [pk]
  latitude decimal(10,8) [not null]
  longitude decimal(11,8) [not null]
  lat_rounded decimal(4,1) [not null]
  lon_rounded decimal(5,1) [not null]
  data_execucao date
  variaveis jsonb [note: 'GFS variables requested, e.g. ["tmax2m","apcpsfc"]']
  requisicoes_api integer [not null, default: 0, note: 'ClimAPI HTTP calls made (0 when from cache)']
  from_cache boolean [not null, default: false]
  status varchar(20) [not null, note: 'sucesso | parcial | erro | cache']
  erro_mensagem text
  http_status integer
  source varchar(20) [not null, default: 'climapi']
  requested_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    requested_at [name: 'idx_clima_previsao_log_requested_at']
    (lat_rounded, lon_rounded) [name: 'idx_clima_previsao_log_lat_lon']
  }
}

Table observacao_localizacao [headercolor: #16A085, note: 'Geographic context shared across all especie_* observation tables. One row per observation; clima/solo are derived from coords (Köppen + PronaSolos).'] {
  id uuid [pk]
  city varchar(100)
  state varchar(100)
  country varchar(100) [default: 'Brasil']
  latitude decimal(10,8)
  longitude decimal(11,8)
  clima_id uuid [ref: > clima.id]
  solo_id uuid [ref: > solo.id]
  solo_source varchar(20) [note: 'pronasolos | user | expert | unknown']
  solo_deteccao_id uuid [ref: > solo_deteccao.id, note: 'The PronaSolos detection that produced solo_id; null for manual/expert overrides']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    clima_id [name: 'idx_observacao_localizacao_clima_id']
    solo_id [name: 'idx_observacao_localizacao_solo_id']
    (latitude, longitude) [name: 'idx_observacao_localizacao_lat_lon']
  }
}

// =============================================================================
// ZARC — Zoneamento Agrícola de Risco Climático (planting-risk zoning)
// =============================================================================
// Official MAPA/Embrapa per-município planting windows. zarc_recomendacao is
// reference data loaded by the open-data importer (which also seeds municipio);
// municipio_lookup_cache memoizes coords -> IBGE município for the assessment.
// =============================================================================

Table municipio_lookup_cache [headercolor: #16A085, note: 'Cache of (lat, lon) -> IBGE município. Avoids repeat reverse-geocode HTTP; ZARC keys on município, not coordinates.'] {
  lat_rounded decimal(6,2) [not null]
  lon_rounded decimal(7,2) [not null]
  municipio_ibge varchar(7) [not null, note: 'IBGE geocódigo (municipio.geocodigo)']
  municipio_nome varchar(120)
  uf varchar(2) [not null]
  looked_up_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (lat_rounded, lon_rounded) [pk, name: 'pk_municipio_lookup_cache']
  }
}

Table zarc_recomendacao [headercolor: #16A085, note: 'Official ZARC planting windows (MAPA/Embrapa). Reference data; populated by the open-data importer. One row per crop/município/soil/cycle/manejo/safra/risk level.'] {
  id uuid [pk]
  zarc_crop_code varchar(60) [not null]
  cultura_nome varchar(120) [note: 'Human-readable crop name, e.g. "Milho 1ª Safra"']
  municipio_ibge varchar(7) [not null, note: 'IBGE geocódigo (municipio.geocodigo)']
  uf varchar(2) [not null]
  solo_tipo smallint [not null, note: 'Raw ZARC Cod_Solo: 3-class (1/2/3) or finer 6-class (11..16)']
  ciclo_grupo varchar(40) [not null, default: 'todos']
  manejo varchar(40) [not null, default: 'sequeiro', note: 'sequeiro (rainfed) | irrigado']
  safra varchar(9) [not null]
  risco_pct smallint [not null, note: 'Climate-frustration risk threshold: 20, 30 or 40 (%)']
  decendios jsonb [not null, note: 'Safe 10-day periods, numbered 1..36 across the year']
  fonte_portaria varchar(255)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, manejo, safra, risco_pct) [unique, name: 'zarc_recomendacao_chave']
    municipio_ibge [name: 'idx_zarc_recomendacao_municipio']
    zarc_crop_code [name: 'idx_zarc_recomendacao_crop']
  }
}

Table municipio [headercolor: #16A085, note: 'IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name to a município code for ZARC lookups. Seeded by the ZARC importer.'] {
  geocodigo varchar(7) [pk]
  nome varchar(120) [not null]
  nome_normalizado varchar(120) [not null, note: 'Lowercased, accent-stripped name for tolerant matching against geocoder output']
  uf varchar(2) [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (nome_normalizado, uf) [name: 'idx_municipio_nome_uf']
  }
}

Table especie [headercolor: #808080] {
  id uuid [pk]
  nome_cientifico varchar(255)
  genero varchar(100)
  familia varchar(100)
  zarc_crop_code varchar(60) [note: 'Maps the espécie onto the official ZARC crop catalogue']
  unificada_para_id uuid [ref: > especie.id, note: 'Set = merged-away duplicate; merges chain, follow to the active canonical especie']
  localizacao_id uuid [ref: > observacao_localizacao.id, note: 'Where the species was first registered']
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table especie_unificacao [headercolor: #4A90E2, note: 'Audit history of species-merge (deduplication) operations'] {
  id uuid [pk]
  especie_duplicada_id uuid [not null, ref: > especie.id]
  especie_canonica_id uuid [not null, ref: > especie.id]
  nome_cientifico_duplicado varchar(255)
  genero_duplicado varchar(100) [note: 'Snapshot of the duplicate especie — lets undo recreate it']
  familia_duplicado varchar(100)
  nome_cientifico_canonico varchar(255)
  motivo text
  rows_movidas jsonb [not null, default: '{}', note: 'Re-pointed row ids per table — enables exact undo']
  rows_removidas jsonb [not null, default: '{}', note: 'Snapshots of rows deleted to avoid UNIQUE conflicts']
  unified_by uuid [not null, ref: > usuario.id]
  unified_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  desfeita_em timestamp(3) [note: 'Set when the merge is undone']
  desfeita_por uuid [ref: > usuario.id]

  indexes {
    especie_canonica_id [name: 'idx_especie_unificacao_canonica']
    especie_duplicada_id [name: 'idx_especie_unificacao_duplicada']
    unified_at [name: 'idx_especie_unificacao_unified_at']
  }
}

Table variedade [headercolor: #808080, note: 'Variety/cultivar within a species. is_crioula marks traditional landrace varieties.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  nome varchar(255) [note: 'Variety name; NULL = unnamed or informally known variety']
  is_crioula boolean [not null, default: false, note: 'TRUE = traditional landrace maintained by farming communities']
  localizacao_id uuid [ref: > observacao_localizacao.id, note: 'Where the variety was first registered']
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    especie_id [name: 'idx_variedade_especie_id']
  }
}

Table especie_nome_popular [headercolor: #808080, note: 'Popular/common names for species'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  nome_popular varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table especie_variedade_activity_log [headercolor: #4A90E2, note: 'Tracks all user activities (create, update, delete) on crowdsourced botanical data, at species or variety level'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id, note: 'Set when the activity targets a specific variety; null for species-level data']
  dado_botanico_id uuid [not null, ref: > dado_botanico.id]
  id_no_dado_botanico uuid [not null]
  activity_type varchar(50) [not null, note: 'Type of activity: create, update, delete, merge, etc.']
  activity_by uuid [not null, ref: > usuario.id]
  activity_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  modified_columns text [note: 'Comma-separated list of modified column names']
  column_data jsonb [note: 'JSON object with column names and values that were changed']

  indexes {
    especie_id [name: 'idx_especie_variedade_activity_log_especie_id']
    variedade_id [name: 'idx_especie_variedade_activity_log_variedade_id']
    (dado_botanico_id, id_no_dado_botanico) [name: 'idx_especie_variedade_activity_log_tabela_item']
    activity_by [name: 'idx_especie_variedade_activity_log_activity_by']
    activity_at [name: 'idx_especie_variedade_activity_log_activity_at', note: 'DESC order']
    activity_type [name: 'idx_especie_variedade_activity_log_activity_type']
  }
}

Table parte_da_planta [headercolor: #808080] {
  id uuid [pk]
  parte_da_planta varchar(100) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
}

// =============================================================================
// BOTANICAL OBSERVATION VOCABULARIES (admin-extensible reference tables)
// Each replaces a previously free-text VARCHAR(255) attribute on the
// corresponding especie_* observation table. Pattern matches parte_da_planta.
// =============================================================================

Table luz [headercolor: #e84393, note: 'Light requirements vocabulary (sol pleno, meia-sombra, sombra, sol filtrado).'] {
  id uuid [pk]
  luz varchar(100) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table necessidade_agua [headercolor: #e84393, note: 'Water requirements vocabulary (baixa, média, alta, muito alta).'] {
  id uuid [pk]
  necessidade_agua varchar(100) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table polinizacao [headercolor: #e84393, note: 'Pollination types vocabulary (anemofilia, entomofilia, ornitofilia, etc.).'] {
  id uuid [pk]
  polinizacao varchar(100) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table propagacao [headercolor: #e84393, note: 'Propagation methods vocabulary (semente, estaca, divisão, etc.).'] {
  id uuid [pk]
  propagacao varchar(100) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table habitat_natural [headercolor: #e84393, note: 'Natural habitats / Brazilian biomes vocabulary (Mata Atlântica, Cerrado, etc.).'] {
  id uuid [pk]
  habitat_natural varchar(150) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table uso_economico [headercolor: #C0392B, note: 'Economic uses vocabulary (alimentação, medicinal, ornamental, etc.).'] {
  id uuid [pk]
  uso_economico varchar(150) [not null, unique]
  descricao_pt text
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id, note: 'System user 00000000-0000-0000-0000-000000000001 for seeded rows']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table especie_habitat_natural [headercolor: #27ae60, note: 'Natural habitats where species are found'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  habitat_natural_id uuid [not null, ref: > habitat_natural.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_habitat_natural_especie_id']
  }
}

Table especie_polinizacao [headercolor: #27ae60, note: 'Pollination types and methods'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  polinizacao_id uuid [not null, ref: > polinizacao.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_polinizacao_especie_id']
  }
}

Table especie_preferencia_solo [headercolor: #27ae60, note: 'Soil type preferences — free-text description of the soil a species prefers. Marco Legal taxonomy via tipo_conhecimento.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  preferencia_solo text [not null]
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_preferencia_solo_especie_id']
  }
}

Table especie_luz [headercolor: #27ae60, note: 'Light requirements (full sun, partial shade, shade, etc.)'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  luz_id uuid [not null, ref: > luz.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_luz_especie_id']
  }
}

Table especie_necessidade_agua [headercolor: #27ae60, note: 'Water requirements (low, medium, high, etc.)'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  necessidade_agua_id uuid [not null, ref: > necessidade_agua.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_necessidade_agua_especie_id']
  }
}

Table especie_uso_economico [headercolor: #27ae60, note: 'Economic uses of the species'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  uso_economico_id uuid [not null, ref: > uso_economico.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_uso_economico_especie_id']
  }
}

Table especie_propagacao [headercolor: #27ae60, note: 'Propagation methods (seed, cutting, division, etc.)'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  propagacao_id uuid [not null, ref: > propagacao.id]
  
  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_propagacao_especie_id']
  }
}

Table referencia [headercolor: #808080] {
  id uuid [pk]
  nome varchar(255)
  ano int
  link varchar(500)
  editora varchar(255)
  autor varchar(255)
  capitulo varchar(255)
}

Table propriedade_medicinal [headercolor: #808080] {
  id uuid [pk]
  propriedade varchar(255) [not null]
  descricao text
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
}

Table especie_propriedade_medicinal [headercolor: #27ae60, note: 'Marco Legal taxonomy via tipo_conhecimento. See politica_conhecimento_tradicional.md.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  propriedade_medicinal_id uuid [not null, ref: > propriedade_medicinal.id]

  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada | conhecimento_tradicional (CTA - Lei 13.123/2015)']
  fonte_citacao text [note: 'Required at app layer when tipo=fonte_publicada']
  declaracao_marco_legal boolean [not null, default: false, note: 'Contributor attestation at submission']
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text
}

Table propriedade_agroecologica [headercolor: #808080] {
  id uuid [pk]
  nome varchar(255) [not null]
  descricao text
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  banned boolean [not null, default: false]
  banned_by uuid [ref: > usuario.id]
  banned_at timestamp(3)
}

Table especie_propriedade_agroecologica [headercolor: #27ae60, note: 'Marco Legal taxonomy via tipo_conhecimento. See politica_conhecimento_tradicional.md.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  propriedade_agroecologica_id uuid [not null, ref: > propriedade_agroecologica.id]

  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text
}

Table especie_mes_evento [headercolor: #27ae60, note: 'Unified table for phenological events (planting, flowering, fruiting). Marco Legal taxonomy via tipo_conhecimento.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  tipo_evento varchar(50) [not null, note: 'Event type: plantio, floracao, frutificacao']
  mes int [not null, note: 'Month number 1-12 (1=January, 12=December)']

  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    (especie_id, variedade_id, tipo_evento, mes, created_by) [unique, name: 'uq_especie_mes_evento', note: 'Per-contributor uniqueness — multiple users may add the same (tipo_evento, mes) to surface the consensus signal (Phase 5 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md).']
    especie_id [name: 'idx_especie_mes_evento_especie_id']
    tipo_evento [name: 'idx_especie_mes_evento_tipo']
    (especie_id, tipo_evento) [name: 'idx_especie_mes_evento_especie_tipo']
  }
}

Table especie_dias_plantio_colheita [headercolor: #27ae60, note: 'Marco Legal taxonomy via tipo_conhecimento. See politica_conhecimento_tradicional.md.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  dias_min int [note: 'Minimum days from planting to harvest']
  dias_max int [note: 'Maximum days from planting to harvest']
  parte_da_planta_id uuid [ref: > parte_da_planta.id]

  localizacao_id uuid [ref: > observacao_localizacao.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text
}

Table especie_dicas_cultivo [headercolor: #27ae60, note: 'Crowdsourced cultivation tips — a YouTube video link and/or a free-text tip. How-to guidance rather than a geo-located observation, so no localizacao_id. At least one of (video_url, texto) must be present. Marco Legal taxonomy via tipo_conhecimento.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  video_url text [note: 'YouTube video link (optional if texto is present)']
  texto text [note: 'Free-text cultivation tip (optional if video_url is present)']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  tipo_conhecimento varchar(40) [not null, default: 'experiencia_pessoal', note: 'experiencia_pessoal | fonte_publicada — the CTA category was removed; see politica_conhecimento_tradicional.md §1.3']
  fonte_citacao text
  declaracao_marco_legal boolean [not null, default: false]
  attestation_at timestamp(3)

  revisor_id uuid [ref: > usuario.id, note: 'Credentialed reviewer (Phase 4 — revisor_botanico funcionalidade)']
  revisor_validated_at timestamp(3)
  revisor_nota text

  indexes {
    especie_id [name: 'idx_especie_dicas_cultivo_especie_id']
  }
}

// =============================================================================
// BOTANICAL DISCUSSION (Phase 6 of CROWDSOURCING_BOTANICAL_DATA_STRATEGY)
// =============================================================================

Table botanical_discussao [headercolor: #27ae60, note: 'Threaded discussion per (especie, dimensao_tipo, optional UF). Phase 6 of the crowdsourcing strategy — moves consensus-building into a talk page.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  dimensao_tipo varchar(40) [not null, note: 'One of the 11 categoria keys (habitat_natural, luz, ..., propriedade_agroecologica). Validated service-side.']
  regiao_chave varchar(40) [note: 'UF code (e.g. SP). NULL = cross-region thread.']
  criado_por uuid [not null, ref: > usuario.id]
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  corpo text [not null]
  em_resposta_a uuid [ref: > botanical_discussao.id, note: 'Self-reference for reply threading.']
  removido boolean [not null, default: false, note: 'Soft-delete; corpo redacted at read time. Only moderators (moderacao/gerenciar) may flip it on messages authored by other users.']
  removido_por uuid [ref: > usuario.id]
  removido_em timestamp(3)

  indexes {
    (especie_id, dimensao_tipo, regiao_chave, criado_em) [name: 'idx_botanical_discussao_cell']
    em_resposta_a [name: 'idx_botanical_discussao_em_resposta_a']
    criado_por [name: 'idx_botanical_discussao_criado_por']
  }
}

// =============================================================================
// MARKETPLACE SYSTEM (MVP)
// =============================================================================

Table unidade [headercolor: #011B4E, note: 'Units of measurement for products'] {
  id uuid [pk]
  unidade varchar(50) [not null, unique, note: 'kg, unidade, muda, pacote, etc.']
}

Table produto_titulo [headercolor: #2ECC71, note: 'Product title history'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  titulo varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_descricao [headercolor: #2ECC71, note: 'Product description history'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  descricao text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_preco_unitario [headercolor: #2ECC71, note: 'Per-variant price history. preco_unitario is per pack of the linked tipo (not per base unit).'] {
  id uuid [pk]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id]
  preco_unitario decimal(10,2) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_unidade_tipo [headercolor: #2ECC71, note: 'Variant offered for a listing — granularity + unidade + price. The buyer transacts on this, not on produto_venda directly.'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  unidade_id uuid [not null, ref: > unidade.id]
  quantidade_por_unidade decimal(14,4) [not null, note: 'Granularity in base-unit terms (1.0 for 1 kg pack, 0.2 for 200 g pack)']
  rotulo varchar(120) [note: 'Optional human label like "Cesto duplo"; frontend falls back to "<qtd> <unidade>" when null']
  ativo boolean [not null, default: true]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    produto_id [name: 'idx_produto_unidade_tipo_produto_ativo']
  }
}

Table produto_unidade [headercolor: #2ECC71, note: 'Per-pack inventory queue. SKIP LOCKED scoped per produto_unidade_tipo_id so concurrent buyers of different variants never block each other.'] {
  id uuid [pk]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id]
  status varchar(20) [not null, default: 'disponivel', note: 'disponivel | reservado | vendido | devolvido | retirado']
  reservado_por uuid [ref: > usuario.id]
  reservado_em timestamp(3)
  compra_produto_id uuid [ref: > compra_produto.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  retirado_em timestamp(3)
  devolvido_em timestamp(3)
  lote varchar(120) [note: 'Per-pack provenance hook (sementes crioulas lot)']
  notas text

  indexes {
    produto_unidade_tipo_id [name: 'idx_produto_unidade_claim', note: 'Partial: WHERE status = disponivel (drives the SKIP LOCKED claim)']
    reservado_em [name: 'idx_produto_unidade_reservado_ttl', note: 'Partial: WHERE status = reservado (drives stale-reservation TTL cleanup)']
    compra_produto_id [name: 'idx_produto_unidade_compra_produto', note: 'Partial: WHERE compra_produto_id IS NOT NULL']
  }
}

Table produto_venda [headercolor: #2ECC71, note: 'Product listings from sellers. Stock + granularity + price live on produto_unidade_tipo (the variant); inventory rows in produto_unidade.'] {
  id uuid [pk]
  grupo_vendedor_id uuid [ref: > grupo.id]
  usuario_vendedor_id uuid [ref: > usuario.id]
  grupo_origem_id uuid [ref: > grupo.id]
  usuario_origem_id uuid [ref: > usuario.id]
  especie_id uuid [ref: > especie.id, note: 'Optional link to species']
  variedade_id uuid [ref: > variedade.id, note: 'Optional link to variety']
  plantio_id uuid [ref: > plantio.id, note: 'Optional provenance: the planting these seeds came from. Linking promotes it to super_public so buyers can view it.']
  colheita_id uuid [ref: > colheita.id, note: 'Optional provenance: the harvest these seeds came from. Linking promotes it to super_public so buyers can view it.']
  processamento_id uuid [ref: > processamento.id, note: 'Optional provenance: the processing (beneficiamento) of these seeds. Linking promotes it to super_public so buyers can view it.']
  ativo boolean [not null, default: true]
  destaque boolean [not null, default: false, note: 'Featured product']
  semente_crioula boolean [not null, default: false, note: 'Listing is a semente crioula (Lei 11.326/2006 family-farmer exemption; gated by usuario_sementes_autorizacao)']
  is_doacao boolean [not null, default: false, note: 'Listing is a donation (no PIX), typically combined with semente_crioula for troca entre agricultores']
  compliance_attested_at timestamp(3) [note: 'When the seller declared this listing complies with Lei 10.711/2003 (required when semente_crioula=true)']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    grupo_vendedor_id [name: 'idx_produto_grupo_vendedor_id']
    usuario_vendedor_id [name: 'idx_produto_usuario_vendedor_id']
    especie_id [name: 'idx_produto_especie_id']
    ativo [name: 'idx_produto_ativo']
    (destaque, created_at) [name: 'idx_produto_destaque']
    created_at [name: 'idx_produto_created_at']
  }
}

Table produto_imagem [headercolor: #000000, note: 'Images associated with products'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false, note: 'Main product image']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    produto_id [name: 'idx_produto_imagem_produto_id']
    (produto_id, ordem) [name: 'idx_produto_imagem_ordem']
  }
}

Table usuario_sementes_autorizacao [headercolor: #2ECC71, note: 'Seed-seller authorization queue (Lei 10.711/2003 + Lei 11.326/2006). Latest aprovada row = active authorization.'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  categoria varchar(20) [note: 'assentado | indigena | quilombola | outro (Lei 11.326/2006 family-farmer categories)']
  status varchar(20) [not null, default: 'pendente', note: 'pendente | aprovada | rejeitada | revogada']
  observacao text [note: 'Requester note (e.g. species being sold, source of seeds)']
  submitted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  rejection_reason text

  indexes {
    (usuario_id, status) [name: 'idx_usuario_sementes_autorizacao_user_status']
    (status, submitted_at) [name: 'idx_usuario_sementes_autorizacao_pending']
  }
}

Table documento_imagem [headercolor: #2ECC71, note: 'Image-backed documents attached to a usuario_sementes_autorizacao request (CPF, RENASEM, DAP, etc.).'] {
  id uuid [pk]
  autorizacao_id uuid [not null, ref: > usuario_sementes_autorizacao.id]
  imagem_id uuid [not null, ref: > imagem.id]
  descricao varchar(255) [note: 'Free-text label (e.g. RENASEM_2026, DAP, foto-da-lavoura)']
  uploaded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    autorizacao_id [name: 'idx_documento_imagem_autorizacao']
  }
}

Table denuncia [headercolor: #E74C3C, note: 'Generic moderation reports. Replaces denuncia_produto + denuncia_usuario. Exactly one target FK set (exclusive arc): produto/usuario/plantio/colheita/processamento/planta. A target is "denounced" while it has a row with status pendente|procedente (derived — no inline column). mensagem_id/conversa_id optionally cite an offending chat message.'] {
  id uuid [pk]
  produto_id uuid [ref: > produto_venda.id]
  usuario_id uuid [ref: > usuario.id, note: 'Reported user']
  plantio_id uuid [ref: > plantio.id]
  colheita_id uuid [ref: > colheita.id]
  processamento_id uuid [ref: > processamento.id]
  planta_ou_semente_id uuid [ref: > planta_ou_semente.id]
  denunciante_id uuid [not null, ref: > usuario.id]
  mensagem_id uuid [ref: > mensagem.id, note: 'Optional cited chat message']
  conversa_id uuid [ref: > conversa.id]
  motivo varchar(40) [not null, note: 'ofensivo | sementes_ilegais | assedio | spam | golpe | outro']
  detalhe text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  status varchar(20) [not null, default: 'pendente', note: 'pendente | procedente | improcedente']
  reviewed_by uuid [ref: > usuario.id]
  reviewed_at timestamp(3)
  action_taken varchar(40) [note: 'remover_produto | banir_usuario | avisar_vendedor | nenhuma']

  indexes {
    (status, created_at) [name: 'idx_denuncia_status']
    (produto_id, denunciante_id) [unique, name: 'uq_denuncia_produto_user', note: 'partial WHERE produto_id IS NOT NULL']
    (usuario_id, denunciante_id) [unique, name: 'uq_denuncia_usuario_user', note: 'partial WHERE usuario_id IS NOT NULL']
  }
}

Table plantio [headercolor: #e67e22, note: 'Planting records. public=FALSE by default — owner must opt in to share.'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  grupo_id uuid [ref: > grupo.id]
  planta_ou_semente_id uuid [ref: > planta_ou_semente.id, note: 'Optional link to a specific plant instance']
  localizacao_id uuid [ref: > observacao_localizacao.id, note: 'Where the planting happened — optional geographic context']
  data_plantio date
  descricao text
  visibility varchar(20) [not null, default: 'private', note: 'private | public | super_public']
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    created_at [name: 'idx_plantio_public_feed', note: 'WHERE super_public AND NOT deleted']
    (planta_ou_semente_id, created_at) [name: 'idx_plantio_planta_active', note: 'WHERE NOT deleted']
    (planta_ou_semente_id, deleted_at) [name: 'idx_plantio_planta_deleted', note: 'WHERE deleted']
  }
}

Table plantio_public [headercolor: #e67e22, note: 'History of public visibility changes for planting records'] {
  id uuid [pk]
  plantio_id uuid [not null, ref: > plantio.id]
  visibility varchar(20) [not null, note: 'private | public | super_public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (plantio_id, public_at) [name: 'idx_plantio_public_plantio_id', note: 'public_at DESC']
  }
}

Table planta_ou_semente [headercolor: #e67e22, note: 'Individual plant or seed instances'] {
  id uuid [pk]
  especie_id uuid [not null, ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  grupo_id uuid [ref: > grupo.id]
  visibility varchar(20) [not null, default: 'private', note: 'private | public | super_public']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_at timestamp(3) [note: 'Set = soft-deleted (hidden but recoverable); null = active']
  deleted_by uuid [ref: > usuario.id]
}

Table planta_ou_semente_public [headercolor: #e67e22, note: 'History of public visibility changes for plant/seed instances'] {
  id uuid [pk]
  planta_ou_semente_id uuid [not null, ref: > planta_ou_semente.id]
  visibility varchar(20) [not null, note: 'private | public | super_public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

// LGPD (Lei nº 13.709/2018) + Marco Civil (Lei nº 12.965/2014) — when a
// planta_ou_semente has data from more than one user, every contributor must
// consent before it can be made non-private. Unanimous 'yes' on the proposal
// flips planta_ou_semente.visibility to the proposed level.
Table planta_visibility_proposal [headercolor: #e67e22, note: 'Multi-contributor visibility-consent proposals (LGPD / Marco Civil).'] {
  id uuid [pk]
  planta_ou_semente_id uuid [not null, ref: > planta_ou_semente.id]
  proposed_visibility varchar(20) [not null, note: 'public | super_public']
  proposed_by uuid [not null, ref: > usuario.id]
  proposed_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  status varchar(20) [not null, default: 'pending', note: 'pending | approved | rejected | cancelled | superseded']
  resolved_at timestamp(3)
  resolved_by uuid [ref: > usuario.id]
}

Table planta_visibility_vote [headercolor: #e67e22, note: 'One yes/no vote per contributor on a visibility proposal. UNIQUE (proposal_id, voter_id).'] {
  id uuid [pk]
  proposal_id uuid [not null, ref: > planta_visibility_proposal.id]
  voter_id uuid [not null, ref: > usuario.id]
  vote varchar(10) [not null, note: 'yes | no']
  voted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table gasto [headercolor: #f1c40f, note: 'Expense records, each attributed directly to a planting, harvest, processing step and/or plant (at least one). Replaces the old gasto + gasto_aplicado junction.'] {
  id uuid [pk]
  nome varchar(255) [not null]
  valor decimal(14,4) [not null, note: 'Amount spent']
  descricao text
  data_gasto date [note: 'Optional date the expense refers to']
  plantio_id uuid [ref: > plantio.id, note: 'Nullable — what it was spent on']
  colheita_id uuid [ref: > colheita.id]
  processamento_id uuid [ref: > processamento.id]
  planta_ou_semente_id uuid [ref: > planta_ou_semente.id]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    plantio_id [name: 'idx_gasto_plantio_id']
    colheita_id [name: 'idx_gasto_colheita_id']
    processamento_id [name: 'idx_gasto_processamento_id']
    planta_ou_semente_id [name: 'idx_gasto_planta_ou_semente_id']
    created_by [name: 'idx_gasto_created_by']
  }
}

Table atividade_financeira [headercolor: #f1c40f, note: 'Manual finance entries (gasto or ganho) added from the Minhas finanças screen, unattached to any production record.'] {
  id uuid [pk]
  tipo varchar(10) [not null, note: 'gasto (expense) or ganho (income)']
  nome varchar(255) [not null]
  categoria varchar(255) [note: 'Nullable — grouping key of the atividade avulsa; legacy rows group by nome']
  processo_rotulo varchar(255) [note: 'Nullable — free-text sub-group ("processamento") label inside an atividade avulsa']
  valor decimal(14,4) [not null]
  data_atividade date [note: 'Optional date the entry refers to']
  especie_id uuid [ref: > especie.id, note: 'Nullable — species attribution when added from a species row']
  produto_artesanal_id uuid [ref: > produto_artesanal.id, note: 'Nullable — produto-artesanal attribution when added from its row']
  plantio_id uuid [ref: > plantio.id, note: 'Nullable — concrete plantio the amount counts toward (at most one of the three processo links)']
  colheita_id uuid [ref: > colheita.id, note: 'Nullable — concrete colheita the amount counts toward']
  processamento_id uuid [ref: > processamento.id, note: 'Nullable — concrete processamento the amount counts toward']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    created_by [name: 'idx_atividade_financeira_created_by']
    especie_id [name: 'idx_atividade_financeira_especie_id']
    produto_artesanal_id [name: 'idx_atividade_financeira_produto_artesanal_id']
    plantio_id [name: 'idx_atividade_financeira_plantio_id']
    colheita_id [name: 'idx_atividade_financeira_colheita_id']
    processamento_id [name: 'idx_atividade_financeira_processamento_id']
  }
}

Table colheita [headercolor: #e67e22, note: 'Harvest records. public=FALSE by default — owner must opt in to share.'] {
  id uuid [pk]
  especie_id uuid [ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  plantio_id uuid [ref: > plantio.id]
  grupo_id uuid [ref: > grupo.id]
  data_colheita date
  quantidade_colhida decimal(14,4)
  unidade_id uuid [ref: > unidade.id]
  descricao text
  visibility varchar(20) [not null, default: 'private', note: 'private | public | super_public']
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  colhido_por uuid [ref: > usuario.id]

  indexes {
    created_at [name: 'idx_colheita_public_feed', note: 'WHERE super_public AND NOT deleted']
  }
}

Table colheita_public [headercolor: #e67e22, note: 'History of public visibility changes for harvest records'] {
  id uuid [pk]
  colheita_id uuid [not null, ref: > colheita.id]
  visibility varchar(20) [not null, note: 'private | public | super_public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (colheita_id, public_at) [name: 'idx_colheita_public_colheita_id', note: 'public_at DESC']
  }
}

Table planta_nome [headercolor: #f1c40f, note: 'Names/titles for plants'] {
  id uuid [pk]
  planta_ou_semente_id uuid [not null, ref: > planta_ou_semente.id]
  nome varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table planta_descricao [headercolor: #f1c40f, note: 'Descriptions for plants'] {
  id uuid [pk]
  planta_ou_semente_id uuid [not null, ref: > planta_ou_semente.id]
  descricao text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table planta_imagem [headercolor: #000000, note: 'Images associated with plants'] {
  id uuid [pk]
  planta_ou_semente_id uuid [not null, ref: > planta_ou_semente.id]
  imagem_id uuid [not null, ref: > imagem.id]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

// PRODUTO ARTESANAL — handmade/processed products. Same core+history+image
// pattern as planta_ou_semente, but with NO species and only processamentos.
Table produto_artesanal [headercolor: #e67e22, note: 'Handmade/artisanal products — same pattern as planta_ou_semente but with no species and only processamentos as children.'] {
  id uuid [pk]
  visibility varchar(20) [not null, default: 'private', note: 'private | public | super_public']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_at timestamp(3) [note: 'Set = soft-deleted (hidden but recoverable); null = active']
  deleted_by uuid [ref: > usuario.id]

  indexes {
    created_by [name: 'idx_produto_artesanal_created_by']
  }
}

Table produto_artesanal_public [headercolor: #e67e22, note: 'History of visibility changes for artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  visibility varchar(20) [not null, note: 'private | public | super_public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_artesanal_nome [headercolor: #f1c40f, note: 'Names/titles for artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  nome varchar(255) [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_artesanal_descricao [headercolor: #f1c40f, note: 'Descriptions for artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  descricao text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table produto_artesanal_imagem [headercolor: #000000, note: 'Images associated with artisanal products'] {
  id uuid [pk]
  produto_artesanal_id uuid [not null, ref: > produto_artesanal.id]
  imagem_id uuid [not null, ref: > imagem.id]
  principal boolean [not null, default: false]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
}

Table plantio_imagem [headercolor: #000000, note: 'Images of a planting event (bare soil, sowing, seedlings going in). Distinct from planta_imagem, which documents the plant itself.'] {
  id uuid [pk]
  plantio_id uuid [not null, ref: > plantio.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false, note: 'Main image for this planting']
  data_da_imagem date [note: 'Optional date the photo was taken (separate from upload time)']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    plantio_id [name: 'idx_plantio_imagem_plantio_id']
    (plantio_id, ordem) [name: 'idx_plantio_imagem_ordem']
  }
}

Table colheita_imagem [headercolor: #000000, note: 'Images of a harvest event (yield evidence, provenance for marketplace listings).'] {
  id uuid [pk]
  colheita_id uuid [not null, ref: > colheita.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false, note: 'Main image for this harvest']
  data_da_imagem date [note: 'Optional date the photo was taken (separate from upload time)']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    colheita_id [name: 'idx_colheita_imagem_colheita_id']
    (colheita_id, ordem) [name: 'idx_colheita_imagem_ordem']
  }
}

Table plantio_comentario [headercolor: #34495E, note: 'Dated user comments on a planting (observation log). data_do_comentario is the date the comment refers to; multiple comments per plantio allowed.'] {
  id uuid [pk]
  plantio_id uuid [not null, ref: > plantio.id]
  comentario text [not null]
  data_do_comentario date [note: 'Optional date the comment refers to']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    (plantio_id, data_do_comentario, created_at) [name: 'idx_plantio_comentario_plantio_id']
  }
}

Table colheita_comentario [headercolor: #34495E, note: 'Dated user comments on a harvest (observation log).'] {
  id uuid [pk]
  colheita_id uuid [not null, ref: > colheita.id]
  comentario text [not null]
  data_do_comentario date [note: 'Optional date the comment refers to']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    (colheita_id, data_do_comentario, created_at) [name: 'idx_colheita_comentario_colheita_id']
  }
}

Table processamento [headercolor: #e67e22, note: 'Post-harvest seed processing (beneficiamento) linked to a colheita: extraction, fermentation, drying, cleaning, treatment, storage. taxa_germinacao + lote are the buyer-facing trust data for sementes crioulas. visibility=private by default.'] {
  id uuid [pk]
  colheita_id uuid [ref: > colheita.id, note: 'Parent harvest these seeds came from']
  produto_artesanal_id uuid [ref: > produto_artesanal.id, note: 'Parent artisanal product (alternative to colheita)']
  especie_id uuid [ref: > especie.id]
  variedade_id uuid [ref: > variedade.id]
  grupo_id uuid [ref: > grupo.id]
  tipo varchar(30) [note: 'Free-form label; UI suggests extracao | fermentacao | secagem | limpeza | tratamento | armazenamento | fabricacao | pintura | outro']
  data_processamento date
  taxa_germinacao "decimal(5,2)" [note: 'Germination-test result as a percentage (0-100)']
  lote varchar(120)
  descricao text
  visibility varchar(20) [not null, default: 'private', note: 'private | public | super_public']
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    created_by [name: 'idx_processamento_created_by']
    colheita_id [name: 'idx_processamento_colheita_id']
    produto_artesanal_id [name: 'idx_processamento_produto_artesanal_id']
    variedade_id [name: 'idx_processamento_variedade_id']
  }
}

Table processamento_public [headercolor: #e67e22, note: 'History of visibility changes for processing records'] {
  id uuid [pk]
  processamento_id uuid [not null, ref: > processamento.id]
  visibility varchar(20) [not null, note: 'private | public | super_public']
  public_by uuid [not null, ref: > usuario.id]
  public_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table processamento_imagem [headercolor: #000000, note: 'Images of a processing event (drying racks, germination test, packaging/lote).'] {
  id uuid [pk]
  processamento_id uuid [not null, ref: > processamento.id]
  imagem_id uuid [not null, ref: > imagem.id]
  ordem int [not null, default: 0]
  principal boolean [not null, default: false, note: 'Main image for this processing']
  data_da_imagem date [note: 'Optional date the photo was taken (separate from upload time)']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    processamento_id [name: 'idx_processamento_imagem_processamento_id']
    (processamento_id, ordem) [name: 'idx_processamento_imagem_ordem']
  }
}

Table processamento_comentario [headercolor: #34495E, note: 'Dated user comments on a processing (observation log).'] {
  id uuid [pk]
  processamento_id uuid [not null, ref: > processamento.id]
  comentario text [not null]
  data_do_comentario date [note: 'Optional date the comment refers to']
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false]
  deleted_by uuid [ref: > usuario.id]
  deleted_at timestamp(3)

  indexes {
    (processamento_id, data_do_comentario, created_at) [name: 'idx_processamento_comentario_processamento_id']
  }
}

Table compra [headercolor: #c0392b, note: 'Customer orders. status is the current-state cache; full transition history (incl. reverts) lives in compra_status_evento.'] {
  id uuid [pk]
  usuario_comprador_id uuid [not null, ref: > usuario.id]
  grupo_comprador_id uuid [ref: > grupo.id]
  usuario_vendedor_id uuid [ref: > usuario.id]
  grupo_vendedor_id uuid [ref: > grupo.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  endereco_id uuid [ref: > endereco.id]
  status varchar(50) [default: 'pending', note: 'Current state (cache of latest compra_status_evento): pending, pago, separado, conferido, entregue, cancelado, reembolsado']
  payment_method varchar(50)
  total_amount decimal(14,4)
  paid_at timestamp(3)

  indexes {
    usuario_comprador_id [name: 'idx_compra_usuario_comprador_id']
    status [name: 'idx_compra_status']
    timestamp [name: 'idx_compra_timestamp']
    paid_at [name: 'idx_compra_paid_at']
  }
}

Table compra_status_evento [headercolor: #c0392b, note: 'Append-only history of compra status transitions (forward, revert, cancel, refund). Source of truth for the order audit timeline; compra.status is the cache.'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id, note: 'Order this transition belongs to.']
  de_status varchar(50) [note: 'Status before the transition. NULL on the criar (creation) event.']
  para_status varchar(50) [not null, note: 'Status after the transition.']
  acao varchar(20) [not null, note: 'criar | pagar | separar | conferir | entregar | reverter | cancelar | reembolsar']
  ator_id uuid [ref: > usuario.id, note: 'Usuario who triggered it; NULL = PIX webhook/system.']
  nota text
  criado_em timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (compra_id, criado_em) [name: 'idx_compra_status_evento_compra']
  }
}

Table compra_produto [headercolor: #3498DB, note: 'Order line item — one row per (compra, variant). The specific packs fulfilling the line are produto_unidade rows with compra_produto_id=this.id.'] {
  id uuid [pk]
  compra_id uuid [not null, ref: > compra.id]
  post_id uuid [not null, ref: > produto_venda.id, note: 'Listing snapshot']
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id, note: 'Variant transacted on (ON DELETE RESTRICT)']
  quantidade int [not null, note: 'Packs of this variant']
  preco_unitario_snapshot decimal(14,4) [not null, note: 'Price per pack at time of purchase (NOT per base unit)']
  quantidade_por_unidade_snapshot decimal(14,4) [not null, note: 'Granularity of the variant at purchase time (e.g. 0.2 for a 200 g pack)']
  titulo_snapshot varchar(255) [note: 'Listing title at time of purchase']
  descricao_snapshot text [note: 'Listing description at time of purchase']
  unidade_snapshot varchar(50) [note: 'Base unit at time of purchase']
  rotulo_snapshot varchar(120) [note: 'Variant label at time of purchase']
  nao_entregue boolean [not null, default: false, note: 'Item was not delivered']
  nao_entregue_informado_por uuid [ref: > usuario.id, note: 'User who reported non-delivery']
  nao_entregue_informado_at timestamp(3) [note: 'When non-delivery was reported']
  nao_entregue_note text [note: 'Notes or reason why item was not delivered']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    compra_id [name: 'idx_compra_produto_compra_id']
    post_id [name: 'idx_compra_produto_post_id']
  }
}

Table compra_produto_imagem_snapshot [headercolor: #000000, note: 'Snapshot of product images at time of purchase'] {
  compra_produto_id uuid [not null, ref: > compra_produto.id]
  produto_imagem_id uuid [not null, ref: > produto_imagem.id]
}

Table pagamento_pix [headercolor: #E74C3C, note: 'PIX payment details with webhook integration and payment splits'] {
  id uuid [pk]
  compra_id uuid [not null, unique, ref: > compra.id]
  pix_key varchar(255)
  pix_key_type varchar(20)
  qr_code_text text
  qr_code_image_url varchar(500)
  txid varchar(100) [unique, note: 'PIX transaction ID from payment provider']
  end_to_end_id varchar(100) [note: 'PIX end-to-end transaction identifier']
  pix_amount decimal(14,4) [not null]
  pix_status varchar(50) [default: 'pending']
  expires_at timestamp(3)
  paid_at timestamp(3)
  seller_amount decimal(14,4)
  platform_amount decimal(14,4)
  splits jsonb [note: 'Payment split details for marketplace commission']
  last_webhook_type varchar(50)
  last_webhook_payload jsonb [note: 'Last webhook payload from payment provider']
  last_webhook_at timestamp(3)
  webhook_count int [default: 0, note: 'Total webhooks received']
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  
  indexes {
    compra_id [name: 'idx_pagamento_pix_compra_id']
    pix_status [name: 'idx_pagamento_pix_status']
    txid [name: 'idx_pagamento_pix_txid']
    end_to_end_id [name: 'idx_pagamento_pix_end_to_end_id']
  }
}

Table avaliacao_produto [headercolor: #2c3e50, note: 'Product reviews and ratings'] {
  id uuid [pk]
  produto_id uuid [not null, ref: > produto_venda.id]
  usuario_id uuid [not null, ref: > usuario.id]
  nota int [not null, note: 'Rating from 1 to 5 stars']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (produto_id, usuario_id) [unique, name: 'uq_avaliacao_produto']
    produto_id [name: 'idx_avaliacao_produto_produto_id']
    usuario_id [name: 'idx_avaliacao_produto_usuario_id']
  }
  
  Note: 'CHECK (nota BETWEEN 1 AND 5)'
}

Table avaliacao_produto_comentario [headercolor: #2c3e50, note: 'Comments on product reviews'] {
  id uuid [pk]
  avaliacao_produto_id uuid [not null, ref: > avaliacao_produto.id]
  comentario text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table avaliacao_vendedor [headercolor: #2c3e50, note: 'Seller reviews and ratings'] {
  id uuid [pk]
  usuario_vendedor_id uuid [ref: > usuario.id, note: 'User seller being reviewed']
  grupo_vendedor_id uuid [ref: > grupo.id, note: 'Group seller being reviewed']
  comprador_id uuid [not null, ref: > usuario.id, note: 'Buyer leaving review']
  nota int [not null, note: 'Rating from 1 to 5 stars']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_vendedor_id, grupo_vendedor_id, comprador_id) [unique, name: 'uq_avaliacao_vendedor']
    usuario_vendedor_id [name: 'idx_avaliacao_vendedor_usuario_vendedor_id']
    grupo_vendedor_id [name: 'idx_avaliacao_vendedor_grupo_vendedor_id']
    comprador_id [name: 'idx_avaliacao_vendedor_comprador_id']
  }
  
  Note: 'CHECK (nota BETWEEN 1 AND 5)'
}

Table avaliacao_vendedor_comentario [headercolor: #2c3e50, note: 'Comments on seller reviews'] {
  id uuid [pk]
  avaliacao_vendedor_id uuid [not null, ref: > avaliacao_vendedor.id]
  comentario text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table carrinho_item [headercolor: #3498DB, note: 'Persistent shopping cart — one row per (usuario, variant). Survives reloads and re-logins; checkout re-checks stock via the SKIP LOCKED claim in CompraService.createFromCart.'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  produto_unidade_tipo_id uuid [not null, ref: > produto_unidade_tipo.id, note: 'Cascades on variant delete so a cart never points at a removed tipo']
  quantidade int [not null, note: 'Desired pack count; actual stock re-checked at checkout']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id, produto_unidade_tipo_id) [unique, name: 'uq_carrinho_item']
    usuario_id [name: 'idx_carrinho_item_usuario_id']
  }

  Note: 'CHECK (quantidade > 0)'
}

Table notificacao [headercolor: #9b59b6, note: 'Per-user notifications (Phase 11a). ref_tipo/ref_id soft-link the source entity (compra | produto_venda | avaliacao | conversa).'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id, note: 'Recipient']
  tipo varchar(40) [not null, note: 'pedido_pago | pedido_entregue | nova_avaliacao | nova_mensagem ...']
  titulo varchar(160) [not null]
  corpo text
  ref_tipo varchar(40) [note: 'compra | produto_venda | avaliacao | conversa']
  ref_id uuid [note: 'Soft link (no FK)']
  dados jsonb [note: 'Small render/deeplink payload']
  lida boolean [not null, default: false]
  lida_at timestamp(3)
  created_by uuid [ref: > usuario.id, note: 'Actor that triggered it; null for system events']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_id, lida, created_at) [name: 'idx_notificacao_usuario_unread']
  }
}

Table conversa [headercolor: #9b59b6, note: 'Buyer<->seller chat thread (Phase 11b). One thread per compra; compra_id nullable to allow future product-question threads.'] {
  id uuid [pk]
  compra_id uuid [unique, ref: > compra.id, note: 'One thread per order (UNIQUE).']
  usuario_comprador_id uuid [not null, ref: > usuario.id]
  usuario_vendedor_id uuid [not null, ref: > usuario.id]
  last_message_at timestamp(3) [note: 'Bumped by every send for thread ordering']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (usuario_comprador_id, last_message_at) [name: 'idx_conversa_comprador']
    (usuario_vendedor_id, last_message_at) [name: 'idx_conversa_vendedor']
  }
}

Table mensagem [headercolor: #9b59b6, note: 'Single chat message inside a conversa (Phase 11b).'] {
  id uuid [pk]
  conversa_id uuid [not null, ref: > conversa.id]
  remetente_id uuid [not null, ref: > usuario.id, note: 'Must be one of the thread participants']
  corpo text [not null]
  lida boolean [not null, default: false, note: 'Read by the recipient']
  lida_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted boolean [not null, default: false, note: 'Soft-deleted by the sender (only within 15 min of created_at)']
  deleted_at timestamp(3)
  deleted_by uuid [ref: > usuario.id]

  indexes {
    (conversa_id, created_at) [name: 'idx_mensagem_conversa']
  }
}

Table contributor_badge [headercolor: #4A90E2] {
  id uuid [pk]
  badge_name varchar(100) [not null, unique, note: 'First Contribution, 10 Confirmations, Expert Reviewer, etc.']
  badge_description text [not null]
  badge_icon varchar(100) [note: 'Icon identifier or emoji']
  badge_level varchar(20) [not null, note: 'bronze, silver, gold, platinum']
  requirements jsonb [not null, note: 'JSON defining what is needed to earn this badge']
  created_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_badge [headercolor: #4A90E2] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  badge_id uuid [not null, ref: > contributor_badge.id]
  earned_at timestamp [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, badge_id) [unique, name: 'uq_usuario_badge']
    usuario_id [name: 'idx_usuario_badge_usuario']
  }
}

Table device_detail [headercolor: #126E7A] {
  id uuid [pk]
  fingerprint_hash varchar(128)
  MAC_address varchar(17)
  user_agent text
  device_type varchar(50)
  screen_resolution varchar(20)
  screen_color_depth int
  pixel_ratio decimal(3,2)
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
}

Table forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  device_detail_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid
}

Table sessao_detail [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  sessao_id uuid
  device_detail_id uuid
  logout_time timestamp(3)
  two_factor_attempt_id uuid
  login_attempt_id uuid
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  revoked_reason varchar(100)
  suspicious_device_id uuid [ref: > device_detail.id]
}

Table sessao_ip_log [headercolor: #126E7A] {
  id uuid [pk]
  sessao_id uuid [not null, ref: > sessao.id]
  ip_address varchar(45) [not null]
  recorded_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table termos_de_uso [headercolor: #011B4E, note: 'Master table for terms of use document versions'] {
  id uuid [pk]
  text text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  data_limite timestamp(3)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
}

Table usuario_termos_de_uso [headercolor: #011B4E, note: 'Terms of use acceptance records by users'] {
  id uuid [pk]
  termos_de_uso_id uuid [not null, ref: > termos_de_uso.id]
  usuario_id uuid [not null, ref: > usuario.id]
  signed boolean [not null, default: false]
  signed_at timestamp(3)
  revoked boolean [not null, default: false]
  revoked_at timestamp(3)
}

Table politica_de_privacidade [headercolor: #011B4E, note: 'Master table for privacy policy document versions'] {
  id uuid [pk]
  text text [not null]
  created_by uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  data_limite timestamp(3)
  revoked boolean [not null, default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
}

Table usuario_politica_de_privacidade [headercolor: #011B4E, note: 'Privacy policy acceptance records by users'] {
  id uuid [pk]
  politica_de_privacidade_id uuid [not null, ref: > politica_de_privacidade.id]
  usuario_id uuid [not null, ref: > usuario.id]
  signed boolean [not null, default: false]
  signed_at timestamp(3)
  revoked boolean [not null, default: false]
  revoked_at timestamp(3)
}

Table suspicious_activity_log [headercolor: #16a085, note: 'Security threat detection log'] {
  id uuid [pk]
  device_detail_id uuid [ref: > device_detail.id, note: 'Made optional to log IP spoofing from unknown devices']
  sessao_id uuid [ref: > sessao.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  password_reset_attempt_id uuid [ref: > password_reset_attempt.id]
  forbidden_user_activity_log_id uuid [ref: > user_activity_log.id]
  risk_score integer [note: 'Risk severity: 3-10']
  reason varchar(255) [note: 'brute_force_attack, tor_network_access, credential_stuffing, etc.']
  auto_action_taken varchar(100) [note: 'session_revoked, device_blacklisted, account_locked, etc.']
  reviewed_by uuid [ref: > usuario.id, note: 'Admin who reviewed this threat']
  reviewed_at timestamp(3) [note: 'When admin reviewed']
  review_note text [note: 'Admin review notes']
  created_at timestamp(3) [default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (created_at) [name: 'idx_suspicious_activity_created']
    (device_detail_id, created_at) [name: 'idx_suspicious_activity_device_created']
    (risk_score) [name: 'idx_suspicious_activity_risk_score']
    (reason) [name: 'idx_suspicious_activity_reason']
    (reviewed_by, reviewed_at) [name: 'idx_suspicious_activity_reviewed']
    (created_at) [name: 'idx_suspicious_activity_unreviewed', note: 'WHERE reviewed_by IS NULL']
  }
}

Table auto_action_log [headercolor: #16a085, note: 'Dedicated audit log for automated security actions'] {
  id uuid [pk]
  suspicious_activity_log_id uuid [not null, ref: > suspicious_activity_log.id, note: 'Threat that triggered this action']
  action_type varchar(50) [not null, note: 'session_revoked, device_blacklisted, account_locked, rate_limited, etc.']
  action_status varchar(20) [not null, default: 'executed', note: 'executed, failed, or skipped']
  device_detail_id uuid [ref: > device_detail.id, note: 'Made optional for IP spoofing from unknown devices']
  usuario_id uuid [ref: > usuario.id]
  ip_address varchar(45)
  risk_score integer [not null, note: 'Risk score: 3-10']
  threat_reason varchar(255) [not null, note: 'brute_force_attack, session_hijacking_detected, etc.']
  action_result jsonb [not null, default: '{}', note: 'JSON with execution details: sessionRevoked, lockoutUntil, etc.']
  sessao_id uuid [ref: > sessao.id]
  login_attempt_id uuid [ref: > login_attempt.id]
  two_factor_attempt_id uuid [ref: > two_factor_attempt.id]
  password_reset_attempt_id uuid [ref: > password_reset_attempt.id]
  reviewed_by uuid [ref: > usuario.id, note: 'Admin who reviewed this action']
  reviewed_at timestamp(3) [note: 'When admin reviewed']
  review_note text [note: 'Admin review notes']
  executed_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  execution_time_ms integer [note: 'How long action took to execute (ms)']
  error_message text [note: 'Error details if action failed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (suspicious_activity_log_id) [name: 'idx_auto_action_log_suspicious_activity']
    (action_type) [name: 'idx_auto_action_log_action_type']
    (device_detail_id) [name: 'idx_auto_action_log_device']
    (usuario_id) [name: 'idx_auto_action_log_usuario']
    (action_status) [name: 'idx_auto_action_log_action_status']
    (executed_at) [name: 'idx_auto_action_log_executed_at']
    (risk_score) [name: 'idx_auto_action_log_risk_score']
    (action_type, action_status, executed_at) [name: 'idx_auto_action_log_stats']
    (reviewed_by, reviewed_at) [name: 'idx_auto_action_log_reviewed']
    (executed_at) [name: 'idx_auto_action_log_unreviewed', note: 'WHERE reviewed_by IS NULL']
  }
}

Table ip_block [headercolor: #16a085, note: 'Tracks blocked IP addresses with time-based expiry'] {
  id uuid [pk]
  ip_address varchar(45) [not null, note: 'IPv4 or IPv6 address to block']
  blocked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  expires_at timestamp(3) [not null, note: 'When this block expires']
  reason text [not null, note: 'Why this IP was blocked']
  risk_score integer [note: 'Threat severity: 1-10']
  blocked_by uuid [ref: > usuario.id, note: 'Admin who blocked (null = automatic)']
  auto_action_log_id uuid [ref: > auto_action_log.id, note: 'Auto-action that triggered this block']
  unblocked_at timestamp(3) [note: 'When this block was manually removed']
  unblocked_by uuid [ref: > usuario.id, note: 'Admin who unblocked']
  unblock_reason text [note: 'Why this block was removed']
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  updated_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (ip_address, expires_at) [name: 'idx_ip_block_active', note: 'Fast lookup for active blocks']
    (ip_address, blocked_at) [name: 'idx_ip_block_lookup']
    (auto_action_log_id) [name: 'idx_ip_block_auto_action']
  }
}

Table tabela [headercolor: #126E7A] {
  id uuid [pk]
  nome varchar(100) [not null, unique]
}

Table dado_botanico [headercolor: #27ae60, note: 'Metadata for all botanical data tables'] {
  id uuid [pk]
  nome varchar(100) [not null, unique]
}

Table dado_botanico_voto [headercolor: #16a085, note: 'Tracks user votes (upvotes/downvotes) on crowdsourced species data'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  dado_botanico_id uuid [not null, ref: > dado_botanico.id]
  id_no_dado_botanico uuid [not null]
  up_or_down_vote boolean [not null, note: 'true = upvote, false = downvote']
  is_expert boolean [not null, default: false]
  note text [note: 'Optional note explaining the vote or providing additional context']
  voted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, dado_botanico_id, id_no_dado_botanico) [unique, name: 'uq_dado_botanico_voto_item', note: 'Ensures one vote per user per item']
    usuario_id [name: 'idx_dado_botanico_voto_usuario_id']
    (dado_botanico_id, id_no_dado_botanico) [name: 'idx_dado_botanico_voto_tabela_item']
    voted_at [name: 'idx_dado_botanico_voto_voted_at', note: 'DESC order']
  }
}

Table dado_botanico_referencia [headercolor: #16a085, note: 'Links references/citations to botanical data entries'] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  dado_botanico_id uuid [not null, ref: > dado_botanico.id]
  id_no_dado_botanico uuid [not null]
  referencia_id uuid [not null, ref: > referencia.id]
  
  indexes {
    usuario_id [name: 'idx_dado_botanico_referencia_usuario_id']
    (dado_botanico_id, id_no_dado_botanico) [name: 'idx_dado_botanico_referencia_tabela_item']
    referencia_id [name: 'idx_dado_botanico_referencia_referencia_id']
  }
}

Table tabela_modificada [headercolor: #126E7A] {
  id uuid [pk]
  tabela_id uuid [not null, ref: > tabela.id]
  id_na_tabela_modificada uuid
}

Table user_activity_log [headercolor: #16a085] {
  id uuid [pk]
  sessao_detail_id uuid
  usuario_id uuid
  device_detail_id uuid
  ip_address varchar(45) [note: 'IP address where action was performed']
  timestamp timestamp(3) [default: `CURRENT_TIMESTAMP`]
  http_method varchar(10)
  endpoint varchar(255)
  status_code int
  tabela_modificada_id uuid [ref: > tabela_modificada.id]
  usuario_termos_de_uso_id uuid [ref: > usuario_termos_de_uso.id]
  usuario_politica_de_privacidade_id uuid [ref: > usuario_politica_de_privacidade.id]
}

Table usuario_nome [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  nome varchar(255) [not null]
}

Table login_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  device_detail_id uuid
  email varchar(255)
  success boolean [not null]
  attempt_time timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
}


Table usuario_lockout [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  locked_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  locked_until timestamp(3) [not null]
  reason varchar(255) [note: 'Why the account was locked']
  device_detail_id uuid
  locked_by uuid [ref: > usuario.id]
  unlocked_at timestamp(3)
  unlocked_by uuid [ref: > usuario.id]
}

Table usuario_trusted_device [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null, ref: > usuario.id]
  device_detail_id uuid [not null, ref: > device_detail.id]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  trusted boolean [not null, default: true]
  trusted_by uuid [ref: > usuario.id]
  untrusted_at timestamp(3)
  untrusted_by uuid [ref: > usuario.id]
}

Table usuario_forbidden_device [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  device_detail_id uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  forbidden_by uuid
  unforbidden boolean [not null, default: false]
  unforbidden_at timestamp(3)
  unforbidden_by uuid
}

Table two_factor_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  device_detail_id uuid
  attempt_type varchar(30) [not null]
  method varchar(20)
  success boolean [not null]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  failure_reason varchar(255)
}

Table two_factor_email_otp [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  code_hash varchar(255) [not null]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table two_factor_recovery [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token_hash varchar(255) [not null]
  status varchar(20) [not null, default: 'pending']
  expires_at timestamp(3) [not null]
  completed_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  
  indexes {
    (usuario_id, status) [name: 'idx_two_factor_recovery_usuario_status']
  }
}

Table usuario_two_factor_mobile_enabled [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  enabled boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfme_usuario_id']
  }
}

Table usuario_two_factor_mobile_required [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  required boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfmr_usuario_id']
  }
}

Table usuario_two_factor_email_enabled [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  enabled boolean [not null]
  activated_by uuid
  activated_at timestamp(3)
  cancelled_by uuid
  cancelled_at timestamp(3)

  indexes {
    (usuario_id, activated_at) [name: 'idx_utfee_usuario_id']
  }
}

Table password_reset_token [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid [not null]
  token varchar(128) [not null, unique]
  expires_at timestamp(3) [not null]
  used_at timestamp(3)
  revoked boolean [default: false]
  revoked_by uuid [ref: > usuario.id]
  revoked_at timestamp(3)
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table password_reset_attempt [headercolor: #126E7A] {
  id uuid [pk]
  usuario_id uuid
  email varchar(100) [not null]
  success boolean [not null]
  ip_address varchar(45)
  failure_reason varchar(255)
  attempted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  device_detail_asking_id uuid [ref: > device_detail.id]
  device_detail_confirmation_id uuid [ref: > device_detail.id]
}

Table usuario_password [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  senha_hash varchar(128) [not null]
  device_detail_id uuid
  created_by uuid [not null]
  is_one_time boolean [not null, default: false]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_endereco [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  endereco_id uuid [not null]
  modified_by uuid [not null]
  modification_type varchar(20) [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
}

Table usuario_imagem [headercolor: #000000] {
  usuario_id uuid [not null]
  imagem_id uuid [not null]
  modified_by uuid [not null]
  timestamp timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  on_display boolean [default: false]
}

Table usuario_funcionalidade_acesso [headercolor: #4B82B0] {
  id uuid [pk]
  usuario_id uuid [not null]
  funcionalidade_id uuid [not null]
  acesso_id uuid [not null]
  granted_by uuid [not null]
  granted_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]
  deleted_by uuid
  deleted_at timestamp(3)
}

// =============================================================================
// SOCIAL GRAPH (follow + block)
// =============================================================================
// usuario_follow: one-way follow. Mutual follow = friendship for visibility.
// usuario_block: blocker hides their content from blocked. Overrides everything.
// =============================================================================

Table usuario_follow [headercolor: #4B82B0, note: 'One-way follow relationships. Mutual = friendship for visibility purposes.'] {
  id uuid [pk]
  follower_id uuid [not null, ref: > usuario.id]
  followed_id uuid [not null, ref: > usuario.id]
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (follower_id, followed_id) [unique, name: 'uq_usuario_follow']
    follower_id [name: 'idx_usuario_follow_follower']
    followed_id [name: 'idx_usuario_follow_followed']
  }
}

Table usuario_block [headercolor: #4B82B0, note: 'User blocks. blocker_id has hidden their content from blocked_id.'] {
  id uuid [pk]
  blocker_id uuid [not null, ref: > usuario.id]
  blocked_id uuid [not null, ref: > usuario.id]
  reason text
  created_at timestamp(3) [not null, default: `CURRENT_TIMESTAMP`]

  indexes {
    (blocker_id, blocked_id) [unique, name: 'uq_usuario_block']
    blocker_id [name: 'idx_usuario_block_blocker']
    blocked_id [name: 'idx_usuario_block_blocked']
  }
}

Ref: usuario_is_vendedor.usuario_id > usuario.id
Ref: usuario_is_vendedor.created_by > usuario.id
Ref: sessao.usuario_id > usuario.id
Ref: usuario_commission.usuario_id > usuario.id
Ref: usuario_commission.created_by > usuario.id
Ref: imagem.uploaded_by > usuario.id
Ref: endereco.created_by > usuario.id
Ref: sessao_detail.usuario_id > usuario.id
Ref: sessao_detail.sessao_id > sessao.id
Ref: sessao_detail.device_detail_id > device_detail.id
Ref: sessao_detail.two_factor_attempt_id > two_factor_attempt.id
Ref: sessao_detail.login_attempt_id > login_attempt.id
Ref: user_activity_log.sessao_detail_id > sessao_detail.id
Ref: user_activity_log.usuario_id > usuario.id
Ref: user_activity_log.device_detail_id > device_detail.id
Ref: usuario_nome.usuario_id > usuario.id
Ref: login_attempt.usuario_id > usuario.id
Ref: login_attempt.device_detail_id > device_detail.id
Ref: usuario_lockout.usuario_id > usuario.id
Ref: usuario_lockout.device_detail_id > device_detail.id
Ref: usuario_forbidden_device.usuario_id > usuario.id
Ref: usuario_forbidden_device.device_detail_id > device_detail.id
Ref: usuario_forbidden_device.forbidden_by > usuario.id
Ref: usuario_forbidden_device.unforbidden_by > usuario.id
Ref: forbidden_device.device_detail_id > device_detail.id
Ref: forbidden_device.forbidden_by > usuario.id
Ref: forbidden_device.unforbidden_by > usuario.id
Ref: two_factor_attempt.usuario_id > usuario.id
Ref: two_factor_attempt.device_detail_id > device_detail.id
Ref: two_factor_email_otp.usuario_id > usuario.id
Ref: two_factor_recovery.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_enabled.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_enabled.activated_by > usuario.id
Ref: usuario_two_factor_mobile_enabled.cancelled_by > usuario.id
Ref: usuario_two_factor_mobile_required.usuario_id > usuario.id
Ref: usuario_two_factor_mobile_required.activated_by > usuario.id
Ref: usuario_two_factor_mobile_required.cancelled_by > usuario.id
Ref: usuario_two_factor_email_enabled.usuario_id > usuario.id
Ref: usuario_two_factor_email_enabled.activated_by > usuario.id
Ref: usuario_two_factor_email_enabled.cancelled_by > usuario.id
Ref: password_reset_token.usuario_id > usuario.id
Ref: password_reset_attempt.usuario_id > usuario.id
Ref: usuario_password.usuario_id > usuario.id
Ref: usuario_password.device_detail_id > device_detail.id
Ref: usuario_password.created_by > usuario.id
Ref: usuario_endereco.usuario_id > usuario.id
Ref: usuario_endereco.endereco_id > endereco.id
Ref: usuario_endereco.modified_by > usuario.id
Ref: usuario_imagem.usuario_id > usuario.id
Ref: usuario_imagem.imagem_id > imagem.id
Ref: usuario_imagem.modified_by > usuario.id
Ref: "usuario_funcionalidade_acesso"."usuario_id" > "usuario"."id"
Ref: "usuario_funcionalidade_acesso"."funcionalidade_id" > "funcionalidade"."id" [color: #e84393]
Ref: "usuario_funcionalidade_acesso"."acesso_id" > "acesso"."id" [color: #e84393]
Ref: "usuario_funcionalidade_acesso"."granted_by" > "usuario"."id"
Ref: "usuario_funcionalidade_acesso"."deleted_by" > "usuario"."id"
