-- =============================================================================
-- CRIAÇÃO DAS TABELAS EM ORDEM DE DEPENDÊNCIA (SIMPLIFIED PERMISSIONS)
-- =============================================================================
-- Este arquivo contém todas as tabelas organizadas em ordem de dependência
-- para permitir execução sequencial sem erros de foreign key
-- 
-- SIMPLIFIED PERMISSION SYSTEM:
-- - Uses simple role column in usuario table (user/moderator/admin)
-- - Ownership tracking in cooperativa/grupo (created_by)
-- - Co-admin capability (is_admin flag in membership tables)
-- - Complex RBAC tables removed for MVP simplicity
-- =============================================================================


-- NÍVEL 1: TABELAS SEM DEPENDÊNCIAS (BASE TABLES)
-- =============================================================================

-- Usuario Table - Base user entity with simplified role system
CREATE TABLE usuario(
   id SERIAL PRIMARY KEY,
   username_slug VARCHAR(100) UNIQUE,
   cpf VARCHAR(14),
   email VARCHAR(100) NOT NULL UNIQUE,
   email_validado BOOLEAN DEFAULT FALSE,
   password_id INT,
   whatsapp VARCHAR(255),
   website VARCHAR(255),
   social_profile_1 VARCHAR(255),
   social_profile_2 VARCHAR(255),
   social_profile_3 VARCHAR(255),
   social_profile_4 VARCHAR(255),
   pix_key VARCHAR(255),
   pix_key_type VARCHAR(20),
   is_vendedor BOOLEAN DEFAULT FALSE,
   banned BOOLEAN NOT NULL DEFAULT FALSE,
   deleted_at TIMESTAMP(3),
   two_factor_enabled BOOLEAN DEFAULT FALSE,
   two_factor_secret VARCHAR(32), -- Base32 secret for TOTP
   two_factor_backup_codes TEXT, -- JSON array of backup codes
   two_factor_required BOOLEAN DEFAULT FALSE, -- Force 2FA for some users
   created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
   -- FK to usuario_password will be added later to avoid circular dependency
);

-- Sessao Table - Session management with Adaptive IP Binding and Device Fingerprinting
-- Updated: 2025-11-15 - Added adaptive IP binding support
-- Updated: 2025-12-06 - Added device fingerprinting for mobile devices (hybrid approach)
CREATE TABLE sessao (
    id TEXT NOT NULL,
    usuario_id INT NOT NULL,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP(3),
    ip_address VARCHAR(45),
    ip_change_count INT DEFAULT 0,
    trusted_device BOOLEAN DEFAULT FALSE,
    device_fingerprint TEXT,
    device_type VARCHAR(20),
    revoked BOOLEAN DEFAULT FALSE,

    CONSTRAINT sessao_pkey PRIMARY KEY (id),
    CONSTRAINT fk_sessao_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Tag Table - Product/Post categorization
CREATE TABLE tag(
    id INT GENERATED ALWAYS AS IDENTITY,
    nome VARCHAR(255) NOT NULL,
    banned BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INT NOT NULL,
    banned_by INT,
    banned_at TIMESTAMP(3),
    PRIMARY KEY (id),
    CONSTRAINT fk_tag_created_by
        FOREIGN KEY (created_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_tag_banned_by
        FOREIGN KEY (banned_by)
        REFERENCES usuario(id)
        ON DELETE SET NULL
);



-- Grupo Table - Base group entity with ownership tracking
CREATE TABLE grupo(
    id SERIAL PRIMARY KEY,
    username_slug VARCHAR(100) UNIQUE,
    cnpj VARCHAR(18),
    created_by INT,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    is_vendedor BOOLEAN DEFAULT FALSE,
    CONSTRAINT fk_grupo_created_by 
        FOREIGN KEY (created_by) 
        REFERENCES usuario(id) 
        ON DELETE SET NULL
);

-- Funcionalidade Table - Defines functionalities within grupos and for usuarios
CREATE TABLE funcionalidade(
    id SERIAL PRIMARY KEY,
    funcionalidade VARCHAR(100) NOT NULL UNIQUE
);

-- Acesso Table - Defines access levels
CREATE TABLE acesso(
    id SERIAL PRIMARY KEY,
    acesso VARCHAR(50) NOT NULL UNIQUE
);

-- Temporal commission tracking for usuarios
CREATE TABLE usuario_commission (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id INT NOT NULL,
    commission_percent DECIMAL(5, 2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INT NOT NULL,
    CONSTRAINT fk_usuario_commission_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_commission_created_by
        FOREIGN KEY (created_by)
        REFERENCES usuario(id)
);



-- Temporal commission tracking for grupos
CREATE TABLE grupo_commission (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    grupo_id INT NOT NULL,
    commission_percent DECIMAL(5, 2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INT NOT NULL,
    CONSTRAINT fk_grupo_commission_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_commission_created_by
        FOREIGN KEY (created_by)
        REFERENCES usuario(id)
);

-- Imagem Table - Image storage
CREATE TABLE imagem(
    id INT GENERATED ALWAYS AS IDENTITY,
    imagem_url VARCHAR(255) NOT NULL,
    uploaded_by INT NOT NULL,
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    file_size BIGINT,
    mime_type VARCHAR(100),
    auto_description TEXT,
    ai_confidence DECIMAL(3, 2),
    approved BOOLEAN NOT NULL DEFAULT FALSE,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    reason_disapproved VARCHAR(100),
    
    PRIMARY KEY (id),
    CONSTRAINT fk_imagem_uploaded_by
        FOREIGN KEY (uploaded_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- CEP Table - Address/Postal code system
CREATE TABLE endereco(
    id INT GENERATED ALWAYS AS IDENTITY,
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
    created_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (id),
    CONSTRAINT fk_endereco_created_by
        FOREIGN KEY (created_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Flag Reason Table - Reasons for flagging content
CREATE TABLE flag_reason(
    id INT GENERATED ALWAYS AS IDENTITY,
    reason VARCHAR(255) NOT NULL,
    PRIMARY KEY (id)
);

-- =============================================================================
-- NÍVEL 2: TABELAS COM DEPENDÊNCIAS DE NÍVEL 1
-- =============================================================================

-- Sessao foreign key constraint (depends on usuario)
ALTER TABLE sessao ADD CONSTRAINT sessao_usuario_id_fkey 
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE ON UPDATE CASCADE;

-- Sessao indexes for Adaptive IP Binding
CREATE INDEX IF NOT EXISTS idx_sessao_ip_address ON sessao(ip_address);
CREATE INDEX IF NOT EXISTS idx_sessao_trusted_device ON sessao(usuario_id, trusted_device);
CREATE INDEX IF NOT EXISTS idx_sessao_ip_change ON sessao(usuario_id, ip_change_count);

-- Sessao Detail Table - Detailed session tracking with device and location info
-- NOTE: IP addresses are stored as Argon2id hashes for privacy and security
-- The hashes use: argon2id, memoryCost: 32768 (32MB), timeCost: 2, parallelism: 2
-- This allows IP comparison for security checks without storing plain IPs
-- Device Detail Table - Minimal device fingerprinting for MVP
CREATE TABLE device_detail (
    id SERIAL PRIMARY KEY,
    ip_address VARCHAR(45), -- For tracking/fraud detection - NOT included in fingerprint_hash (changes frequently)
    MAC_address VARCHAR(17), -- Hardware address (format: XX:XX:XX:XX:XX:XX) - typically only available in mobile/native apps
    user_agent TEXT, -- Include in fingerprint_hash
    device_type VARCHAR(50), -- mobile, tablet, desktop - Include in fingerprint_hash
    screen_resolution VARCHAR(20), -- e.g., "1920x1080" - Include in fingerprint_hash
    screen_color_depth INT, -- bits per pixel (24, 32) - Include in fingerprint_hash
    pixel_ratio DECIMAL(3,2), -- device pixel ratio (1.00, 2.00, 3.00) - Include in fingerprint_hash
    installed_fonts_hash VARCHAR(64), -- SHA256 hash of installed fonts list - Include in fingerprint_hash
    webgl_renderer TEXT, -- WebGL renderer string - Include in fingerprint_hash
    fingerprint_hash VARCHAR(64), -- SHA256(user_agent + device_type + screen_resolution + screen_color_depth + pixel_ratio + installed_fonts_hash + webgl_renderer + MAC_address) - EXCLUDES ip_address
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessao_detail (
    id BIGSERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    sessao_id TEXT,
    device_detail_id INT,
    logout_time TIMESTAMP(3),
    two_factor_attempt_id INT,
    login_attempt_id INT,

    CONSTRAINT fk_sessao_detail_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_sessao_detail_sessao
        FOREIGN KEY (sessao_id)
        REFERENCES sessao(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_sessao_detail_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_sessao_detail_two_factor_attempt
        FOREIGN KEY (two_factor_attempt_id)
        REFERENCES two_factor_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_sessao_detail_login_attempt
        FOREIGN KEY (login_attempt_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL
);

-- Indexes for performance
CREATE INDEX idx_sessao_detail_usuario ON sessao_detail(usuario_id);
CREATE INDEX idx_sessao_detail_sessao ON sessao_detail(sessao_id);
CREATE INDEX idx_sessao_detail_device ON sessao_detail(device_detail_id);

-- Suspicious Device Table - Track devices flagged for suspicious activity
CREATE TABLE suspicious_device_activity (
    id SERIAL PRIMARY KEY,
    device_detail_id INT NOT NULL,
    sessao_id TEXT,
    login_attempt_id BIGINT,
    two_factor_attempt_id BIGINT,
    password_reset_attempt_id BIGINT,
    forbidden_user_activity_log_id BIGINT,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_suspicious_device_activity_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_suspicious_device_activity_sessao
        FOREIGN KEY (sessao_id)
        REFERENCES sessao(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_suspicious_device_activity_login_attempt
        FOREIGN KEY (login_attempt_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_suspicious_device_activity_two_factor_attempt
        FOREIGN KEY (two_factor_attempt_id)
        REFERENCES two_factor_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_suspicious_device_activity_password_reset_attempt
        FOREIGN KEY (password_reset_attempt_id)
        REFERENCES password_reset_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_suspicious_device_activity_forbidden_log
        FOREIGN KEY (forbidden_user_activity_log_id)
        REFERENCES user_activity_log(id)
        ON DELETE SET NULL
);

-- Indexes for performance
CREATE INDEX idx_suspicious_device_activity_device ON suspicious_device_activity(device_detail_id);
CREATE INDEX idx_suspicious_device_sessao ON suspicious_device(sessao_id);

-- User Activity Log Table - Detailed activity tracking
CREATE TABLE user_activity_log (
    id BIGSERIAL PRIMARY KEY,
    sessao_detail_id BIGINT,
    usuario_id INT NOT NULL,
    device_detail_id BIGINT,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    table_name VARCHAR(100),
    table_id INTEGER,
    description TEXT,
    url_path VARCHAR(500),
    http_method VARCHAR(10),
    status_code INTEGER,

    CONSTRAINT fk_activity_log_sessao_detail
        FOREIGN KEY (sessao_detail_id)
        REFERENCES sessao_detail(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_activity_log_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_activity_log_device_detail
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

CREATE TABLE produto_tipo(
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(100) NOT NULL UNIQUE,
    modified_by INT NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL,
    
    CONSTRAINT fk_produto_tipo_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Produto Commodity Table - Defines product commodities
CREATE TABLE produto_categoria(
    id SERIAL PRIMARY KEY,
    categoria VARCHAR(100) NOT NULL UNIQUE,
    produto_id INT,
    modified_by INT NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL,
    
    CONSTRAINT fk_produto_categoria_produto
        FOREIGN KEY (produto_id)
        REFERENCES produto(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_categoria_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Especie Crioula Table - Traditional/heirloom species
CREATE TABLE especie_crioula(
    id SERIAL PRIMARY KEY,
    nome_cientifico VARCHAR(255),
    genero VARCHAR(100),
    familia VARCHAR(100)
);

-- Produto Table - Base product entity
CREATE TABLE produto(
    id SERIAL PRIMARY KEY,
    usuario_produtor_id INT,
    grupo_produtor_id INT,
    tipo_id INT NOT NULL,
    especie_crioula_id INT,
    certificado BOOLEAN,
    nao_certificado BOOLEAN,
    ingrediente_nao_organico BOOLEAN,
    modified_by INT NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN DEFAULT FALSE,
    
    CONSTRAINT fk_produto_usuario_produtor
        FOREIGN KEY (usuario_produtor_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_grupo_produtor
        FOREIGN KEY (grupo_produtor_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_tipo
        FOREIGN KEY (tipo_id)
        REFERENCES produto_tipo(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_produto_especie_crioula
        FOREIGN KEY (especie_crioula_id)
        REFERENCES especie_crioula(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_produto_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Produto Nome - Temporal table for product names
CREATE TABLE produto_nome(
    id SERIAL PRIMARY KEY,
    produto_id INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_produto_nome_produto
        FOREIGN KEY (produto_id)
        REFERENCES produto(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_nome_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Produto Imagem - Junction table for product images
CREATE TABLE produto_imagem(
    id SERIAL PRIMARY KEY,
    produto_id INT NOT NULL,
    imagem_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    
    CONSTRAINT fk_produto_imagem_produto
        FOREIGN KEY (produto_id)
        REFERENCES produto(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_imagem_imagem
        FOREIGN KEY (imagem_id)
        REFERENCES imagem(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_produto_imagem_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);
-- Post Table - Main content entity
CREATE TABLE post_unidade(
    id INT GENERATED ALWAYS AS IDENTITY,
    unidade VARCHAR(50) NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE post(
   id SERIAL PRIMARY KEY,
   produto_id INT NOT NULL,
   grupo_vendedor_id INT,
   usuario_vendedor_id INT,
   grupo_fornecedor_id INT,
   usuario_fornecedor_id INT,
   quantidade INT DEFAULT 0,
   unidade_id INT,
   a_venda BOOLEAN DEFAULT TRUE,
   reprovado BOOLEAN DEFAULT FALSE,
   flagged BOOLEAN DEFAULT FALSE,
   flag_reason_id INT,
   modified_by INT NOT NULL,
   modification_type VARCHAR(20) NOT NULL,
   modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_post_produto
      FOREIGN KEY(produto_id)
        REFERENCES produto(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_usuario_fornecedor
      FOREIGN KEY(usuario_fornecedor_id)
        REFERENCES usuario(id)
        ON DELETE SET NULL,
   CONSTRAINT fk_post_grupo_vendedor
      FOREIGN KEY(grupo_vendedor_id)
        REFERENCES grupo(id)
        ON DELETE SET NULL,
   CONSTRAINT fk_post_usuario_vendedor
      FOREIGN KEY(usuario_vendedor_id)
        REFERENCES usuario(id)
        ON DELETE SET NULL,
   CONSTRAINT fk_post_grupo_fornecedor
      FOREIGN KEY(grupo_fornecedor_id)
        REFERENCES grupo(id)
        ON DELETE SET NULL,
   CONSTRAINT fk_post_flag_reason
      FOREIGN KEY(flag_reason_id)
        REFERENCES flag_reason(id)
        ON DELETE SET NULL,
   CONSTRAINT fk_post_modified_by
      FOREIGN KEY(modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Usuario Name Temporal Table
CREATE TABLE usuario_nome(
    usuario_id INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nome VARCHAR(255) NOT NULL,
    
    PRIMARY KEY (usuario_id, timestamp),
    CONSTRAINT fk_usuario_nome_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Produto Tipo Table - Defines product types



-- Grupo temporal tables
CREATE TABLE grupo_nome(
    grupo_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nome VARCHAR(255) NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    
    PRIMARY KEY (grupo_id, modified_by, timestamp),
    CONSTRAINT fk_grupo_nome_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_nome_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

CREATE TABLE grupo_descricao(
    grupo_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    descricao TEXT,
    modification_type VARCHAR(20) NOT NULL,
    
    PRIMARY KEY (grupo_id, modified_by, timestamp),
    CONSTRAINT fk_grupo_descricao_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_descricao_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Security Tables (depend on usuario)
CREATE TABLE login_attempt (
    id BIGSERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    device_detail_id INT,
    attempt_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(100),
    
    CONSTRAINT fk_login_attempt_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_login_attempt_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

CREATE TABLE weekly_user_security_profile (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    week_start_date DATE NOT NULL,
    week_end_date DATE NOT NULL,
    last_successful_login_id BIGINT,
    last_failed_login_id BIGINT,
    failed_login_count INT DEFAULT 0,
    last_successful_two_factor_attempt_id BIGINT,
    last_failed_two_factor_attempt_id BIGINT,
    failed_two_factor_attempt_count INT DEFAULT 0,
    last_successful_password_reset_attempt_id BIGINT,
    last_failed_password_reset_attempt_id BIGINT,
    failed_password_reset_attempt_count INT DEFAULT 0,
    last_forbidden_user_activity_log_id BIGINT,
    forbidden_user_activity_count INT DEFAULT 0,
    last_usuario_lockout_id INT,
    usuario_lockout_count INT DEFAULT 0,
    suspicious_activity_detected BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_weekly_user_security_profile_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_weekly_user_security_last_success_login
        FOREIGN KEY (last_successful_login_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_failed_login
        FOREIGN KEY (last_failed_login_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_success_2fa
        FOREIGN KEY (last_successful_two_factor_attempt_id)
        REFERENCES two_factor_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_failed_2fa
        FOREIGN KEY (last_failed_two_factor_attempt_id)
        REFERENCES two_factor_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_success_password_reset
        FOREIGN KEY (last_successful_password_reset_attempt_id)
        REFERENCES password_reset_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_failed_password_reset
        FOREIGN KEY (last_failed_password_reset_attempt_id)
        REFERENCES password_reset_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_forbidden_activity
        FOREIGN KEY (last_forbidden_user_activity_log_id)
        REFERENCES user_activity_log(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_weekly_user_security_last_lockout
        FOREIGN KEY (last_usuario_lockout_id)
        REFERENCES usuario_lockout(id)
        ON DELETE SET NULL,
    CONSTRAINT unique_weekly_user_week UNIQUE(usuario_id, week_start_date)
);

-- Usuario Lockout History Table - Track account lockouts for security analysis
CREATE TABLE usuario_lockout (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    locked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lockout_until TIMESTAMP(3) NOT NULL,
    failed_attempts_count INT,
    device_detail_id INT,
    
    CONSTRAINT fk_usuario_lockout_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_lockout_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

-- Two-Factor Authentication Attempts Table
CREATE TABLE two_factor_attempt (
    id BIGSERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    device_detail_id INT,
    attempt_type VARCHAR(20) NOT NULL, -- 'setup', 'verify', 'recovery'
    success BOOLEAN NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_two_factor_attempt_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_two_factor_attempt_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

-- Password management tables
CREATE TABLE password_reset_token (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_reset_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
        ON DELETE SET NULL
);

CREATE TABLE password_reset_attempt (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    device_detail_asking_id INT,
    device_detail_confirmation_id INT,
    success BOOLEAN NOT NULL,
    attempt_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_reset_attempt_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_attempt_device_asking
        FOREIGN KEY (device_detail_asking_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_password_reset_attempt_device_confirmation
        FOREIGN KEY (device_detail_confirmation_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

CREATE TABLE usuario_password (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    senha_hash VARCHAR(128) NOT NULL,
    ip_address VARCHAR(45),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_usuario_password_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- =============================================================================
-- NÍVEL 3: TABELAS COM DEPENDÊNCIAS DE NÍVEL 2
-- =============================================================================

-- Comentario Table - User comments on posts
-- Post attribute temporal tables (depend on post)
CREATE TABLE post_descricao(
    id SERIAL PRIMARY KEY,
    post_id INT NOT NULL,
    descricao TEXT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_post_descricao_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_descricao_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

CREATE TABLE post_nome(
    id SERIAL PRIMARY KEY,
    post_id INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_post_nome_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_nome_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

CREATE TABLE post_preco_final(
    id SERIAL PRIMARY KEY,
    post_id INT NOT NULL,
    preco DECIMAL(14, 4) NOT NULL,
    promocao BOOLEAN,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_post_preco_final_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_preco_final_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Producer-specific final price table
CREATE TABLE post_preco_produtor(
    id SERIAL PRIMARY KEY,
    post_id INT NOT NULL,
    preco DECIMAL(14, 4) NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_post_preco_produtor_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_preco_produtor_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Tag-Post junction table
CREATE TABLE post_tag(
    id SERIAL PRIMARY KEY,
    tag_id INT NOT NULL,
    post_id INT NOT NULL,
    tagged_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL,
    
    CONSTRAINT fk_post_tag_tag
        FOREIGN KEY (tag_id)
        REFERENCES tag(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_tag_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_tag_tagged_by
        FOREIGN KEY (tagged_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- CEP junction tables
CREATE TABLE usuario_endereco(
    endereco_id INT NOT NULL,
    usuario_id INT NOT NULL,
    nome VARCHAR(255),
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (endereco_id, usuario_id, timestamp),
    CONSTRAINT fk_usuario_endereco_endereco
        FOREIGN KEY (endereco_id)
        REFERENCES endereco(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_endereco_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_endereco_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

CREATE TABLE grupo_endereco(
    endereco_id INT NOT NULL,
    grupo_id INT NOT NULL,
    nome VARCHAR(255),
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (endereco_id, grupo_id, timestamp),
    CONSTRAINT fk_grupo_endereco_endereco
        FOREIGN KEY (endereco_id)
        REFERENCES endereco(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_endereco_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_endereco_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);



-- Image junction tables
CREATE TABLE usuario_imagem(
    usuario_id INT NOT NULL,
    imagem_id INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    
    PRIMARY KEY (usuario_id, imagem_id, timestamp),
    CONSTRAINT fk_usuario_imagem_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_imagem_imagem
        FOREIGN KEY (imagem_id)
        REFERENCES imagem(id)
        ON DELETE CASCADE
);

CREATE TABLE post_imagem(
    id SERIAL PRIMARY KEY,
    post_id INT NOT NULL,
    imagem_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    
    CONSTRAINT fk_post_imagem_post
        FOREIGN KEY (post_id)
        REFERENCES post(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_imagem_imagem
        FOREIGN KEY (imagem_id)
        REFERENCES imagem(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_post_imagem_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);



CREATE TABLE grupo_imagem(
    grupo_id INT NOT NULL,
    imagem_id INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    
    PRIMARY KEY (grupo_id, imagem_id, modified_by, timestamp),
    CONSTRAINT fk_grupo_imagem_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_imagem_imagem
        FOREIGN KEY (imagem_id)
        REFERENCES imagem(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_imagem_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);





-- Grupo Usuario Funcionalidade Acesso - Associates users with specific functionalities and access levels in a grupo
CREATE TABLE grupo_usuario_funcionalidade_acesso(
    id SERIAL PRIMARY KEY,
    grupo_id INT NOT NULL,
    usuario_id INT NOT NULL,
    funcionalidade_id INT NOT NULL,
    acesso_id INT NOT NULL,
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_grupo_usuario_func_acesso_grupo
        FOREIGN KEY (grupo_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_usuario_func_acesso_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_usuario_func_acesso_funcionalidade
        FOREIGN KEY (funcionalidade_id)
        REFERENCES funcionalidade(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_usuario_func_acesso_acessos
        FOREIGN KEY (acesso_id)
        REFERENCES acesso(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_usuario_func_acesso_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Usuario Funcionalidade Acesso - Associates users with specific functionalities and access levels (without grupo context)
CREATE TABLE usuario_funcionalidade_acesso(
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    funcionalidade_id INT NOT NULL,
    acesso_id INT NOT NULL,
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_usuario_func_acesso_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_func_acesso_funcionalidade
        FOREIGN KEY (funcionalidade_id)
        REFERENCES funcionalidade(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_func_acesso_acessos
        FOREIGN KEY (acesso_id)
        REFERENCES acesso(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_usuario_func_acesso_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- =============================================================================
-- COMPLEX RBAC TABLES REMOVED FOR SIMPLIFIED MVP PERMISSIONS
-- =============================================================================
-- The following tables have been removed in favor of simple role-based permissions:
-- - permission
-- - user_role, user_role_name, user_role_permission
-- - cooperativa_role, cooperativa_role_name, cooperativa_role_permission, cooperativa_role_usuario
-- - grupo_role, grupo_role_name, grupo_role_permission, grupo_role_usuario
--
-- See SIMPLIFIED_PERMISSIONS_README.md for details on the new system
-- =============================================================================

-- Grupo ou Usuario fornecimento - tracks supplier relationships between grupos and usuarios
CREATE TABLE grupo_ou_usuario_fornece(
    grupo_vendedor_id INT NOT NULL,
    grupo_fornecedor_id INT,
    usuario_fornecedor_id INT,
    modified_by INT NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (grupo_vendedor_id, timestamp),
    CONSTRAINT fk_grupo_ou_usuario_fornece_vendedor
        FOREIGN KEY (grupo_vendedor_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_ou_usuario_fornece_grupo_fornecedor
        FOREIGN KEY (grupo_fornecedor_id)
        REFERENCES grupo(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_ou_usuario_fornece_usuario_fornecedor
        FOREIGN KEY (usuario_fornecedor_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_grupo_ou_usuario_fornece_modified_by
        FOREIGN KEY (modified_by)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT chk_grupo_ou_usuario_fornece_one_supplier
        CHECK (
            (grupo_fornecedor_id IS NOT NULL AND usuario_fornecedor_id IS NULL) OR
            (grupo_fornecedor_id IS NULL AND usuario_fornecedor_id IS NOT NULL)
        )
);

-- Moderation junction


-- =============================================================================
-- NÍVEL 4: TABELAS COM DEPENDÊNCIAS MAIS COMPLEXAS
-- =============================================================================

-- Compra Table - Purchase/order entity
CREATE TABLE compra(
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    endereco_id INT,
    status VARCHAR(50) DEFAULT 'pending',
    payment_method VARCHAR(50),
    total_amount DECIMAL(14, 4),
    paid_at TIMESTAMP(3),
    cancelled_at TIMESTAMP(3),
    cancelled_by INT,
    separado_por INT,
    separado_at TIMESTAMP(3),
    conferido_por INT,
    conferido_at TIMESTAMP(3),
    entregue_por INT,
    
    CONSTRAINT fk_compra_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_compra_endereco
        FOREIGN KEY (endereco_id)
        REFERENCES endereco(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_compra_cancelled_by
        FOREIGN KEY (cancelled_by)
        REFERENCES usuario(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_compra_separado_por
        FOREIGN KEY (separado_por)
        REFERENCES usuario(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_compra_conferido_por
        FOREIGN KEY (conferido_por)
        REFERENCES usuario(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_compra_entregue_por
        FOREIGN KEY (entregue_por)
        REFERENCES usuario(id)
        ON DELETE SET NULL
);

-- Compra_Produto Table - Purchase items with product details
CREATE TABLE compra_produto(
    compra_id INT NOT NULL,
    produto_id INT NOT NULL,
    quantidade INT NOT NULL,
    preco DECIMAL(14, 4) NOT NULL,
    unidade VARCHAR(50),
    
    PRIMARY KEY (compra_id, produto_id),
    CONSTRAINT fk_compra_produto_compra
        FOREIGN KEY (compra_id)
        REFERENCES compra(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_compra_produto_produto
        FOREIGN KEY (produto_id)
        REFERENCES post(id)
        ON DELETE RESTRICT
);

-- PIX Payment Table - Brazilian PIX payment details
-- SIMPLIFIED VERSION - 2025-12-22
-- Merged webhook tracking and split calculation into this table for MVP simplicity
CREATE TABLE pagamento_pix(
    id SERIAL PRIMARY KEY,
    compra_id INT NOT NULL UNIQUE,
    
    -- PIX payment details
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    qr_code_text TEXT,
    qr_code_image_url VARCHAR(500),
    txid VARCHAR(100) UNIQUE,
    end_to_end_id VARCHAR(100),
    pix_amount DECIMAL(14, 4) NOT NULL,
    pix_status VARCHAR(50) DEFAULT 'pending',
    expires_at TIMESTAMP(3),
    paid_at TIMESTAMP(3),
    
    -- Split tracking (simplified - no separate table needed)
    seller_amount DECIMAL(14, 4),
    platform_amount DECIMAL(14, 4),
    splits JSONB, -- Store detailed split info: {"seller": 85.00, "platform": 15.00, "commission_percent": 15.00}
    
    -- Webhook tracking (simplified - no separate table needed)
    last_webhook_type VARCHAR(50),
    last_webhook_payload JSONB,
    last_webhook_at TIMESTAMP(3),
    webhook_count INT DEFAULT 0,
    
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_pagamento_pix_compra
        FOREIGN KEY (compra_id)
        REFERENCES compra(id)
        ON DELETE CASCADE
);

-- NOTE: fk_post_tipo constraint removed because post.tipo is VARCHAR, not a foreign key
-- The tipo field stores the type as a string value directly

ALTER TABLE post ADD CONSTRAINT fk_post_unidade FOREIGN KEY (unidade_id) REFERENCES post_unidade(id) ON DELETE RESTRICT;

-- =============================================================================
-- INDEXES FOR PERFORMANCE
-- =============================================================================

-- Session indexes
CREATE UNIQUE INDEX sessao_token_key ON sessao(token);

-- Activity log indexes
CREATE INDEX idx_user_activity_log_usuario_id ON user_activity_log(usuario_id);
CREATE INDEX idx_user_activity_log_sessao_detail_id ON user_activity_log(sessao_detail_id);
CREATE INDEX idx_user_activity_log_timestamp ON user_activity_log(timestamp);
CREATE INDEX idx_user_activity_log_table_name ON user_activity_log(table_name);
CREATE INDEX idx_user_activity_log_table_id ON user_activity_log(table_id);
CREATE INDEX idx_user_activity_log_status_code ON user_activity_log(status_code);
CREATE INDEX idx_user_activity_log_usuario_timestamp ON user_activity_log(usuario_id, timestamp);
CREATE INDEX idx_user_activity_log_table_lookup ON user_activity_log(table_name, table_id);

-- Post indexes (tables exist, indexes OK)
-- CREATE INDEX idx_post_descricao_post_id ON post_descricao(post_id);
-- CREATE INDEX idx_post_descricao_timestamp ON post_descricao(timestamp);
-- CREATE INDEX idx_post_descricao_modified_by ON post_descricao(modified_by);
-- CREATE INDEX idx_post_nome_post_id ON post_nome(post_id);
-- CREATE INDEX idx_post_nome_timestamp ON post_nome(timestamp);
-- CREATE INDEX idx_post_nome_modified_by ON post_nome(modified_by);
-- CREATE INDEX idx_post_preco_final_post_id ON post_preco_final(post_id);
-- CREATE INDEX idx_post_preco_final_timestamp ON post_preco_final(timestamp);
-- CREATE INDEX idx_post_preco_final_modified_by ON post_preco_final(modified_by);
-- 
-- CREATE INDEX idx_post_preco_produtor_post_id ON post_preco_produtor(post_id);
-- CREATE INDEX idx_post_preco_produtor_timestamp ON post_preco_produtor(timestamp);
-- CREATE INDEX idx_post_preco_produtor_modified_by ON post_preco_produtor(modified_by);
-- 
-- CREATE INDEX idx_post_tag_tag_id ON post_tag(tag_id);
-- CREATE INDEX idx_post_tag_post_id ON post_tag(post_id);
-- CREATE INDEX idx_post_tag_timestamp ON post_tag(timestamp);
-- CREATE INDEX idx_post_tag_tagged_by ON post_tag(tagged_by);

-- Image indexes
CREATE INDEX idx_imagem_uploaded_by ON imagem(uploaded_by);
CREATE INDEX idx_imagem_uploaded_at ON imagem(uploaded_at);
CREATE INDEX idx_imagem_mime_type ON imagem(mime_type);
CREATE INDEX idx_imagem_file_size ON imagem(file_size);

CREATE INDEX idx_usuario_imagem_usuario_id ON usuario_imagem(usuario_id);
CREATE INDEX idx_usuario_imagem_imagem_id ON usuario_imagem(imagem_id);
CREATE INDEX idx_usuario_imagem_timestamp ON usuario_imagem(timestamp);
CREATE INDEX idx_usuario_imagem_on_display ON usuario_imagem(on_display);

-- CREATE INDEX idx_post_imagem_post_id ON post_imagem(post_id);
-- CREATE INDEX idx_post_imagem_imagem_id ON post_imagem(imagem_id);
-- CREATE INDEX idx_post_imagem_timestamp ON post_imagem(timestamp);
-- CREATE INDEX idx_post_imagem_modified_by ON post_imagem(modified_by);
-- CREATE INDEX idx_post_imagem_on_display ON post_imagem(on_display);

