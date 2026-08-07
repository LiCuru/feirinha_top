-- Web Push: assinaturas de notificação por navegador/dispositivo.
-- Idempotente — seguro rodar mais de uma vez.
-- Aplicar com: npx prisma db execute --file banco_de_dados/migracao_push_subscription.sql

CREATE TABLE IF NOT EXISTS push_subscription (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    endpoint VARCHAR(500) NOT NULL UNIQUE,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent VARCHAR(255),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_push_subscription_usuario ON push_subscription (usuario_id);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_push_subscription_usuario'
    ) THEN
        ALTER TABLE push_subscription
            ADD CONSTRAINT fk_push_subscription_usuario
            FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;
    END IF;
END $$;
