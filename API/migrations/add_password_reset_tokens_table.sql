-- Migration: Add password_reset_token table
-- Purpose: Store password reset tokens in database instead of in-memory
-- Benefits: Persistence across restarts, easier auditing, automatic cleanup

CREATE TABLE IF NOT EXISTS password_reset_token (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_reset_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuarios(id)
        ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_password_reset_token_usuario_id ON password_reset_token(usuario_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_token_expires_at ON password_reset_token(expires_at);
CREATE INDEX IF NOT EXISTS idx_password_reset_token_token_hash ON password_reset_token(token_hash);

-- Comments for documentation
COMMENT ON TABLE password_reset_token IS 'Stores password reset tokens with expiry and usage tracking';
COMMENT ON COLUMN password_reset_token.token_hash IS 'SHA-256 hash of the reset token for security';
COMMENT ON COLUMN password_reset_token.used_at IS 'Timestamp when token was used (NULL = unused)';
COMMENT ON COLUMN password_reset_token.expires_at IS 'Token expiration timestamp (default 24h from creation)';
