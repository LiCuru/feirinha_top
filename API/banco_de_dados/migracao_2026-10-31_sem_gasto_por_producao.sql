-- 2026-10-31 (D75) — Sai o gasto por produção; os já pendurados vão embora.
--
-- Decisão da operadora depois de percorrer a jornada de finanças: "vincular
-- gasto com produção é overengineering, mas a parte de gastos na aba de
-- Finanças é essencial". A forma "gasto de produção" do ledger unificado era
-- a linha tipo 'gasto' presa a uma atividade (produção) ou a uma planta, SEM
-- card (sem espécie, produto, anúncio nem categoria). As rotas
-- /auth/atividades|plantas/:id/gastos, o CRUD e o restore dessa forma saíram
-- da API; este script remove as linhas já gravadas (vivas ou na lixeira) e
-- solta de qualquer produção os gastos manuais que ainda apontassem para uma.
-- As fotos de comprovante caem em cascata (fk_atividade_financeira_imagem_atividade_id).
--
-- As colunas atividade_id e planta_ou_semente_id FICAM: o ganho manual ainda
-- se liga a uma produção (venda de um lote) e as migrações de produção
-- (pessoa → grupo, planta → produto) ainda as leem.
-- Nada muda em banco_de_dados/criacao_das_tabelas.sql (só dados).

DELETE FROM atividade_financeira
WHERE tipo = 'gasto'
  AND especie_id IS NULL
  AND produto_artesanal_id IS NULL
  AND produto_venda_id IS NULL
  AND atividade_avulsa_id IS NULL
  AND (atividade_id IS NOT NULL OR planta_ou_semente_id IS NOT NULL);

UPDATE atividade_financeira
SET atividade_id = NULL, planta_ou_semente_id = NULL
WHERE tipo = 'gasto'
  AND (atividade_id IS NOT NULL OR planta_ou_semente_id IS NOT NULL);
