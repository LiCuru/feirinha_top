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
    deleted_at TIMESTAMP(3),
    two_factor_secret VARCHAR(64),
    two_factor_backup_codes TEXT,
    two_factor_used_backup_codes TEXT,
    two_factor_recovery_token VARCHAR(64),
    two_factor_recovery_expires TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON COLUMN usuario.username_slug IS 'URL-safe username slug: lowercase letters, numbers, and hyphens only. Min length 2 characters.';

-- usuario_social_profile
CREATE TABLE usuario_social_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    social_profile VARCHAR(255) NOT NULL,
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
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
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

-- funcionalidade
CREATE TABLE funcionalidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    funcionalidade VARCHAR(100) NOT NULL UNIQUE
);

-- acesso
CREATE TABLE acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    acesso VARCHAR(50) NOT NULL UNIQUE
);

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

-- especie
CREATE TABLE especie (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_cientifico VARCHAR(255),
    genero VARCHAR(100),
    familia VARCHAR(100),
    variedade VARCHAR(255),
    especie_crioula BOOLEAN DEFAULT FALSE
);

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
    referencia_id UUID
);

-- especie_propriedade_medicinal (crowdsourced data with voting)
CREATE TABLE especie_propriedade_medicinal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    propriedade_medicinal_id UUID NOT NULL,
    referencia_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

-- propriedade_agroecologica
CREATE TABLE propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    descricao TEXT,
    referencia_id UUID
);

-- especie_propriedade_agroecologica (crowdsourced data with voting)
CREATE TABLE especie_propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    propriedade_agroecologica_id UUID NOT NULL,
    referencia_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

-- especie_mes_plantio (crowdsourced data with voting)
CREATE TABLE especie_mes_plantio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    referencia_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

COMMENT ON COLUMN especie_mes_plantio.mes IS 'Month number 1-12 (1=January, 12=December)';

-- especie_mes_floracao (crowdsourced data with voting)
CREATE TABLE especie_mes_floracao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    referencia_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

COMMENT ON COLUMN especie_mes_floracao.mes IS 'Month number 1-12 (1=January, 12=December)';

-- especie_mes_frutificacao (crowdsourced data with voting)
CREATE TABLE especie_mes_frutificacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    referencia_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

COMMENT ON COLUMN especie_mes_frutificacao.mes IS 'Month number 1-12 (1=January, 12=December)';

-- especie_dias_plantio_colheita (crowdsourced data with voting)
CREATE TABLE especie_dias_plantio_colheita (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    dias_min INTEGER,
    dias_max INTEGER,
    referencia_id UUID,
    parte_da_planta_id UUID,
    
    -- Crowdsourcing metadata
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

-- =============================================================================
-- DATA QUALITY & CROWDSOURCING SYSTEM
-- =============================================================================

-- Track data sources and quality for species information
CREATE TABLE especie_data_source (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID,
    data_type VARCHAR(50) NOT NULL,
    
    -- For unknown species identification
    plant_name_provided VARCHAR(255),
    
    -- Contributor information
    submitted_by UUID NOT NULL,
    referencia_id UUID,
    
    -- Precise geographic location (for IP-based proximity matching)
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    
    -- Optional botanical climate classification
    climate_zone VARCHAR(50),
    
    -- Temporal context
    observation_year INTEGER,
    observation_month INTEGER CHECK (observation_month BETWEEN 1 AND 12),
    
    -- The actual data (stored as JSONB for flexibility)
    data_value JSONB NOT NULL,
    
    -- Quality metrics
    confidence_level INTEGER DEFAULT 1 CHECK (confidence_level BETWEEN 1 AND 5),
    verification_status VARCHAR(20) DEFAULT 'pending',
    verified_by UUID,
    verified_at TIMESTAMP(3),
    
    -- Community feedback counters
    confirmations_count INTEGER DEFAULT 0,
    flags_count INTEGER DEFAULT 0,
    
    -- Notes and additional context
    notes TEXT,
    
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CHECK (especie_id IS NOT NULL OR plant_name_provided IS NOT NULL)
);

COMMENT ON TABLE especie_data_source IS 'Tracks all data submissions for species with quality control metadata and geographic precision';
COMMENT ON COLUMN especie_data_source.especie_id IS 'Species ID - nullable to allow submissions when user does not know scientific name. NULL indicates plant needs identification by community';
COMMENT ON COLUMN especie_data_source.plant_name_provided IS 'Common/local name when user does not know scientific name. Required when especie_id is NULL';
COMMENT ON COLUMN especie_data_source.data_type IS 'Type of data: planting_month, flowering_month, fruiting_month, days_to_harvest, medicinal_property, agroecological_property, etc.';
COMMENT ON COLUMN especie_data_source.city IS 'City where observation was made - enables IP-based proximity matching';
COMMENT ON COLUMN especie_data_source.state IS 'State/province for regional aggregation';
COMMENT ON COLUMN especie_data_source.latitude IS 'Precise latitude for distance calculations';
COMMENT ON COLUMN especie_data_source.longitude IS 'Precise longitude for distance calculations';
COMMENT ON COLUMN especie_data_source.climate_zone IS 'Optional Köppen climate classification (tropical, subtropical, etc.)';
COMMENT ON COLUMN especie_data_source.verification_status IS 'pending, community_validated, expert_verified, rejected';
COMMENT ON COLUMN especie_data_source.data_value IS 'Flexible JSONB field to store various data types: months array, date ranges, numeric values, etc.';

-- Track user contributions and reputation for botanical data
CREATE TABLE usuario_contributor_stats (
    usuario_id UUID PRIMARY KEY,
    
    -- Contribution counts
    total_submissions INTEGER DEFAULT 0,
    verified_submissions INTEGER DEFAULT 0,
    flagged_submissions INTEGER DEFAULT 0,
    expert_reviews_performed INTEGER DEFAULT 0,
    
    -- Quality score (0-1000+)
    reputation_score INTEGER DEFAULT 0,
    
    -- Specializations and expertise
    expertise_areas TEXT[],
    is_verified_expert BOOLEAN DEFAULT FALSE,
    expert_verified_by UUID,
    expert_verified_at TIMESTAMP(3),
    expert_credentials TEXT,
    
    -- Activity tracking
    first_contribution_at TIMESTAMP(3),
    last_contribution_at TIMESTAMP(3),
    
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE usuario_contributor_stats IS 'Reputation system for contributors of botanical data';
COMMENT ON COLUMN usuario_contributor_stats.reputation_score IS 'Calculated score: 0-50 (New), 51-200 (Trusted), 201-500 (Established), 501+ (Expert)';
COMMENT ON COLUMN usuario_contributor_stats.expertise_areas IS 'Array of specializations: climate zones, plant families, regions, etc.';

-- Track confirmations from other users (peer validation)
CREATE TABLE especie_data_confirmation (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_data_source_id UUID NOT NULL,
    confirmed_by UUID NOT NULL,
    confirmation_type VARCHAR(30) NOT NULL,
    notes TEXT,
    
    -- Geographic context of confirmer
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(especie_data_source_id, confirmed_by)
);

COMMENT ON TABLE especie_data_confirmation IS 'Community validation of species data submissions with geographic context';
COMMENT ON COLUMN especie_data_confirmation.confirmation_type IS 'personal_experience, literature_match, expert_review, field_observation';
COMMENT ON COLUMN especie_data_confirmation.city IS 'City where confirmer is located - shows geographic diversity of validation';

-- Track flags and disputes
CREATE TABLE especie_data_flag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_data_source_id UUID NOT NULL,
    flagged_by UUID NOT NULL,
    flag_reason VARCHAR(50) NOT NULL,
    description TEXT,
    
    -- Geographic context of flagger (important for regional disputes)
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    
    resolved BOOLEAN DEFAULT FALSE,
    resolved_by UUID,
    resolution_notes TEXT,
    resolved_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE especie_data_flag IS 'Quality control flags for disputed or inaccurate data with geographic context';
COMMENT ON COLUMN especie_data_flag.flag_reason IS 'inaccurate, wrong_climate, needs_reference, duplicate, outdated, incomplete, spam, wrong_region';
COMMENT ON COLUMN especie_data_flag.city IS 'City where flagger is located - helps understand regional data disputes';

-- Track edit history for transparency
CREATE TABLE especie_data_edit_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_data_source_id UUID NOT NULL,
    edited_by UUID NOT NULL,
    field_changed VARCHAR(50) NOT NULL,
    old_value JSONB,
    new_value JSONB,
    edit_reason TEXT,
    
    -- Geographic context of editor
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE especie_data_edit_history IS 'Full audit trail of all changes to species data with editor location';
COMMENT ON COLUMN especie_data_edit_history.city IS 'City where editor is located - provides context for regional data updates';

-- Track discussion/comments on data entries
CREATE TABLE especie_data_discussion (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_data_source_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    comment_text TEXT NOT NULL,
    parent_comment_id UUID,
    helpful_votes INTEGER DEFAULT 0,
    
    -- Geographic context of commenter
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE especie_data_discussion IS 'Discussion threads for collaborative data refinement with commenter location';
COMMENT ON COLUMN especie_data_discussion.city IS 'City where commenter is located - shows diversity of regional perspectives';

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
    tabela_modificada_id UUID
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

ALTER TABLE propriedade_medicinal
ADD CONSTRAINT fk_propriedade_medicinal_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_propriedade_id
    FOREIGN KEY (propriedade_medicinal_id)
    REFERENCES propriedade_medicinal(id)
    ON DELETE CASCADE;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_propriedade_medicinal
ADD CONSTRAINT fk_especie_propriedade_medicinal_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE propriedade_agroecologica
ADD CONSTRAINT fk_propriedade_agroecologica_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_propriedade_id
    FOREIGN KEY (propriedade_agroecologica_id)
    REFERENCES propriedade_agroecologica(id)
    ON DELETE CASCADE;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_propriedade_agroecologica
ADD CONSTRAINT fk_especie_propriedade_agroecologica_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_plantio
ADD CONSTRAINT fk_especie_mes_plantio_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_plantio
ADD CONSTRAINT fk_especie_mes_plantio_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_mes_plantio
ADD CONSTRAINT fk_especie_mes_plantio_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_floracao
ADD CONSTRAINT fk_especie_mes_floracao_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_floracao
ADD CONSTRAINT fk_especie_mes_floracao_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_mes_floracao
ADD CONSTRAINT fk_especie_mes_floracao_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_frutificacao
ADD CONSTRAINT fk_especie_mes_frutificacao_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_mes_frutificacao
ADD CONSTRAINT fk_especie_mes_frutificacao_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_mes_frutificacao
ADD CONSTRAINT fk_especie_mes_frutificacao_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_parte_da_planta_id
    FOREIGN KEY (parte_da_planta_id)
    REFERENCES parte_da_planta(id)
    ON DELETE SET NULL;

-- Data Quality System Foreign Keys
ALTER TABLE especie_data_source
ADD CONSTRAINT fk_especie_data_source_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_source
ADD CONSTRAINT fk_especie_data_source_submitted_by
    FOREIGN KEY (submitted_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_source
ADD CONSTRAINT fk_especie_data_source_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_data_source
ADD CONSTRAINT fk_especie_data_source_verified_by
    FOREIGN KEY (verified_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_contributor_stats
ADD CONSTRAINT fk_usuario_contributor_stats_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_contributor_stats
ADD CONSTRAINT fk_usuario_contributor_stats_expert_verified_by
    FOREIGN KEY (expert_verified_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE especie_data_confirmation
ADD CONSTRAINT fk_especie_data_confirmation_especie_data_source_id
    FOREIGN KEY (especie_data_source_id)
    REFERENCES especie_data_source(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_confirmation
ADD CONSTRAINT fk_especie_data_confirmation_confirmed_by
    FOREIGN KEY (confirmed_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_flag
ADD CONSTRAINT fk_especie_data_flag_especie_data_source_id
    FOREIGN KEY (especie_data_source_id)
    REFERENCES especie_data_source(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_flag
ADD CONSTRAINT fk_especie_data_flag_flagged_by
    FOREIGN KEY (flagged_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_flag
ADD CONSTRAINT fk_especie_data_flag_resolved_by
    FOREIGN KEY (resolved_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE especie_data_edit_history
ADD CONSTRAINT fk_especie_data_edit_history_especie_data_source_id
    FOREIGN KEY (especie_data_source_id)
    REFERENCES especie_data_source(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_edit_history
ADD CONSTRAINT fk_especie_data_edit_history_edited_by
    FOREIGN KEY (edited_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_discussion
ADD CONSTRAINT fk_especie_data_discussion_especie_data_source_id
    FOREIGN KEY (especie_data_source_id)
    REFERENCES especie_data_source(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_discussion
ADD CONSTRAINT fk_especie_data_discussion_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE especie_data_discussion
ADD CONSTRAINT fk_especie_data_discussion_parent_comment_id
    FOREIGN KEY (parent_comment_id)
    REFERENCES especie_data_discussion(id)
    ON DELETE CASCADE;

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

-- Data Quality System indexes
CREATE INDEX IF NOT EXISTS idx_especie_data_source_especie_id ON especie_data_source(especie_id) WHERE especie_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_data_source_data_type ON especie_data_source(data_type);
CREATE INDEX IF NOT EXISTS idx_especie_data_source_verification_status ON especie_data_source(verification_status);
CREATE INDEX IF NOT EXISTS idx_especie_data_source_submitted_by ON especie_data_source(submitted_by);
CREATE INDEX IF NOT EXISTS idx_especie_data_source_especie_type ON especie_data_source(especie_id, data_type, verification_status) WHERE especie_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_data_source_unidentified ON especie_data_source(plant_name_provided, created_at) WHERE especie_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_especie_data_source_climate ON especie_data_source(climate_zone) WHERE climate_zone IS NOT NULL;

-- Geographic proximity indexes for IP-based matching
CREATE INDEX IF NOT EXISTS idx_especie_data_source_city ON especie_data_source(city, state) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_data_source_state ON especie_data_source(state, country);
CREATE INDEX IF NOT EXISTS idx_especie_data_source_location ON especie_data_source(city, state, country) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_especie_data_source_coordinates ON especie_data_source(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_usuario_contributor_stats_reputation ON usuario_contributor_stats(reputation_score DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_contributor_stats_expert ON usuario_contributor_stats(is_verified_expert) WHERE is_verified_expert = TRUE;

CREATE INDEX IF NOT EXISTS idx_especie_data_confirmation_source ON especie_data_confirmation(especie_data_source_id);
CREATE INDEX IF NOT EXISTS idx_especie_data_confirmation_user ON especie_data_confirmation(confirmed_by);

CREATE INDEX IF NOT EXISTS idx_especie_data_flag_source ON especie_data_flag(especie_data_source_id);
CREATE INDEX IF NOT EXISTS idx_especie_data_flag_resolved ON especie_data_flag(resolved) WHERE resolved = FALSE;

CREATE INDEX IF NOT EXISTS idx_especie_data_edit_history_source ON especie_data_edit_history(especie_data_source_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_especie_data_discussion_source ON especie_data_discussion(especie_data_source_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_especie_data_discussion_parent ON especie_data_discussion(parent_comment_id) WHERE parent_comment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_usuario_badge_usuario ON usuario_badge(usuario_id);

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
    ('read'),
    ('write'),
    ('edit'),
    ('delete'),
    ('manage')
ON CONFLICT (acesso) DO NOTHING;

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('admin'),
    ('usuarios'),
    ('imagens'),
    ('enderecos'),
    ('moderacao'),
    ('sessoes'),
    ('seguranca'),
    ('especies')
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
    ('imagem'),
    ('endereco'),
    ('especie'),
    ('parte_da_planta'),
    ('referencia'),
    ('propriedade_medicinal'),
    ('especie_propriedade_medicinal'),
    ('propriedade_agroecologica'),
    ('especie_propriedade_agroecologica'),
    ('especie_mes_plantio'),
    ('especie_mes_floracao'),
    ('especie_mes_frutificacao'),
    ('especie_dias_plantio_colheita'),
    ('especie_data_source'),
    ('usuario_contributor_stats'),
    ('especie_data_confirmation'),
    ('especie_data_flag'),
    ('especie_data_edit_history'),
    ('especie_data_discussion'),
    ('contributor_badge'),
    ('usuario_badge'),
    ('funcionalidade'),
    ('acesso'),
    ('tabela'),
    ('tabela_modificada'),
    ('user_activity_log')
ON CONFLICT (nome) DO NOTHING;

