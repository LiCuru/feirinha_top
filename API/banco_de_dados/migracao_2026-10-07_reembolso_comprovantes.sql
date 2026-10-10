-- 2026-10-07 — Histórico de comprovantes do REEMBOLSO (append-only).
-- Para bancos JÁ criados. Ambiente novo não precisa: criacao_das_tabelas.sql
-- já traz tudo. Idempotente (pode rodar duas vezes). Só adiciona.
--
-- O que entra:
--   • compra_reembolso_comprovante: cada comprovante do reembolso anexado pelo
--     vendedor vira uma linha; o anterior fica no histórico (reenvio por
--     erro no arquivo não apaga nada). compra.reembolso_comprovante_imagem_id
--     segue apontando para o mais recente.
--   • Backfill: o comprovante já anexado (slot único) vira a primeira linha.

BEGIN;

CREATE TABLE IF NOT EXISTS compra_reembolso_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    imagem_id UUID,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    enviado_por UUID,
    e2e_id VARCHAR(32)
);
CREATE INDEX IF NOT EXISTS idx_compra_reembolso_comprovante_compra
    ON compra_reembolso_comprovante (compra_id, enviado_em DESC);
COMMENT ON TABLE compra_reembolso_comprovante IS 'Histórico append-only dos comprovantes do reembolso anexados pelo vendedor (Pix devolvido por fora). A linha mais recente é a vigente.';

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_crc_compra_id') THEN
        ALTER TABLE compra_reembolso_comprovante ADD CONSTRAINT fk_crc_compra_id FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_crc_imagem_id') THEN
        ALTER TABLE compra_reembolso_comprovante ADD CONSTRAINT fk_crc_imagem_id FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_crc_enviado_por') THEN
        ALTER TABLE compra_reembolso_comprovante ADD CONSTRAINT fk_crc_enviado_por FOREIGN KEY (enviado_por) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Backfill: o slot único vira a primeira linha do histórico (uma vez só).
INSERT INTO compra_reembolso_comprovante (compra_id, imagem_id, enviado_em, enviado_por, e2e_id)
SELECT c.id, c.reembolso_comprovante_imagem_id, COALESCE(c.reembolso_comprovante_em, CURRENT_TIMESTAMP), c.usuario_vendedor_id, c.reembolso_e2e_id
FROM compra c
WHERE c.reembolso_comprovante_imagem_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM compra_reembolso_comprovante r WHERE r.compra_id = c.id);

COMMIT;
