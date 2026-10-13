-- 2026-10-12 — Remoção de "Dicas de cultivo" (D63).
--
-- Saem as dicas colaborativas por espécie, a discussão botânica e o papel de
-- revisor botânico (funcionalidade de plataforma `revisor_botanico`). O
-- perfil da espécie deixou de existir como tela. Também em
-- banco_de_dados/criacao_das_tabelas.sql.

DROP TABLE IF EXISTS botanical_discussao;
DROP TABLE IF EXISTS especie_dicas_cultivo;

DELETE FROM usuario_funcionalidade_acesso
 WHERE funcionalidade_id IN (SELECT id FROM funcionalidade WHERE funcionalidade = 'revisor_botanico');
DELETE FROM grupo_usuario_funcionalidade_acesso
 WHERE funcionalidade_id IN (SELECT id FROM funcionalidade WHERE funcionalidade = 'revisor_botanico');
DELETE FROM funcionalidade WHERE funcionalidade = 'revisor_botanico';
