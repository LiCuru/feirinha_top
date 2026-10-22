-- 2026-10-16 — Finanças e Produção por ANÚNCIO (D67).
--
-- O card padrão das duas telas passa a ser o anúncio do Mercado; a produção
-- vinculada entra dentro dele. Para o "+ gasto" / "+ ganho" do card do anúncio
-- o lançamento manual ganha um alvo próprio: `produto_venda_id` (exclusivo
-- com especie_id / produto_artesanal_id). Também em
-- banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE atividade_financeira ADD COLUMN IF NOT EXISTS produto_venda_id UUID;
ALTER TABLE atividade_financeira DROP CONSTRAINT IF EXISTS fk_atividade_financeira_produto_venda_id;
ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_produto_venda_id
    FOREIGN KEY (produto_venda_id)
    REFERENCES produto_venda(id)
    ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_atividade_financeira_produto_venda_id ON atividade_financeira (produto_venda_id) WHERE produto_venda_id IS NOT NULL;
COMMENT ON COLUMN atividade_financeira.produto_venda_id IS 'Lançamento manual feito no card do anúncio (D67); exclusivo com especie_id / produto_artesanal_id. SET NULL ao apagar o anúncio.';
