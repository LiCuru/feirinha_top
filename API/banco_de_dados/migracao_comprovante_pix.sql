-- =============================================================================
-- MIGRAÇÃO: comprovante do Pix anexado à compra (modo PAGAMENTO_MANUAL)
-- =============================================================================
-- Data: 2026-08-04
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_comprovante_pix.sql --schema prisma/schema.prisma
--   (ou psql direto no container, ver docs/PAGAMENTO_MANUAL.md)
--
-- No modo manual o comprovante ia só pelo WhatsApp. Com estas colunas o
-- comprador anexa a foto do comprovante NA PRÓPRIA compra (upload via
-- POST /imagens, vínculo via POST /auth/compras/:id/comprovante) e o vendedor
-- vê comprovante + botão "Confirmar pagamento" no mesmo card de Vendas feitas.
-- WhatsApp continua existindo como canal alternativo.
--
-- FK sem relação Prisma (mesmo padrão de repasse.*): resolvida no service.
-- ON DELETE SET NULL: apagar a imagem não pode derrubar o pagamento.
-- =============================================================================

ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS comprovante_imagem_id UUID;
ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS comprovante_enviado_em TIMESTAMP(3);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_pagamento_pix_comprovante_imagem_id'
    ) THEN
        ALTER TABLE pagamento_pix
        ADD CONSTRAINT fk_pagamento_pix_comprovante_imagem_id
            FOREIGN KEY (comprovante_imagem_id)
            REFERENCES imagem(id)
            ON DELETE SET NULL;
    END IF;
END $$;

COMMENT ON COLUMN pagamento_pix.comprovante_imagem_id IS 'Comprovante do Pix anexado pelo comprador (modo manual). FK para imagem, sem relação Prisma — resolvida no service.';
COMMENT ON COLUMN pagamento_pix.comprovante_enviado_em IS 'Quando o comprador anexou (ou substituiu) o comprovante.';
