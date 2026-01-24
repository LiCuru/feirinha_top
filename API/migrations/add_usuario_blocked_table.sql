-- Create usuario_blocked table for user blocking feature
CREATE TABLE IF NOT EXISTS usuario_blocked (
    blocker_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id)
);

-- Add index for better query performance
CREATE INDEX IF NOT EXISTS idx_usuario_blocked_blocker ON usuario_blocked(blocker_id);
CREATE INDEX IF NOT EXISTS idx_usuario_blocked_blocked ON usuario_blocked(blocked_id);
