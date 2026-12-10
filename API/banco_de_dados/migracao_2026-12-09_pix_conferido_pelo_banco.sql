-- 2026-12-09 (D123): Pix conferido pelo banco, para UM grupo, ligado por quem
-- faz o deploy.
--
-- Quem instala a feirinha pode ligar, por variável de ambiente
-- (PIX_BANCO_*), a conta bancária de um grupo: os pedidos desse grupo passam
-- a nascer como cobrança na API Pix do banco dele, e o sistema pergunta ao
-- banco se a cobrança foi paga. Os demais pedidos continuam com o Pix
-- estático + comprovante + baixa de quem vende.
--
--   pagamento_pix.cobranca_banco
--       NULL = Pix estático (o caso comum). 'bacen' = a cobrança foi criada
--       na API Pix do banco do grupo com o nosso txid; é nela que a varredura
--       pergunta "já pagou?".
--   pagamento_pix.cobranca_banco_encerrada_em
--       quando o sistema deu a cobrança por encerrada no banco: paga e
--       conferida, removida depois de um cancelamento, ou vencida. Enquanto
--       NULL num pedido que já saiu de 'pending', a varredura ainda precisa
--       remover a cobrança (para ninguém pagar um pedido cancelado).
--
-- Aditiva. Reverter: ALTER TABLE pagamento_pix DROP COLUMN cobranca_banco,
-- DROP COLUMN cobranca_banco_encerrada_em.

ALTER TABLE pagamento_pix ADD COLUMN cobranca_banco VARCHAR(20);
ALTER TABLE pagamento_pix ADD COLUMN cobranca_banco_encerrada_em TIMESTAMP(3);
CREATE INDEX idx_pagamento_pix_cobranca_banco_aberta
    ON pagamento_pix (created_at)
    WHERE cobranca_banco IS NOT NULL AND cobranca_banco_encerrada_em IS NULL;
