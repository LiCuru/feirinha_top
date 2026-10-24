-- 2026-10-23 — Horas trabalhadas no ANÚNCIO e na lente do grupo.
--
-- O card de Finanças é o anúncio (D67), mas trabalho_registro só apontava
-- espécie / produto artesanal — a linha do anúncio ficava sem "+ hr trabalhada".
-- Coluna nova produto_venda_id (um só alvo entre os três) e, com ela, a lente do
-- grupo passa a registrar horas: são as horas DO MEMBRO (created_by) no anúncio
-- do grupo, e a face "Minhas finanças" deriva o R$/h do quinhão dele.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE trabalho_registro ADD COLUMN IF NOT EXISTS produto_venda_id UUID;

ALTER TABLE trabalho_registro DROP CONSTRAINT IF EXISTS chk_trabalho_registro_alvo;
ALTER TABLE trabalho_registro ADD CONSTRAINT chk_trabalho_registro_alvo CHECK (
    (CASE WHEN especie_id IS NOT NULL THEN 1 ELSE 0 END
     + CASE WHEN produto_artesanal_id IS NOT NULL THEN 1 ELSE 0 END
     + CASE WHEN produto_venda_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
    AND (especie_id IS NOT NULL OR produto_artesanal_id IS NOT NULL OR produto_venda_id IS NOT NULL OR atividade_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_trabalho_registro_produto_venda_id ON trabalho_registro (produto_venda_id) WHERE produto_venda_id IS NOT NULL;

ALTER TABLE trabalho_registro DROP CONSTRAINT IF EXISTS fk_trabalho_registro_produto_venda_id;
ALTER TABLE trabalho_registro ADD CONSTRAINT fk_trabalho_registro_produto_venda_id
    FOREIGN KEY (produto_venda_id) REFERENCES produto_venda(id) ON DELETE CASCADE;

COMMENT ON COLUMN trabalho_registro.produto_venda_id IS 'Target anúncio (2026-10-23): the Finanças card is the anúncio (D67); under the grupo lens these are the MEMBER''s own hours (created_by) on the grupo''s anúncio — the "Minhas finanças" face derives R$/h from their quinhão.';
