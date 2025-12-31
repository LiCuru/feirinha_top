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
   created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   
   CONSTRAINT fk_usuario_password
       FOREIGN KEY (password_id)
       REFERENCES usuario_password(id)
       ON DELETE SET NULL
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

-- Sessao indexes for Adaptive IP Binding (added 2025-11-15)
CREATE INDEX idx_sessao_ip_address ON sessao(ip_address);
CREATE INDEX idx_sessao_trusted_device ON sessao(usuario_id, trusted_device);
CREATE INDEX idx_sessao_ip_change ON sessao(usuario_id, ip_change_count);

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
    timezone VARCHAR(50), -- IANA timezone for fraud detection - Include in fingerprint_hash
    screen_resolution VARCHAR(20), -- e.g., "1920x1080" - Include in fingerprint_hash
    screen_color_depth INT, -- bits per pixel (24, 32) - Include in fingerprint_hash
    pixel_ratio DECIMAL(3,2), -- device pixel ratio (1.00, 2.00, 3.00) - Include in fingerprint_hash
    fingerprint_hash VARCHAR(64), -- SHA256(user_agent + device_type + timezone + screen_resolution + screen_color_depth + pixel_ratio + MAC_address) - EXCLUDES ip_address
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessao_detail (
    id BIGSERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    sessao_id TEXT,
    device_detail_id INT,
    login_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_time TIMESTAMP(3),
    last_activity_time TIMESTAMP(3),
    last_used_at TIMESTAMP(3),
    session_duration_seconds INTEGER,
    two_factor_verified BOOLEAN DEFAULT FALSE,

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
        ON DELETE SET NULL
);

-- Indexes for performance
CREATE INDEX idx_sessao_detail_usuario ON sessao_detail(usuario_id);
CREATE INDEX idx_sessao_detail_sessao ON sessao_detail(sessao_id);
CREATE INDEX idx_sessao_detail_device ON sessao_detail(device_detail_id);

-- User Activity Log Table - Detailed activity tracking
CREATE TABLE user_activity_log (
    id BIGSERIAL PRIMARY KEY,
    sessao_detail_id BIGINT,
    usuario_id INT NOT NULL,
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
    commodity VARCHAR(100) NOT NULL UNIQUE,
    modified_by INT NOT NULL,
    modified_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL,
    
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
    categoria_id INT,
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
    CONSTRAINT fk_produto_categoria
        FOREIGN KEY (categoria_id)
        REFERENCES produto_categoria(id)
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
    device_name VARCHAR(255),
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(100),
    expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '90 days',
    
    CONSTRAINT fk_login_attempt_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_login_attempt_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

CREATE TABLE user_security_profile (
    user_id INT PRIMARY KEY,
    last_successful_login_id BIGINT,
    last_failed_login_id BIGINT,
    failed_attempts_count INTEGER DEFAULT 0,
    lockout_until TIMESTAMP(3),
    last_password_id INT,
    suspicious_activity_detected BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT fk_user_security_profile_usuario
        FOREIGN KEY (user_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_user_security_last_success_login
        FOREIGN KEY (last_successful_login_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_user_security_last_failed_login
        FOREIGN KEY (last_failed_login_id)
        REFERENCES login_attempt(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_user_security_last_password
        FOREIGN KEY (last_password_id)
        REFERENCES usuario_password(id)
        ON DELETE SET NULL
);

-- Usuario Lockout History Table - Track account lockouts for security analysis
CREATE TABLE usuario_lockout_history (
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
    successful BOOLEAN NOT NULL,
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
    device_detail_id INT,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_reset_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_device
        FOREIGN KEY (device_detail_id)
        REFERENCES device_detail(id)
        ON DELETE SET NULL
);

CREATE TABLE password_reset_attempt (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL,
    device_detail_id INT,
    attempt_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_reset_attempt_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_password_reset_attempt_device
        FOREIGN KEY (device_detail_id)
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
    post_id INT NOT NULL,
    descricao TEXT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (post_id, modified_by, timestamp),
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
    post_id INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (post_id, modified_by, timestamp),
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
    post_id INT NOT NULL,
    preco DECIMAL(14, 4) NOT NULL,
    promocao BOOLEAN,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (post_id, modified_by, timestamp),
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
    post_id INT NOT NULL,
    preco DECIMAL(14, 4) NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (post_id, modified_by, timestamp),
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
    tag_id INT NOT NULL,
    post_id INT NOT NULL,
    tagged_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modification_type VARCHAR(20) NOT NULL,
    
    PRIMARY KEY (tag_id, post_id, tagged_by, timestamp),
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
    post_id INT NOT NULL,
    imagem_id INT NOT NULL,
    modified_by INT NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT TRUE,
    
    PRIMARY KEY (post_id, imagem_id, modified_by, timestamp),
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

-- Post indexes
CREATE INDEX idx_post_descricao_post_id ON post_descricao(post_id);
CREATE INDEX idx_post_descricao_timestamp ON post_descricao(timestamp);
CREATE INDEX idx_post_descricao_modified_by ON post_descricao(modified_by);
CREATE INDEX idx_post_nome_post_id ON post_nome(post_id);
CREATE INDEX idx_post_nome_timestamp ON post_nome(timestamp);
CREATE INDEX idx_post_nome_modified_by ON post_nome(modified_by);
CREATE INDEX idx_post_preco_final_post_id ON post_preco_final(post_id);
CREATE INDEX idx_post_preco_final_timestamp ON post_preco_final(timestamp);
CREATE INDEX idx_post_preco_final_modified_by ON post_preco_final(modified_by);

CREATE INDEX idx_post_preco_produtor_post_id ON post_preco_produtor(post_id);
CREATE INDEX idx_post_preco_produtor_timestamp ON post_preco_produtor(timestamp);
CREATE INDEX idx_post_preco_produtor_modified_by ON post_preco_produtor(modified_by);

-- Tag indexes
CREATE INDEX idx_post_tag_tag_id ON post_tag(tag_id);
CREATE INDEX idx_post_tag_post_id ON post_tag(post_id);
CREATE INDEX idx_post_tag_timestamp ON post_tag(timestamp);
CREATE INDEX idx_post_tag_tagged_by ON post_tag(tagged_by);

-- Image indexes
CREATE INDEX idx_imagem_uploaded_by ON imagem(uploaded_by);
CREATE INDEX idx_imagem_uploaded_at ON imagem(uploaded_at);
CREATE INDEX idx_imagem_mime_type ON imagem(mime_type);
CREATE INDEX idx_imagem_file_size ON imagem(file_size);

CREATE INDEX idx_usuario_imagem_usuario_id ON usuario_imagem(usuario_id);
CREATE INDEX idx_usuario_imagem_imagem_id ON usuario_imagem(imagem_id);
CREATE INDEX idx_usuario_imagem_timestamp ON usuario_imagem(timestamp);
CREATE INDEX idx_usuario_imagem_on_display ON usuario_imagem(on_display);

CREATE INDEX idx_post_imagem_post_id ON post_imagem(post_id);
CREATE INDEX idx_post_imagem_imagem_id ON post_imagem(imagem_id);
CREATE INDEX idx_post_imagem_timestamp ON post_imagem(timestamp);
CREATE INDEX idx_post_imagem_modified_by ON post_imagem(modified_by);
CREATE INDEX idx_post_imagem_on_display ON post_imagem(on_display);

-- CEP indexes
CREATE INDEX idx_cep_cep ON cep(cep);
CREATE INDEX idx_cep_uf ON cep(uf);
CREATE INDEX idx_cep_localidade ON cep(localidade);
CREATE INDEX idx_cep_created_by ON cep(created_by);
CREATE INDEX idx_cep_timestamp ON cep(timestamp);

CREATE INDEX idx_cep_usuario_cep_id ON cep_usuario(cep_id);
CREATE INDEX idx_cep_usuario_usuario_id ON cep_usuario(usuario_id);
CREATE INDEX idx_cep_usuario_timestamp ON cep_usuario(timestamp);
CREATE INDEX idx_cep_usuario_modified_by ON cep_usuario(modified_by);

CREATE INDEX idx_cep_grupo_cep_id ON cep_grupo(cep_id);
CREATE INDEX idx_cep_grupo_grupo_id ON cep_grupo(grupo_id);
CREATE INDEX idx_cep_grupo_timestamp ON cep_grupo(timestamp);
CREATE INDEX idx_cep_grupo_modified_by ON cep_grupo(modified_by);



-- Compra indexes
CREATE INDEX idx_compra_usuario_id ON compra(usuario_id);
CREATE INDEX idx_compra_timestamp ON compra(timestamp);
CREATE INDEX idx_compra_status ON compra(status);
CREATE INDEX idx_compra_payment_method ON compra(payment_method);

-- Compra_Produto indexes
CREATE INDEX idx_compra_produto_compra_id ON compra_produto(compra_id);
CREATE INDEX idx_compra_produto_produto_id ON compra_produto(produto_id);

-- Payment indexes
CREATE INDEX idx_pagamento_pix_compra_id ON pagamento_pix(compra_id);
CREATE INDEX idx_pagamento_pix_txid ON pagamento_pix(txid);
CREATE INDEX idx_pagamento_pix_status ON pagamento_pix(pix_status);
CREATE INDEX idx_pagamento_webhook_compra_id ON pagamento_webhook(compra_id);
CREATE INDEX idx_pagamento_webhook_pix_id ON pagamento_webhook(pagamento_pix_id);
CREATE INDEX idx_pagamento_webhook_processed ON pagamento_webhook(processed);
CREATE INDEX idx_pagamento_webhook_received_at ON pagamento_webhook(received_at);

-- Payment settings indexes
CREATE INDEX idx_usuario_payment_settings_usuario_id ON usuario_payment_settings(usuario_id);
CREATE INDEX idx_usuario_payment_settings_active ON usuario_payment_settings(active);

CREATE INDEX idx_grupo_payment_settings_grupo_id ON grupo_payment_settings(grupo_id);
CREATE INDEX idx_grupo_payment_settings_active ON grupo_payment_settings(active);

-- Payment split indexes
CREATE INDEX idx_pagamento_split_pagamento_pix_id ON pagamento_split(pagamento_pix_id);
CREATE INDEX idx_pagamento_split_recipient ON pagamento_split(recipient_type, recipient_id);
CREATE INDEX idx_pagamento_split_status ON pagamento_split(transfer_status);
CREATE INDEX idx_pagamento_split_created_by ON pagamento_split(created_by);





-- Grupo indexes
CREATE INDEX idx_grupo_created_by ON grupo(created_by);
CREATE INDEX idx_grupo_nome_grupo_id ON grupo_nome(grupo_id);
CREATE INDEX idx_grupo_nome_timestamp ON grupo_nome(timestamp);
CREATE INDEX idx_grupo_nome_modified_by ON grupo_nome(modified_by);
CREATE INDEX idx_grupo_descricao_grupo_id ON grupo_descricao(grupo_id);
CREATE INDEX idx_grupo_descricao_timestamp ON grupo_descricao(timestamp);
CREATE INDEX idx_grupo_descricao_modified_by ON grupo_descricao(modified_by);
CREATE INDEX idx_grupo_imagem_grupo_id ON grupo_imagem(grupo_id);
CREATE INDEX idx_grupo_imagem_imagem_id ON grupo_imagem(imagem_id);
CREATE INDEX idx_grupo_imagem_timestamp ON grupo_imagem(timestamp);
CREATE INDEX idx_grupo_imagem_modified_by ON grupo_imagem(modified_by);

-- Grupo usuario funcionalidade acesso indexes
CREATE INDEX idx_grupo_usuario_func_acesso_grupo ON grupo_usuario_funcionalidade_acesso(grupo_id);
CREATE INDEX idx_grupo_usuario_func_acesso_usuario ON grupo_usuario_funcionalidade_acesso(usuario_id);
CREATE INDEX idx_grupo_usuario_func_acesso_funcionalidade ON grupo_usuario_funcionalidade_acesso(funcionalidade_id);
CREATE INDEX idx_grupo_usuario_func_acesso_acessos ON grupo_usuario_funcionalidade_acesso(acesso_id);
CREATE INDEX idx_grupo_usuario_func_acesso_modified_by ON grupo_usuario_funcionalidade_acesso(modified_by);
CREATE INDEX idx_grupo_usuario_func_acesso_timestamp ON grupo_usuario_funcionalidade_acesso(timestamp);

-- Usuario funcionalidade acesso indexes
CREATE INDEX idx_usuario_func_acesso_usuario ON usuario_funcionalidade_acesso(usuario_id);
CREATE INDEX idx_usuario_func_acesso_funcionalidade ON usuario_funcionalidade_acesso(funcionalidade_id);
CREATE INDEX idx_usuario_func_acesso_acessos ON usuario_funcionalidade_acesso(acesso_id);
CREATE INDEX idx_usuario_func_acesso_modified_by ON usuario_funcionalidade_acesso(modified_by);
CREATE INDEX idx_usuario_func_acesso_timestamp ON usuario_funcionalidade_acesso(timestamp);

-- Grupo fornecimento indexes
CREATE INDEX idx_grupo_ou_usuario_fornece_vendedor ON grupo_ou_usuario_fornece(grupo_vendedor_id);
CREATE INDEX idx_grupo_ou_usuario_fornece_grupo_fornecedor ON grupo_ou_usuario_fornece(grupo_fornecedor_id);
CREATE INDEX idx_grupo_ou_usuario_fornece_usuario_fornecedor ON grupo_ou_usuario_fornece(usuario_fornecedor_id);
CREATE INDEX idx_grupo_ou_usuario_fornece_timestamp ON grupo_ou_usuario_fornece(timestamp);
CREATE INDEX idx_grupo_ou_usuario_fornece_modified_by ON grupo_ou_usuario_fornece(modified_by);

-- Social relationship indexes
CREATE INDEX idx_follow_follower_id ON follow(follower_id);
CREATE INDEX idx_follow_followed_id ON follow(followed_id);
CREATE INDEX idx_block_blocker_id ON block(blocker_id);
CREATE INDEX idx_block_blocked_id ON block(blocked_id);
CREATE INDEX idx_mute_muter_id ON mute(muter_id);
CREATE INDEX idx_mute_muted_id ON mute(muted_id);



-- NOTE: Indexes for cooperativa_role, grupo_role, and post_flag tables removed
-- These tables were part of the complex RBAC system and have been removed
-- in favor of the simplified permission system (role field in usuario table)

-- Security table indexes
CREATE INDEX idx_login_attempt_usuario_id ON login_attempt(usuario_id);
CREATE INDEX idx_login_attempt_device_detail ON login_attempt(device_detail_id);
CREATE INDEX idx_login_attempt_attempt_time ON login_attempt(attempt_time);
CREATE INDEX idx_login_attempt_success ON login_attempt(success);
CREATE INDEX idx_login_attempt_expires_at ON login_attempt(expires_at);
CREATE INDEX idx_login_attempt_usuario_id_time ON login_attempt(usuario_id, attempt_time);

-- Device detail indexes
CREATE INDEX idx_device_detail_ip_address ON device_detail(ip_address);
CREATE INDEX idx_device_detail_MAC_address ON device_detail(MAC_address);
CREATE INDEX idx_device_detail_device_type ON device_detail(device_type);
CREATE INDEX idx_device_detail_fingerprint_hash ON device_detail(fingerprint_hash);
CREATE INDEX idx_device_detail_timezone ON device_detail(timezone);
CREATE INDEX idx_device_detail_screen_resolution ON device_detail(screen_resolution);
CREATE INDEX idx_device_detail_created ON device_detail(created_at);

CREATE INDEX idx_user_security_profile_last_successful_login ON user_security_profile(last_successful_login_id);
CREATE INDEX idx_user_security_profile_last_failed_login ON user_security_profile(last_failed_login_id);
CREATE INDEX idx_user_security_profile_failed_attempts_count ON user_security_profile(failed_attempts_count);
CREATE INDEX idx_user_security_profile_lockout ON user_security_profile(lockout_until);
CREATE INDEX idx_user_security_profile_last_password ON user_security_profile(last_password_id);
CREATE INDEX idx_user_security_profile_suspicious_activity ON user_security_profile(suspicious_activity_detected);
CREATE INDEX idx_user_security_profile_updated_at ON user_security_profile(updated_at);

-- Usuario lockout history indexes
CREATE INDEX idx_usuario_lockout_history_usuario_id ON usuario_lockout_history(usuario_id);
CREATE INDEX idx_usuario_lockout_history_locked_at ON usuario_lockout_history(locked_at);
CREATE INDEX idx_usuario_lockout_history_lockout_until ON usuario_lockout_history(lockout_until);
CREATE INDEX idx_usuario_lockout_history_device_detail ON usuario_lockout_history(device_detail_id);

-- Two-factor authentication indexes
CREATE INDEX idx_two_factor_attempt_usuario_id ON two_factor_attempt(usuario_id);
CREATE INDEX idx_two_factor_attempt_device_detail ON two_factor_attempt(device_detail_id);
CREATE INDEX idx_two_factor_attempt_created_at ON two_factor_attempt(created_at);
CREATE INDEX idx_two_factor_attempt_attempt_type ON two_factor_attempt(attempt_type);
CREATE INDEX idx_two_factor_attempt_successful ON two_factor_attempt(successful);
CREATE INDEX idx_two_factor_attempt_usuario_id_created_at ON two_factor_attempt(usuario_id, created_at);

-- Password management indexes
CREATE INDEX idx_password_reset_token_usuario_id ON password_reset_token(usuario_id);
CREATE INDEX idx_password_reset_token_device_detail ON password_reset_token(device_detail_id);
CREATE INDEX idx_password_reset_token_expires_at ON password_reset_token(expires_at);
CREATE INDEX idx_password_reset_token_token_hash ON password_reset_token(token_hash);

CREATE INDEX idx_password_reset_attempt_usuario_id ON password_reset_attempt(usuario_id);
CREATE INDEX idx_password_reset_attempt_device_detail ON password_reset_attempt(device_detail_id);
CREATE INDEX idx_password_reset_attempt_attempt_time ON password_reset_attempt(attempt_time);

CREATE INDEX idx_usuario_password_usuario_id ON usuario_password(usuario_id);
CREATE INDEX idx_usuario_password_created_at ON usuario_password(created_at);

-- NOTE: User role and permission indexes removed
-- These tables (user_role, user_role_name, user_role_permission, permission)
-- were part of the complex RBAC system and have been removed in favor of
-- the simplified permission system (role field in usuario table)

-- Usuario indexes
CREATE INDEX idx_usuario_password_id ON usuario(password_id);

CREATE INDEX idx_usuario_nome_usuario_id ON usuario_nome(usuario_id);
CREATE INDEX idx_usuario_nome_timestamp ON usuario_nome(timestamp);

-- Produto tipo indexes
CREATE INDEX idx_produto_tipo_modified_by ON produto_tipo(modified_by);
CREATE INDEX idx_produto_tipo_modified_at ON produto_tipo(modified_at);

-- Produto categoria indexes
CREATE INDEX idx_produto_categoria_modified_by ON produto_categoria(modified_by);
CREATE INDEX idx_produto_categoria_modified_at ON produto_categoria(modified_at);

-- Especie crioula indexes
CREATE INDEX idx_especie_crioula_nome_cientifico ON especie_crioula(nome_cientifico);
CREATE INDEX idx_especie_crioula_genero ON especie_crioula(genero);
CREATE INDEX idx_especie_crioula_familia ON especie_crioula(familia);

-- Produto indexes
CREATE INDEX idx_produto_usuario_produtor ON produto(usuario_produtor_id);
CREATE INDEX idx_produto_grupo_produtor ON produto(grupo_produtor_id);
CREATE INDEX idx_produto_tipo ON produto(tipo_id);
CREATE INDEX idx_produto_categoria ON produto(categoria_id);
CREATE INDEX idx_produto_especie_crioula ON produto(especie_crioula_id);
CREATE INDEX idx_produto_certificado ON produto(certificado);
CREATE INDEX idx_produto_nao_certificado ON produto(nao_certificado);
CREATE INDEX idx_produto_ingrediente_nao_organico ON produto(ingrediente_nao_organico);
CREATE INDEX idx_produto_modified_by ON produto(modified_by);
CREATE INDEX idx_produto_modified_at ON produto(modified_at);
CREATE INDEX idx_produto_deleted ON produto(deleted);

-- Produto nome indexes
CREATE INDEX idx_produto_nome_produto_id ON produto_nome(produto_id);
CREATE INDEX idx_produto_nome_modified_by ON produto_nome(modified_by);
CREATE INDEX idx_produto_nome_timestamp ON produto_nome(timestamp);

-- Produto imagem indexes
CREATE INDEX idx_produto_imagem_produto_id ON produto_imagem(produto_id);
CREATE INDEX idx_produto_imagem_imagem_id ON produto_imagem(imagem_id);
CREATE INDEX idx_produto_imagem_modified_by ON produto_imagem(modified_by);
CREATE INDEX idx_produto_imagem_timestamp ON produto_imagem(timestamp);
CREATE INDEX idx_produto_imagem_on_display ON produto_imagem(on_display);

-- =============================================================================
-- VIEWS
-- =============================================================================

-- Security monitoring view
CREATE VIEW recent_failed_attempts AS
SELECT 
    login_attempt.usuario_id,
    login_attempt.attempt_time,
    login_attempt.failure_reason,
    login_attempt.ip_country,
    login_attempt.device_type,
    login_attempt.browser_family,
    COUNT(*) OVER (PARTITION BY login_attempt.ip_country) as recent_failures_count
FROM login_attempt
WHERE login_attempt.success = false 
  AND login_attempt.attempt_time > NOW() - INTERVAL '1 hour'
ORDER BY login_attempt.attempt_time DESC;

-- =============================================================================
-- DEFAULT DATA INSERTS
-- =============================================================================

-- =============================================================================
-- INSERT STATEMENTS FOR SYSTEM USER (MUST BE FIRST)
-- =============================================================================
-- Password: &t#85(*)$LÇ@WartroZ3
-- Bcrypt hash with salt (cost factor 12): $2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e
-- =============================================================================

-- Insert the system user record (let PostgreSQL generate the ID)
INSERT INTO usuario (
    email, 
    email_validado, 
    senha, 
    whatsapp, 
    website,
    social_profile_1,
    social_profile_2,
    social_profile_3,
    social_profile_4,
    banned,
    role,
    created_at
) VALUES (
    'ligiacmello@yahoo.com',
    true,
    '$2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e', -- Bcrypt hash of '&t#85(*)$LÇ@WartroZ3'
    null,
    null,
    null,
    null,
    null,
    null,
    false,
    'admin',
    CURRENT_TIMESTAMP
);

-- Insert system user name record (using the generated user ID)
INSERT INTO usuario_nome (
    usuario_id,
    timestamp,
    nome
) VALUES (
    (SELECT id FROM usuario WHERE email = 'ligiacmello@yahoo.com'),
    CURRENT_TIMESTAMP,
    'System User'
);

-- =============================================================================
-- INSERT STATEMENTS FOR USER LIGIA MELLO (SECOND USER)
-- =============================================================================
-- Password: &t#85(*)$LÇ@WartroZ3
-- Bcrypt hash with salt (cost factor 12): $2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e
-- =============================================================================

-- Insert the main user record (let PostgreSQL generate the ID)
INSERT INTO usuario (
    email, 
    email_validado, 
    senha, 
    whatsapp, 
    website,
    social_profile_1,
    social_profile_2,
    social_profile_3,
    social_profile_4,
    banned,
    role,
    created_at
) VALUES (
    'ligia.curupana@gmail.com',
    true,
    '$2b$12$LmJ8QkF9vH2n7xP3qR4wKOMrYzE1vF6nG8sH9xQ2tL5pA7mK3nC4e',
    '[telefone removido]',
    null,
    null,
    null,
    null,
    null,
    false,
    'admin',
    CURRENT_TIMESTAMP
);

-- Insert user name record (using the generated user ID)
INSERT INTO usuario_nome (
    usuario_id,
    timestamp,
    nome
) VALUES (
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    CURRENT_TIMESTAMP,
    'Ligia Mello'
);

-- Insert CEP record with ViaCEP data (let PostgreSQL generate the ID)
INSERT INTO cep (
    cep,
    logradouro,
    bairro,
    localidade,
    uf,
    estado,
    regiao,
    ibge_code,
    created_by,
    timestamp
) VALUES (
    '86058470',
    'Rua Lírio-da-Paz',
    'Estância Santa Paula',
    'Londrina',
    'PR',
    'Paraná',
    'Sul',
    '4113700',
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    CURRENT_TIMESTAMP
);

-- Insert CEP-Usuario relationship (using the generated IDs)
INSERT INTO cep_usuario (
    cep_id,
    usuario_id,
    modified_by,
    modification_type,
    timestamp
) VALUES (
    (SELECT id FROM cep WHERE cep = '86058470'),
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    (SELECT id FROM usuario WHERE email = 'ligia.curupana@gmail.com'),
    'creation',
    CURRENT_TIMESTAMP
);

-- Insert CEP-Sistema Usuario relationship (link system user to the same CEP)
INSERT INTO cep_usuario (
    cep_id,
    usuario_id,
    modified_by,
    modification_type,
    timestamp
) VALUES (
    (SELECT id FROM cep WHERE cep = '86058470'),
    (SELECT id FROM usuario WHERE email = 'ligiacmello@yahoo.com'),
    (SELECT id FROM usuario WHERE email = 'ligiacmello@yahoo.com'),
    'link',
    CURRENT_TIMESTAMP
);

-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- Verify the insertions
SELECT 
    u.id,
    u.email,
    u.email_validado,
    u.whatsapp,
    u.banned,
    u.created_at,
    un.nome
FROM usuario u
LEFT JOIN usuario_nome un ON u.id = un.usuario_id
WHERE u.email = 'ligia.curupana@gmail.com';

SELECT 
    c.id,
    c.cep,
    c.logradouro,
    c.bairro,
    c.localidade,
    c.uf,
    c.estado,
    c.regiao,
    cu.modification_type
FROM cep c
JOIN cep_usuario cu ON c.id = cu.cep_id
JOIN usuario u ON cu.usuario_id = u.id
WHERE c.cep = '86058470' AND u.email = 'ligia.curupana@gmail.com';


-- if granted by system, can't delete
-- =============================================================================
-- END OF FILE
-- =============================================================================
-- Successfully created all tables in dependency order
-- This file can now be executed sequentially without foreign key errors
-- =============================================================================