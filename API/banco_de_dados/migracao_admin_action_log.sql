-- migracao_admin_action_log.sql
-- Dedicated audit trail for privileged operator actions (BE-04 / BE-14).
-- The generic user_activity_log only records endpoint + method + touched table;
-- destructive admin actions need the actor, the target, a mandatory reason, and
-- structured before/after context. Apply with:
--   npx prisma db execute --file banco_de_dados/migracao_admin_action_log.sql --schema prisma/schema.prisma

CREATE TABLE IF NOT EXISTS admin_action_log (
    id           uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id     uuid         NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
    action       varchar(64)  NOT NULL,
    target_type  varchar(64),
    target_id    varchar(255),
    reason       varchar(500),
    metadata     jsonb,
    ip_address   varchar(64),
    created_at   timestamp(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_action_log_admin_created_idx
    ON admin_action_log (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_action_log_target_idx
    ON admin_action_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS admin_action_log_created_idx
    ON admin_action_log (created_at DESC);
