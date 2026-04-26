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

-- tag
CREATE TABLE tag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    banned BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL,
    banned_by UUID,
    banned_at TIMESTAMP(3)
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

-- grupo_commission
CREATE TABLE grupo_commission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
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

-- flag_reason
CREATE TABLE flag_reason (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reason VARCHAR(255) NOT NULL
);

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

-- item_tipo
CREATE TABLE item_tipo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(100) NOT NULL UNIQUE,
    modified_by UUID NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL
);

-- item_categoria
CREATE TABLE item_categoria (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    categoria VARCHAR(100) NOT NULL UNIQUE,
    item_id UUID,
    modified_by UUID NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL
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

-- mes
CREATE TABLE mes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mes VARCHAR(20) NOT NULL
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

-- especie_propriedade_medicinal
CREATE TABLE especie_propriedade_medicinal (
    especie_id UUID NOT NULL,
    propriedade_medicinal_id UUID NOT NULL,
    referencia_id UUID
);

-- propriedade_agroecologica
CREATE TABLE propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    descricao TEXT,
    referencia_id UUID
);

-- especie_propriedade_agroecologica
CREATE TABLE especie_propriedade_agroecologica (
    especie_id UUID NOT NULL,
    propriedade_agroecologica_id UUID NOT NULL,
    referencia_id UUID
);

-- especie_meses_plantio
CREATE TABLE especie_meses_plantio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes_id UUID NOT NULL,
    referencia_id UUID
);

-- especie_meses_floracao
CREATE TABLE especie_meses_floracao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes_id UUID NOT NULL,
    referencia_id UUID
);

-- especie_meses_frutificacao
CREATE TABLE especie_meses_frutificacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    mes_id UUID NOT NULL,
    referencia_id UUID
);

-- especie_dias_plantio_colheita
CREATE TABLE especie_dias_plantio_colheita (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    dias_min INTEGER,
    dias_max INTEGER,
    referencia_id UUID
);

-- item
CREATE TABLE item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_produtor_id UUID,
    grupo_produtor_id UUID,
    tipo_id UUID NOT NULL,
    especie_id UUID,
    certificado BOOLEAN,
    ingrediente_nao_organico BOOLEAN,
    validade_estimada_dias INTEGER,
    modified_by UUID NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN DEFAULT FALSE
);

-- item_nome
CREATE TABLE item_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    named_by UUID NOT NULL,
    named_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- item_descricao
CREATE TABLE item_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    described_by UUID NOT NULL,
    described_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- item_imagem
CREATE TABLE item_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    linked_by UUID NOT NULL,
    linked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE
);

-- post_unidade
CREATE TABLE post_unidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unidade VARCHAR(50) NOT NULL
);

-- post
CREATE TABLE post (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL,
    grupo_vendedor_id UUID,
    usuario_vendedor_id UUID,
    grupo_fornecedor_id UUID,
    usuario_fornecedor_id UUID,
    quantidade INTEGER DEFAULT 0,
    unidade_id UUID,
    fabricado_em DATE,
    validade_ate DATE,
    lote VARCHAR(50),
    a_venda BOOLEAN DEFAULT TRUE,
    reprovado BOOLEAN DEFAULT FALSE,
    flagged BOOLEAN DEFAULT FALSE,
    flag_reason_id UUID,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_nome
CREATE TABLE usuario_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nome VARCHAR(255) NOT NULL
);

-- grupo_nome
CREATE TABLE grupo_nome (
    grupo_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- grupo_descricao
CREATE TABLE grupo_descricao (
    grupo_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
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

-- post_descricao
CREATE TABLE post_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    described_by UUID NOT NULL,
    described_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- post_nome
CREATE TABLE post_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    named_by UUID NOT NULL,
    named_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- post_preco_venda
CREATE TABLE post_preco_venda (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    preco_unitario DECIMAL(14,4) NOT NULL,
    priced_by UUID NOT NULL,
    priced_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- post_preco_compra
CREATE TABLE post_preco_compra (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    preco_unitario DECIMAL(14,4) NOT NULL,
    priced_by UUID NOT NULL,
    priced_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- post_tag
CREATE TABLE post_tag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    tagged_by UUID NOT NULL,
    tagged_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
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

-- grupo_endereco
CREATE TABLE grupo_endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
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

-- post_imagem
CREATE TABLE post_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT FALSE
);

-- grupo_imagem
CREATE TABLE grupo_imagem (
    grupo_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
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
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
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

-- grupo_ou_usuario_fornece
CREATE TABLE grupo_ou_usuario_fornece (
    grupo_vendedor_id UUID NOT NULL,
    grupo_fornecedor_id UUID,
    usuario_fornecedor_id UUID,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- compra
CREATE TABLE compra (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_comprador_id UUID,
    grupo_comprador_id UUID,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    endereco_id UUID,
    status VARCHAR(50) DEFAULT 'pending',
    payment_method VARCHAR(50),
    total_amount DECIMAL(14,4),
    paid_at TIMESTAMP(3),
    cancelled_at TIMESTAMP(3),
    cancelled_by UUID,
    separado_por UUID,
    separado_at TIMESTAMP(3),
    conferido_por UUID,
    conferido_at TIMESTAMP(3),
    entregue_por UUID
);

-- compra_item
CREATE TABLE compra_item (
    compra_id UUID NOT NULL,
    post_id UUID NOT NULL,
    item_id UUID NOT NULL,
    quantidade INTEGER NOT NULL,
    preco_unitario DECIMAL(14,4) NOT NULL,
    unidade_snapshot VARCHAR(50)
);

-- pagamento_pix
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

ALTER TABLE tag
ADD CONSTRAINT fk_tag_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE tag
ADD CONSTRAINT fk_tag_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo
ADD CONSTRAINT fk_grupo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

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

ALTER TABLE item_tipo
ADD CONSTRAINT fk_item_tipo_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item_categoria
ADD CONSTRAINT fk_item_categoria_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE item_categoria
ADD CONSTRAINT fk_item_categoria_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item
ADD CONSTRAINT fk_item_usuario_produtor_id
    FOREIGN KEY (usuario_produtor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item
ADD CONSTRAINT fk_item_grupo_produtor_id
    FOREIGN KEY (grupo_produtor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE item
ADD CONSTRAINT fk_item_tipo_id
    FOREIGN KEY (tipo_id)
    REFERENCES item_tipo(id)
    ON DELETE CASCADE;

ALTER TABLE item
ADD CONSTRAINT fk_item_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE item
ADD CONSTRAINT fk_item_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item_nome
ADD CONSTRAINT fk_item_nome_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE item_nome
ADD CONSTRAINT fk_item_nome_named_by
    FOREIGN KEY (named_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item_descricao
ADD CONSTRAINT fk_item_descricao_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE item_descricao
ADD CONSTRAINT fk_item_descricao_described_by
    FOREIGN KEY (described_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE item_imagem
ADD CONSTRAINT fk_item_imagem_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE item_imagem
ADD CONSTRAINT fk_item_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE item_imagem
ADD CONSTRAINT fk_item_imagem_linked_by
    FOREIGN KEY (linked_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_usuario_fornecedor_id
    FOREIGN KEY (usuario_fornecedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_grupo_fornecedor_id
    FOREIGN KEY (grupo_fornecedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_flag_reason_id
    FOREIGN KEY (flag_reason_id)
    REFERENCES flag_reason(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post
ADD CONSTRAINT fk_post_unidade_id
    FOREIGN KEY (unidade_id)
    REFERENCES post_unidade(id)
    ON DELETE CASCADE;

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

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_descricao
ADD CONSTRAINT fk_grupo_descricao_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_descricao
ADD CONSTRAINT fk_grupo_descricao_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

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

ALTER TABLE post_descricao
ADD CONSTRAINT fk_post_descricao_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_descricao
ADD CONSTRAINT fk_post_descricao_described_by
    FOREIGN KEY (described_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post_nome
ADD CONSTRAINT fk_post_nome_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_nome
ADD CONSTRAINT fk_post_nome_named_by
    FOREIGN KEY (named_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post_preco_venda
ADD CONSTRAINT fk_post_preco_venda_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_preco_venda
ADD CONSTRAINT fk_post_preco_venda_priced_by
    FOREIGN KEY (priced_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE post_preco_compra
ADD CONSTRAINT fk_post_preco_compra_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_preco_compra
ADD CONSTRAINT fk_post_preco_compra_priced_by
    FOREIGN KEY (priced_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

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

ALTER TABLE especie_meses_plantio
ADD CONSTRAINT fk_especie_meses_plantio_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_plantio
ADD CONSTRAINT fk_especie_meses_plantio_mes_id
    FOREIGN KEY (mes_id)
    REFERENCES mes(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_plantio
ADD CONSTRAINT fk_especie_meses_plantio_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_meses_floracao
ADD CONSTRAINT fk_especie_meses_floracao_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_floracao
ADD CONSTRAINT fk_especie_meses_floracao_mes_id
    FOREIGN KEY (mes_id)
    REFERENCES mes(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_floracao
ADD CONSTRAINT fk_especie_meses_floracao_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

ALTER TABLE especie_meses_frutificacao
ADD CONSTRAINT fk_especie_meses_frutificacao_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_frutificacao
ADD CONSTRAINT fk_especie_meses_frutificacao_mes_id
    FOREIGN KEY (mes_id)
    REFERENCES mes(id)
    ON DELETE CASCADE;

ALTER TABLE especie_meses_frutificacao
ADD CONSTRAINT fk_especie_meses_frutificacao_referencia_id
    FOREIGN KEY (referencia_id)
    REFERENCES referencia(id)
    ON DELETE SET NULL;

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

ALTER TABLE post_tag
ADD CONSTRAINT fk_post_tag_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_tag
ADD CONSTRAINT fk_post_tag_tag_id
    FOREIGN KEY (tag_id)
    REFERENCES tag(id)
    ON DELETE CASCADE;

ALTER TABLE post_tag
ADD CONSTRAINT fk_post_tag_tagged_by
    FOREIGN KEY (tagged_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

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
ADD CONSTRAINT fk_grupo_endereco_modified_by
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

ALTER TABLE post_imagem
ADD CONSTRAINT fk_post_imagem_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE post_imagem
ADD CONSTRAINT fk_post_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE post_imagem
ADD CONSTRAINT fk_post_imagem_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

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
ADD CONSTRAINT fk_grupo_imagem_modified_by
    FOREIGN KEY (modified_by)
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
ADD CONSTRAINT fk_compra_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_cancelled_by
    FOREIGN KEY (cancelled_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_separado_por
    FOREIGN KEY (separado_por)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_conferido_por
    FOREIGN KEY (conferido_por)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_entregue_por
    FOREIGN KEY (entregue_por)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra_item
ADD CONSTRAINT fk_compra_item_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_item
ADD CONSTRAINT fk_compra_item_post_id
    FOREIGN KEY (post_id)
    REFERENCES post(id)
    ON DELETE CASCADE;

ALTER TABLE compra_item
ADD CONSTRAINT fk_compra_item_item_id
    FOREIGN KEY (item_id)
    REFERENCES item(id)
    ON DELETE CASCADE;

ALTER TABLE pagamento_pix
ADD CONSTRAINT fk_pagamento_pix_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;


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
    ('grupos'),
    ('posts'),
    ('itens'),
    ('compras'),
    ('imagens'),
    ('tags'),
    ('enderecos'),
    ('moderacao'),
    ('sessoes'),
    ('seguranca')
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
    ('grupo'),
    ('grupo_nome'),
    ('grupo_descricao'),
    ('grupo_commission'),
    ('grupo_endereco'),
    ('grupo_imagem'),
    ('grupo_usuario_funcionalidade_acesso'),
    ('grupo_ou_usuario_fornece'),
    ('item'),
    ('item_tipo'),
    ('item_categoria'),
    ('item_nome'),
    ('item_descricao'),
    ('item_imagem'),
    ('especie'),
    ('mes'),
    ('referencia'),
    ('especie_meses_plantio'),
    ('especie_meses_floracao'),
    ('especie_meses_frutificacao'),
    ('especie_dias_plantio_colheita'),
    ('propriedade_medicinal'),
    ('especie_propriedade_medicinal'),
    ('propriedade_agroecologica'),
    ('especie_propriedade_agroecologica'),
    ('post'),
    ('post_unidade'),
    ('post_nome'),
    ('post_descricao'),
    ('post_preco_venda'),
    ('post_preco_compra'),
    ('post_tag'),
    ('post_imagem'),
    ('tag'),
    ('imagem'),
    ('endereco'),
    ('flag_reason'),
    ('compra'),
    ('compra_item'),
    ('pagamento_pix'),
    ('funcionalidade'),
    ('acesso'),
    ('tabela'),
    ('tabela_modificada'),
    ('user_activity_log')
ON CONFLICT (nome) DO NOTHING;

