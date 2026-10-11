-- 2026-10-11 — Atividade com tipo ÚNICO: 'producao' (D60).
--
-- Os três tipos (plantio / colheita / fabricacao) confundiam quem registra:
-- a pessoa tinha que escolher uma categoria antes de anotar o que fez. Todas
-- as linhas viram 'producao'; `subtipo` continua como rótulo livre opcional.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE atividade DROP CONSTRAINT IF EXISTS atividade_tipo_check;
UPDATE atividade SET tipo = 'producao' WHERE tipo <> 'producao';
ALTER TABLE atividade ADD CONSTRAINT atividade_tipo_check CHECK (tipo IN ('producao'));
