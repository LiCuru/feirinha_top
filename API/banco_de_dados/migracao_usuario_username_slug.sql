-- Migração ADITIVA (2026-09-08): histórico do @username para auditoria.
-- Para a instância dev com dados reais (tunnel) — nunca rebuild lá. Idempotente.
-- O canônico continua sendo criacao_das_tabelas.sql (ambientes novos nascem com a tabela).
CREATE TABLE IF NOT EXISTS usuario_username_slug (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    username_slug VARCHAR(100) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    origem VARCHAR(20) NOT NULL DEFAULT 'alteracao'
        CHECK (origem IN ('alteracao', 'backfill')),
    registrado_por UUID
);
CREATE INDEX IF NOT EXISTS idx_usuario_username_slug_usuario ON usuario_username_slug (usuario_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_username_slug_slug ON usuario_username_slug (username_slug, timestamp DESC);
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_usuario_username_slug_usuario_id') THEN
        ALTER TABLE usuario_username_slug ADD CONSTRAINT fk_usuario_username_slug_usuario_id
            FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_usuario_username_slug_registrado_por') THEN
        ALTER TABLE usuario_username_slug ADD CONSTRAINT fk_usuario_username_slug_registrado_por
            FOREIGN KEY (registrado_por) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
END $$;
-- Backfill: o @ atual de cada conta vira a primeira linha (origem 'backfill' —
-- o instante real em que foi definido é desconhecido; o timestamp é o desta migração).
INSERT INTO usuario_username_slug (usuario_id, username_slug, origem)
SELECT u.id, u.username_slug, 'backfill'
FROM usuario u
WHERE u.username_slug IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM usuario_username_slug h WHERE h.usuario_id = u.id);
