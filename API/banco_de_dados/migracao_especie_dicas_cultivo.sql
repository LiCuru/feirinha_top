-- ============================================================================
-- OBSOLETA — NÃO EXECUTAR.
-- Referencia o catálogo `dado_botanico`, removido com o de-scope da coleção
-- botânica (2026-07-14). A tabela `especie_dicas_cultivo` já está no schema
-- canônico (criacao_das_tabelas.sql); para um banco vivo, use
-- scripts/rebuild-db-from-schema.sh — nunca este arquivo. Mantido só como
-- histórico da migração original.
-- ============================================================================

-- migracao_especie_dicas_cultivo.sql
--
-- Adds the "Dicas de cultivo" crowdsourced category: a YouTube video link and/or
-- a free-text cultivation tip for a species/variety. Unlike the other especie_*
-- contribution tables this is how-to guidance, not a geo-located observation, so
-- it carries no localizacao_id. Marco Legal taxonomy applies like every other
-- contribution; at least one of (video_url, texto) must be present.
--
-- Idempotent — safe to run on an existing database.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_especie_dicas_cultivo.sql

CREATE TABLE IF NOT EXISTS especie_dicas_cultivo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    especie_id UUID NOT NULL,
    variedade_id UUID,
    video_url TEXT,
    texto TEXT,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    tipo_conhecimento      VARCHAR(40) NOT NULL DEFAULT 'experiencia_pessoal'
        CHECK (tipo_conhecimento IN ('experiencia_pessoal', 'fonte_publicada')),
    fonte_citacao          TEXT,
    declaracao_marco_legal BOOLEAN NOT NULL DEFAULT FALSE,
    attestation_at         TIMESTAMP(3),

    revisor_id           UUID,
    revisor_validated_at TIMESTAMP(3),
    revisor_nota         TEXT,

    CONSTRAINT chk_especie_dicas_cultivo_has_content
        CHECK (video_url IS NOT NULL OR texto IS NOT NULL)
);

COMMENT ON TABLE especie_dicas_cultivo IS 'Crowdsourced cultivation tips (YouTube video and/or free text)';

-- Foreign keys (guarded so re-runs don't error).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_especie_dicas_cultivo_especie_id') THEN
        ALTER TABLE especie_dicas_cultivo
            ADD CONSTRAINT fk_especie_dicas_cultivo_especie_id
            FOREIGN KEY (especie_id) REFERENCES especie(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_especie_dicas_cultivo_variedade_id') THEN
        ALTER TABLE especie_dicas_cultivo
            ADD CONSTRAINT fk_especie_dicas_cultivo_variedade_id
            FOREIGN KEY (variedade_id) REFERENCES variedade(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_especie_dicas_cultivo_created_by') THEN
        ALTER TABLE especie_dicas_cultivo
            ADD CONSTRAINT fk_especie_dicas_cultivo_created_by
            FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_especie_dicas_cultivo_especie_id
    ON especie_dicas_cultivo(especie_id);
CREATE INDEX IF NOT EXISTS idx_especie_dicas_cultivo_variedade_id
    ON especie_dicas_cultivo(variedade_id) WHERE variedade_id IS NOT NULL;

-- Register the table in the catalogs so contributions get logged
-- (especie_variedade_activity_log keys on dado_botanico.nome == table name).
INSERT INTO tabela (nome) VALUES ('especie_dicas_cultivo') ON CONFLICT (nome) DO NOTHING;
INSERT INTO dado_botanico (nome) VALUES ('especie_dicas_cultivo') ON CONFLICT (nome) DO NOTHING;
