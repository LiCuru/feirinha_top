-- 2026-11-13: o identificador Pix (E2E) passa a ser único NO BANCO.
-- Os comentários das colunas já diziam "único", mas os índices eram comuns: a
-- regra era o código buscar e depois inserir, e dois pedidos com o mesmo E2E
-- no mesmo instante passavam os dois. Conferido antes: nenhum E2E repetido.
-- A unicidade ENTRE as duas tabelas (pagamento × reembolso) continua no código.
-- Idempotente. Volta: DROP dos dois índices únicos e recriar os comuns.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pagamento_pix_comprovante_e2e ON pagamento_pix_comprovante (e2e_id) WHERE e2e_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_compra_reembolso_e2e ON compra (reembolso_e2e_id) WHERE reembolso_e2e_id IS NOT NULL;
DROP INDEX IF EXISTS pagamento_pix_comprovante_e2e_id_idx;
DROP INDEX IF EXISTS compra_reembolso_e2e_id_idx;
COMMIT;
