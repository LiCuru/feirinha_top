-- 2026-11-09 (D89) — As horas saem da prestação de contas.
--
-- A D79 mostrava as horas trabalhadas do grupo da plataforma a qualquer pessoa
-- logada, e a D88 (do mesmo dia) pôs o nome atrás de uma autorização em
-- usuario.prestacao_contas_mostra_nome. Decisão da operadora: hora é anotação
-- que a própria pessoa digita, ninguém confere; exposta como "prestação de
-- contas" abre mais brecha para má-fé do que informa. As horas ficam só em
-- "Minhas finanças" (lente pessoal e lente de grupo), visíveis a quem as fez.
--
-- A coluna da D88 deixa de existir. A migração que a criava nunca foi
-- commitada; este arquivo só limpa o banco de quem chegou a aplicá-la (dev).
-- Também em banco_de_dados/criacao_das_tabelas.sql (coluna removida).

ALTER TABLE usuario DROP COLUMN IF EXISTS prestacao_contas_mostra_nome;
