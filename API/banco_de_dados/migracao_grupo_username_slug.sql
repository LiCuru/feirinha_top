-- Migração ADITIVA (2026-09-08): histórico do @ do grupo para auditoria.
-- Para a instância dev com dados reais (tunnel) — nunca rebuild lá. Idempotente.
CREATE TABLE IF NOT EXISTS grupo_username_slug (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    username_slug VARCHAR(100) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    origem VARCHAR(20) NOT NULL DEFAULT 'alteracao'
        CHECK (origem IN ('criacao', 'alteracao', 'backfill')),
    registrado_por UUID
);
CREATE INDEX IF NOT EXISTS idx_grupo_username_slug_grupo ON grupo_username_slug (grupo_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_grupo_username_slug_slug ON grupo_username_slug (username_slug, timestamp DESC);
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_grupo_username_slug_grupo_id') THEN
        ALTER TABLE grupo_username_slug ADD CONSTRAINT fk_grupo_username_slug_grupo_id
            FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_grupo_username_slug_registrado_por') THEN
        ALTER TABLE grupo_username_slug ADD CONSTRAINT fk_grupo_username_slug_registrado_por
            FOREIGN KEY (registrado_por) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
END $$;
INSERT INTO grupo_username_slug (grupo_id, username_slug, origem)
SELECT g.id, g.username_slug, 'backfill'
FROM grupo g
WHERE g.username_slug IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM grupo_username_slug h WHERE h.grupo_id = g.id);
