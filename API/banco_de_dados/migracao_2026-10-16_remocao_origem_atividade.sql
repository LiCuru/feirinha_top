-- 2026-10-16 — Remoção do encadeamento origem → derivada das atividades.
--
-- `atividade.origem_id` (colheita → plantio, fabricação → colheita) era
-- overengineering: desde o tipo único (D60) toda atividade é "produção" e já
-- se pendura na planta / no produto artesanal, que é o agrupamento que a tela
-- mostra. Saem a coluna, a FK, o índice, as rotas /origem e /derivadas e as
-- seções "Origem" / "Derivadas" do detalhe. Também em
-- banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE atividade DROP CONSTRAINT IF EXISTS fk_atividade_origem_id;
DROP INDEX IF EXISTS idx_atividade_origem_id;
ALTER TABLE atividade DROP COLUMN IF EXISTS origem_id;
COMMENT ON TABLE atividade IS 'Produção (tipo único desde D60): uma entidade só; subtipo é rótulo livre.';
