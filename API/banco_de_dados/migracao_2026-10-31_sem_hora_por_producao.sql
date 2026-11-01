-- 2026-10-31 (D77): hora trabalhada não se liga mais a uma produção
-- (atividade), como o gasto em D75. O registro de horas fica pendurado só
-- no card de Finanças (anúncio, espécie ou produto artesanal). A coluna
-- trabalho_registro.atividade_id FICA (nula daqui em diante; apagar é
-- limpeza à parte); os vínculos existentes são desfeitos aqui.
--
-- No dev (31/10): 1 registro com atividade_id, todos com outro alvo — nenhum
-- registro ficou sem card, então nada é apagado.

UPDATE trabalho_registro SET atividade_id = NULL WHERE atividade_id IS NOT NULL;
