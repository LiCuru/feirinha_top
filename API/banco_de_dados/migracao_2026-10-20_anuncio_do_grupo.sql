-- 2026-10-20 — Anúncio "do grupo": a venda não gera repasse.
--
-- Até aqui todo anúncio de grupo tinha um produtor (a pessoa responsável ou,
-- sem ela, quem publicou), e o split da venda reservava o quinhão dele. Um
-- produto que é do grupo mesmo (cesta coletiva, mutirão) precisava de uma
-- forma de dizer isso: `do_grupo = TRUE` → sem produtor no split, a venda
-- inteira fica com o grupo, nada entra em Repasses.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS do_grupo BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN produto_venda.do_grupo IS 'Anúncio do grupo (2026-10-20): sem produtor — a venda inteira fica com o grupo, não gera quinhão nem repasse. responsavel_pessoa_id NULL sem esta flag é dado antigo = de quem publicou.';
