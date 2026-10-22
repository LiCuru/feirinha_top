-- 2026-10-14 — "De quem é" na atividade avulsa (categoria do ledger).
--
-- Planta, produto artesanal, anúncio e lançamento já tinham
-- responsavel_pessoa_id (D42). A atividade avulsa — o terceiro tipo do
-- "+ produção" de Finanças — não tinha dono próprio: os donos do card eram
-- só os dos lançamentos. Agora a categoria tem a sua pessoa, trocável pelo
-- card (PUT /gastos/atividades-avulsas/:id/responsavel), e o filtro
-- "De quem é" das finanças do grupo e a face "Minhas finanças" da lente
-- (dono = eu) usam esse dono como herança dos lançamentos sem responsável.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE atividade_avulsa ADD COLUMN IF NOT EXISTS responsavel_pessoa_id UUID;

ALTER TABLE atividade_avulsa DROP CONSTRAINT IF EXISTS fk_atividade_avulsa_responsavel;
ALTER TABLE atividade_avulsa
    ADD CONSTRAINT fk_atividade_avulsa_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_atividade_avulsa_responsavel ON atividade_avulsa (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;

COMMENT ON COLUMN atividade_avulsa.responsavel_pessoa_id IS 'De quem é a atividade avulsa (grupo_pessoa); NULL = do grupo. Só com grupo_id. Lançamentos sem responsável próprio herdam este no filtro "de quem é" (2026-10-14).';
