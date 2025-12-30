-- =============================================================================
-- MIGRATION: Refactor Session Tracking
-- =============================================================================
-- This migration removes device tracking fields from sessao table and creates
-- two new tables for detailed session and activity tracking
-- =============================================================================

-- Step 1: Create new tables
-- =============================================================================

-- Sessao Detail Table - Detailed session tracking with device and location info
CREATE TABLE IF NOT EXISTS sessao_detail (
    id BIGSERIAL PRIMARY KEY,
    sessao_id TEXT NOT NULL,
    usuario_id INTEGER NOT NULL,
    ip_country VARCHAR(100),
    ip_region VARCHAR(100),
    ip_city VARCHAR(100),
    device_type VARCHAR(100),
    browser_family VARCHAR(100),
    operating_system VARCHAR(100),
    login_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_time TIMESTAMP(3),
    last_activity_time TIMESTAMP(3),
    session_duration_seconds INTEGER,

    CONSTRAINT fk_sessao_detail_sessao
        FOREIGN KEY (sessao_id)
        REFERENCES sessao(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_sessao_detail_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);

-- Create indexes for sessao_detail
CREATE INDEX IF NOT EXISTS idx_sessao_detail_sessao_id ON sessao_detail(sessao_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_usuario_id ON sessao_detail(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_login_time ON sessao_detail(login_time);

-- User Activity Log Table - Detailed activity tracking
CREATE TABLE IF NOT EXISTS user_activity_log (
    id BIGSERIAL PRIMARY KEY,
    sessao_detail_id BIGINT,
    usuario_id INTEGER NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    action_type VARCHAR(100),
    resource_type VARCHAR(100),
    resource_id INTEGER,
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

-- Create indexes for user_activity_log
CREATE INDEX IF NOT EXISTS idx_activity_log_sessao_detail_id ON user_activity_log(sessao_detail_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_usuario_id ON user_activity_log(usuario_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_timestamp ON user_activity_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_activity_log_action_type ON user_activity_log(action_type);
CREATE INDEX IF NOT EXISTS idx_activity_log_resource ON user_activity_log(resource_type, resource_id);

-- Step 2: Migrate existing data (if needed)
-- =============================================================================
-- Note: If you have existing sessions with device data, you can migrate them here
-- For now, we'll just note that existing sessions will not have detail records

-- Step 3: Remove device tracking columns from sessao table
-- =============================================================================

ALTER TABLE sessao DROP COLUMN IF EXISTS device_type;
ALTER TABLE sessao DROP COLUMN IF EXISTS device_platform;
ALTER TABLE sessao DROP COLUMN IF EXISTS device_name;
ALTER TABLE sessao DROP COLUMN IF EXISTS browser_name;

-- =============================================================================
-- MIGRATION COMPLETE
-- =============================================================================

-- Verification queries:
-- SELECT COUNT(*) FROM sessao_detail;
-- SELECT COUNT(*) FROM user_activity_log;
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'sessao';
