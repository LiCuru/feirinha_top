-- 2026-10-12 — Quem pagou a postagem nos Correios numa venda de grupo.
--
-- Na baixa da postagem de uma venda de GRUPO o sistema pergunta se o membro
-- pagou do próprio bolso ('membro') ou com dinheiro do grupo ('grupo'). Do
-- bolso vira pendência de reembolso na tela Repasses do grupo (papel
-- 'entrega', valor = frete_custo_real, favorecido = quem deu a baixa).
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_custo_pago_por VARCHAR(6)
    CHECK (frete_custo_pago_por IN ('grupo', 'membro'));
