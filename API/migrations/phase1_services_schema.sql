-- Add missing columns for Phase 1 services

-- Add MAC_address if it doesn't exist
ALTER TABLE device_detail ADD COLUMN IF NOT EXISTS "MAC_address" VARCHAR(17);

-- Add installed_fonts_hash and webgl_renderer to device_detail
ALTER TABLE device_detail ADD COLUMN IF NOT EXISTS installed_fonts_hash VARCHAR(64);
ALTER TABLE device_detail ADD COLUMN IF NOT EXISTS webgl_renderer TEXT;

-- Add device_detail_id to login_attempt if it doesn't exist
ALTER TABLE login_attempt ADD COLUMN IF NOT EXISTS device_detail_id UUID;

-- Create usuario_lockout table if it doesn't exist
CREATE TABLE IF NOT EXISTS usuario_lockout (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID,
    locked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lockout_until TIMESTAMP(3) NOT NULL,
    failed_attempts_count INTEGER,
    CONSTRAINT fk_usuario_lockout_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_usuario_lockout_device FOREIGN KEY (device_detail_id) REFERENCES device_detail(id) ON DELETE SET NULL
);

-- Create indexes on usuario_lockout
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_usuario_id ON usuario_lockout(usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_lockout_until ON usuario_lockout(lockout_until);

-- Create usuario_blacklisted_device table if it doesn't exist
CREATE TABLE IF NOT EXISTS usuario_blacklisted_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usuario_blacklisted_device_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_usuario_blacklisted_device_device FOREIGN KEY (device_detail_id) REFERENCES device_detail(id) ON DELETE CASCADE,
    CONSTRAINT unique_usuario_device_blacklist UNIQUE (usuario_id, device_detail_id)
);

-- Create indexes on usuario_blacklisted_device
CREATE INDEX IF NOT EXISTS idx_usuario_blacklisted_device_usuario ON usuario_blacklisted_device(usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_blacklisted_device_device ON usuario_blacklisted_device(device_detail_id);

-- Add foreign key constraint to login_attempt if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_login_attempt_device_detail'
    ) THEN
        ALTER TABLE login_attempt 
        ADD CONSTRAINT fk_login_attempt_device_detail 
        FOREIGN KEY (device_detail_id) REFERENCES device_detail(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Create index on login_attempt.device_detail_id
CREATE INDEX IF NOT EXISTS idx_login_attempt_device_detail ON login_attempt(device_detail_id);

-- Add index on device_detail.fingerprint_hash for faster lookups
CREATE INDEX IF NOT EXISTS idx_device_detail_fingerprint ON device_detail(fingerprint_hash);
