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
    especie_crioula BOOLEAN DEFAULT FALSE,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

-- dado_botanico_activity_log
CREATE TABLE dado_botanico_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dado_botanico_id UUID NOT NULL,
    id_no_dado_botanico UUID NOT NULL,
    activity_type VARCHAR(50) NOT NULL,
    activity_by UUID NOT NULL,
    activity_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_columns TEXT,
    column_data JSONB
);

COMMENT ON TABLE dado_botanico_activity_log IS 'Tracks all user activities (create, update, delete) on botanical data entries';
COMMENT ON COLUMN dado_botanico_activity_log.activity_type IS 'Type of activity: create, update, delete, merge, etc.';
COMMENT ON COLUMN dado_botanico_activity_log.modified_columns IS 'Comma-separated list of modified column names';
COMMENT ON COLUMN dado_botanico_activity_log.column_data IS 'JSON object with column names and values that were changed';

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
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

-- especie_propriedade_medicinal (crowdsourced data with voting)
CREATE TABLE especie_propriedade_medicinal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    propriedade_medicinal_id UUID NOT NULL,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima VARCHAR(100),
    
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
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3)
);

-- especie_propriedade_agroecologica (crowdsourced data with voting)
CREATE TABLE especie_propriedade_agroecologica (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    propriedade_agroecologica_id UUID NOT NULL,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima VARCHAR(100),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

-- especie_mes_evento (crowdsourced data with voting - unified phenological events)
CREATE TABLE especie_mes_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    tipo_evento VARCHAR(50) NOT NULL,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima VARCHAR(100),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0,
    
    -- Ensure unique combination of species, event type, and month
    UNIQUE(especie_id, tipo_evento, mes)
);

COMMENT ON TABLE especie_mes_evento IS 'Unified table for phenological events (planting, flowering, fruiting)';
COMMENT ON COLUMN especie_mes_evento.tipo_evento IS 'Event type: plantio, floracao, frutificacao';
COMMENT ON COLUMN especie_mes_evento.mes IS 'Month number 1-12 (1=January, 12=December)';

-- especie_dias_plantio_colheita (crowdsourced data with voting)
CREATE TABLE especie_dias_plantio_colheita (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    dias_min INTEGER,
    dias_max INTEGER,
    parte_da_planta_id UUID,
    
    -- Geographic context
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima VARCHAR(100),
    
    -- Community voting
    upvotes INTEGER DEFAULT 0,
    downvotes INTEGER DEFAULT 0,
    expert_upvotes INTEGER DEFAULT 0,
    expert_downvotes INTEGER DEFAULT 0
);

-- =============================================================================
-- MARKETPLACE SYSTEM (MVP)
-- =============================================================================

-- produto (product listings for sale)
CREATE TABLE produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendedor_id UUID NOT NULL,
    especie_id UUID,
    titulo VARCHAR(255) NOT NULL,
    descricao TEXT,
    preco DECIMAL(10,2) NOT NULL,
    quantidade_disponivel INTEGER NOT NULL DEFAULT 0,
    unidade VARCHAR(50) NOT NULL,
    endereco_id UUID,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    destaque BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto IS 'Product listings from sellers';
COMMENT ON COLUMN produto.unidade IS 'Unit of measurement: unidade, muda, kg, pacote, etc.';
COMMENT ON COLUMN produto.destaque IS 'Featured/highlighted product';

-- produto_imagem (product images)
CREATE TABLE produto_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_imagem IS 'Images associated with products';
COMMENT ON COLUMN produto_imagem.principal IS 'Main/primary product image';

-- pedido (orders)
CREATE TABLE pedido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comprador_id UUID NOT NULL,
    vendedor_id UUID NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pendente',
    subtotal DECIMAL(10,2) NOT NULL,
    taxa_plataforma DECIMAL(10,2) DEFAULT 0,
    total DECIMAL(10,2) NOT NULL,
    endereco_entrega_id UUID,
    observacoes TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE pedido IS 'Customer orders';
COMMENT ON COLUMN pedido.status IS 'Status: pendente, confirmado, pago, preparando, enviado, entregue, cancelado';
COMMENT ON COLUMN pedido.taxa_plataforma IS 'Platform commission fee';

-- item_pedido (order line items)
CREATE TABLE item_pedido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID NOT NULL,
    produto_id UUID NOT NULL,
    quantidade INTEGER NOT NULL,
    preco_unitario DECIMAL(10,2) NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE item_pedido IS 'Individual items within an order';

-- pagamento (payments)
CREATE TABLE pagamento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID NOT NULL,
    metodo VARCHAR(50) NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pendente',
    pix_chave VARCHAR(255),
    pix_qr_code TEXT,
    pix_transaction_id VARCHAR(255),
    comprovante_url VARCHAR(500),
    data_confirmacao TIMESTAMP(3),
    observacoes TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE pagamento IS 'Payment transactions';
COMMENT ON COLUMN pagamento.metodo IS 'Payment method: pix, dinheiro, cartao';
COMMENT ON COLUMN pagamento.status IS 'Status: pendente, confirmado, falhou, cancelado, reembolsado';

-- avaliacao_produto (product reviews)
CREATE TABLE avaliacao_produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    pedido_id UUID,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(produto_id, usuario_id, pedido_id)
);

COMMENT ON TABLE avaliacao_produto IS 'Product reviews and ratings';
COMMENT ON COLUMN avaliacao_produto.nota IS 'Rating from 1 to 5 stars';

-- avaliacao_vendedor (seller reviews)
CREATE TABLE avaliacao_vendedor (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendedor_id UUID NOT NULL,
    comprador_id UUID NOT NULL,
    pedido_id UUID NOT NULL,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(vendedor_id, comprador_id, pedido_id)
);

COMMENT ON TABLE avaliacao_vendedor IS 'Seller reviews and ratings';
COMMENT ON COLUMN avaliacao_vendedor.nota IS 'Rating from 1 to 5 stars';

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

ALTER TABLE dado_botanico_activity_log
ADD CONSTRAINT fk_dado_botanico_activity_log_dado_botanico_id
    FOREIGN KEY (dado_botanico_id)
    REFERENCES dado_botanico(id)
    ON DELETE RESTRICT;

ALTER TABLE dado_botanico_activity_log
ADD CONSTRAINT fk_dado_botanico_activity_log_activity_by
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

ALTER TABLE especie_mes_evento
ADD CONSTRAINT fk_especie_mes_evento_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE CASCADE;

ALTER TABLE especie_dias_plantio_colheita
ADD CONSTRAINT fk_especie_dias_plantio_colheita_parte_da_planta_id
    FOREIGN KEY (parte_da_planta_id)
    REFERENCES parte_da_planta(id)
    ON DELETE SET NULL;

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
ALTER TABLE produto
ADD CONSTRAINT fk_produto_vendedor_id
    FOREIGN KEY (vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto
ADD CONSTRAINT fk_produto_especie_id
    FOREIGN KEY (especie_id)
    REFERENCES especie(id)
    ON DELETE SET NULL;

ALTER TABLE produto
ADD CONSTRAINT fk_produto_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE SET NULL;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE pedido
ADD CONSTRAINT fk_pedido_comprador_id
    FOREIGN KEY (comprador_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE pedido
ADD CONSTRAINT fk_pedido_vendedor_id
    FOREIGN KEY (vendedor_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE pedido
ADD CONSTRAINT fk_pedido_endereco_entrega_id
    FOREIGN KEY (endereco_entrega_id)
    REFERENCES endereco(id)
    ON DELETE SET NULL;

ALTER TABLE item_pedido
ADD CONSTRAINT fk_item_pedido_pedido_id
    FOREIGN KEY (pedido_id)
    REFERENCES pedido(id)
    ON DELETE CASCADE;

ALTER TABLE item_pedido
ADD CONSTRAINT fk_item_pedido_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto(id)
    ON DELETE RESTRICT;

ALTER TABLE pagamento
ADD CONSTRAINT fk_pagamento_pedido_id
    FOREIGN KEY (pedido_id)
    REFERENCES pedido(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_pedido_id
    FOREIGN KEY (pedido_id)
    REFERENCES pedido(id)
    ON DELETE SET NULL;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_vendedor_id
    FOREIGN KEY (vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_comprador_id
    FOREIGN KEY (comprador_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_pedido_id
    FOREIGN KEY (pedido_id)
    REFERENCES pedido(id)
    ON DELETE CASCADE;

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

CREATE INDEX IF NOT EXISTS idx_usuario_badge_usuario ON usuario_badge(usuario_id);

-- especie_mes_evento indexes
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_especie_id ON especie_mes_evento(especie_id);
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_tipo ON especie_mes_evento(tipo_evento);
CREATE INDEX IF NOT EXISTS idx_especie_mes_evento_especie_tipo ON especie_mes_evento(especie_id, tipo_evento);

-- dado_botanico_activity_log indexes
CREATE INDEX IF NOT EXISTS idx_dado_botanico_activity_log_tabela_item ON dado_botanico_activity_log(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_activity_log_activity_by ON dado_botanico_activity_log(activity_by);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_activity_log_activity_at ON dado_botanico_activity_log(activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_activity_log_activity_type ON dado_botanico_activity_log(activity_type);

-- dado_botanico_voto indexes
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_usuario_id ON dado_botanico_voto(usuario_id);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_tabela_item ON dado_botanico_voto(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_voto_voted_at ON dado_botanico_voto(voted_at DESC);

-- dado_botanico_referencia indexes
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_usuario_id ON dado_botanico_referencia(usuario_id);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_tabela_item ON dado_botanico_referencia(dado_botanico_id, id_no_dado_botanico);
CREATE INDEX IF NOT EXISTS idx_dado_botanico_referencia_referencia_id ON dado_botanico_referencia(referencia_id);

-- Marketplace indexes
CREATE INDEX IF NOT EXISTS idx_produto_vendedor_id ON produto(vendedor_id);
CREATE INDEX IF NOT EXISTS idx_produto_especie_id ON produto(especie_id) WHERE especie_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_ativo ON produto(ativo) WHERE ativo = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_destaque ON produto(destaque, created_at DESC) WHERE destaque = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_created_at ON produto(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_produto_imagem_produto_id ON produto_imagem(produto_id);
CREATE INDEX IF NOT EXISTS idx_produto_imagem_ordem ON produto_imagem(produto_id, ordem);

CREATE INDEX IF NOT EXISTS idx_pedido_comprador_id ON pedido(comprador_id);
CREATE INDEX IF NOT EXISTS idx_pedido_vendedor_id ON pedido(vendedor_id);
CREATE INDEX IF NOT EXISTS idx_pedido_status ON pedido(status);
CREATE INDEX IF NOT EXISTS idx_pedido_created_at ON pedido(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pedido_vendedor_status ON pedido(vendedor_id, status);

CREATE INDEX IF NOT EXISTS idx_item_pedido_pedido_id ON item_pedido(pedido_id);
CREATE INDEX IF NOT EXISTS idx_item_pedido_produto_id ON item_pedido(produto_id);

CREATE INDEX IF NOT EXISTS idx_pagamento_pedido_id ON pagamento(pedido_id);
CREATE INDEX IF NOT EXISTS idx_pagamento_status ON pagamento(status);
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_transaction_id ON pagamento(pix_transaction_id) WHERE pix_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_produto_id ON avaliacao_produto(produto_id);
CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_usuario_id ON avaliacao_produto(usuario_id);

CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_vendedor_id ON avaliacao_vendedor(vendedor_id);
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
    ('especie_mes_evento'),
    ('especie_dias_plantio_colheita'),
    ('contributor_badge'),
    ('usuario_badge'),
    ('funcionalidade'),
    ('acesso'),
    ('tabela'),
    ('tabela_modificada'),
    ('dado_botanico'),
    ('dado_botanico_voto'),
    ('dado_botanico_referencia'),
    ('dado_botanico_activity_log'),
    ('user_activity_log'),
    ('produto'),
    ('produto_imagem'),
    ('pedido'),
    ('item_pedido'),
    ('pagamento'),
    ('avaliacao_produto'),
    ('avaliacao_vendedor')
ON CONFLICT (nome) DO NOTHING;

-- =============================================================================
-- SEED: dado_botanico (metadata for all botanical data tables)
-- =============================================================================
-- This table lists all tables that contain botanical data that can receive votes and references.

INSERT INTO dado_botanico (nome) VALUES
    ('especie_propriedade_medicinal'),
    ('especie_propriedade_agroecologica'),
    ('especie_mes_evento'),
    ('especie_dias_plantio_colheita')
ON CONFLICT (nome) DO NOTHING;

