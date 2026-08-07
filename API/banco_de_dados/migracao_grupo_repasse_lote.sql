-- Repasse grupo→produtor em lote (rateio do Pix manual): lote pago pelo
-- admin financeiro do grupo, comprovante append-only, confirmação do produtor.
-- Idempotente — seguro rodar mais de uma vez.
-- Aplicar com: npx prisma db execute --file banco_de_dados/migracao_grupo_repasse_lote.sql

CREATE TABLE IF NOT EXISTS grupo_repasse_lote (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    produtor_id UUID NOT NULL,
    valor DECIMAL(14,2) NOT NULL,
    observacao TEXT,
    pago_por UUID NOT NULL,
    pago_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    confirmado_em TIMESTAMP(3)
);

CREATE INDEX IF NOT EXISTS idx_grupo_repasse_lote_grupo ON grupo_repasse_lote (grupo_id, pago_em DESC);
CREATE INDEX IF NOT EXISTS idx_grupo_repasse_lote_produtor ON grupo_repasse_lote (produtor_id, confirmado_em);

CREATE TABLE IF NOT EXISTS grupo_repasse_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lote_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_grupo_repasse_comprovante_lote ON grupo_repasse_comprovante (lote_id, enviado_em DESC);

ALTER TABLE repasse ADD COLUMN IF NOT EXISTS lote_id UUID;
CREATE INDEX IF NOT EXISTS idx_repasse_lote ON repasse (lote_id);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fk_grupo_repasse_lote_grupo') THEN
        ALTER TABLE grupo_repasse_lote ADD CONSTRAINT fk_grupo_repasse_lote_grupo
            FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fk_grupo_repasse_lote_produtor') THEN
        ALTER TABLE grupo_repasse_lote ADD CONSTRAINT fk_grupo_repasse_lote_produtor
            FOREIGN KEY (produtor_id) REFERENCES usuario (id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fk_grupo_repasse_comprovante_lote') THEN
        ALTER TABLE grupo_repasse_comprovante ADD CONSTRAINT fk_grupo_repasse_comprovante_lote
            FOREIGN KEY (lote_id) REFERENCES grupo_repasse_lote (id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fk_repasse_lote') THEN
        ALTER TABLE repasse ADD CONSTRAINT fk_repasse_lote
            FOREIGN KEY (lote_id) REFERENCES grupo_repasse_lote (id) ON DELETE SET NULL;
    END IF;
END $$;
