-- Migração: histórico APPEND-ONLY de comprovantes do Pix manual.
--
-- Antes, o comprovante era um slot único em pagamento_pix
-- (comprovante_imagem_id / comprovante_enviado_em) — trocar sobrescrevia.
-- Agora cada anexo vira uma linha em pagamento_pix_comprovante; o que existia
-- na hora da baixa (enviado_em <= paid_at) é o que o vendedor conferiu e fica
-- imutável por construção. O slot antigo permanece como ponteiro para o MAIS
-- RECENTE (é ele que alimenta o "tem comprovante?" barato das listas).
--
-- Aplicar com (ver db-schema-apply workflow — nunca `prisma db push`):
--   npx prisma db execute --file banco_de_dados/migracao_comprovante_historico.sql
--
-- Idempotente: CREATE IF NOT EXISTS + backfill com NOT EXISTS.

CREATE TABLE IF NOT EXISTS pagamento_pix_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pagamento_pix_id UUID NOT NULL,
    imagem_id UUID,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ppc_pagamento_pix_id
        FOREIGN KEY (pagamento_pix_id) REFERENCES pagamento_pix(id) ON DELETE CASCADE,
    CONSTRAINT fk_ppc_imagem_id
        FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pagamento_pix_comprovante_pagamento
    ON pagamento_pix_comprovante (pagamento_pix_id, enviado_em DESC);

COMMENT ON TABLE pagamento_pix_comprovante IS 'Histórico append-only dos comprovantes Pix anexados pelo comprador (modo manual). A linha vigente na baixa é a conferida pelo vendedor.';

-- Backfill: o comprovante único vigente vira a primeira linha do histórico.
INSERT INTO pagamento_pix_comprovante (pagamento_pix_id, imagem_id, enviado_em)
SELECT p.id, p.comprovante_imagem_id, COALESCE(p.comprovante_enviado_em, CURRENT_TIMESTAMP)
FROM pagamento_pix p
WHERE p.comprovante_imagem_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM pagamento_pix_comprovante x WHERE x.pagamento_pix_id = p.id
  );
