-- Migration: Add password_history table
-- Purpose: Store password history to prevent password reuse
-- Security: Users cannot reuse their last N passwords

CREATE TABLE IF NOT EXISTS password_history (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL,
    senha_hash VARCHAR(100) NOT NULL,  -- bcrypt hash of the password
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_password_history_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuarios(id)
        ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_password_history_usuario_id ON password_history(usuario_id);
CREATE INDEX IF NOT EXISTS idx_password_history_created_at ON password_history(created_at);

-- Comments for documentation
COMMENT ON TABLE password_history IS 'Stores historical passwords to prevent password reuse';
COMMENT ON COLUMN password_history.senha_hash IS 'bcrypt hash of the password (same format as usuarios.senha)';
COMMENT ON COLUMN password_history.created_at IS 'When this password was set';
