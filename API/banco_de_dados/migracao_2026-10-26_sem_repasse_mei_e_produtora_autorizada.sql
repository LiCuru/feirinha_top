-- 2026-10-26 — "Sem repasse" para grupo MEI + pessoa autorizada como produtora.
--
-- 1. grupo.repasse_ciclo aceita 'nenhum' (repasse_dia NULL): o grupo é um MEI
--    e todo o dinheiro das vendas já cai na conta do único produtor
--    cadastrado (a conta do MEI). Não há quinhão a repassar, não há vencimento,
--    não há atraso. Só vale com cadastro fiscal MEI (regra no serviço e no
--    gate de anunciar) e com no máximo UMA pessoa autorizada como produtora.
--
-- 2. grupo_pessoa.produtora_autorizada: quem gerencia marca, pessoa a pessoa,
--    quem pode ser vinculada como produtora de um ANÚNCIO. Sem a marca, a
--    pessoa continua podendo ser responsável por planta, produção, gasto —
--    só não entra como produtora de produto à venda. Backfill: quem já é
--    responsável de algum anúncio fica marcada, para nada quebrar.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

-- A coluna também tem o CHECK de valores (nome automático do Postgres).
ALTER TABLE grupo DROP CONSTRAINT IF EXISTS grupo_repasse_ciclo_check;
ALTER TABLE grupo ADD CONSTRAINT grupo_repasse_ciclo_check CHECK (repasse_ciclo IN ('semanal', 'mensal', 'nenhum'));
ALTER TABLE grupo DROP CONSTRAINT IF EXISTS ck_grupo_repasse_ciclo_dia;
ALTER TABLE grupo ADD CONSTRAINT ck_grupo_repasse_ciclo_dia CHECK (
    (repasse_ciclo IS NULL AND repasse_dia IS NULL)
    OR (repasse_ciclo = 'nenhum' AND repasse_dia IS NULL)
    OR (repasse_ciclo = 'semanal' AND repasse_dia BETWEEN 0 AND 6)
    OR (repasse_ciclo = 'mensal' AND repasse_dia BETWEEN 1 AND 28)
);

ALTER TABLE grupo_pessoa ADD COLUMN IF NOT EXISTS produtora_autorizada BOOLEAN NOT NULL DEFAULT FALSE;
COMMENT ON COLUMN grupo_pessoa.produtora_autorizada IS 'Pode ser vinculada como produtora de um anúncio (marcado por quem gerencia). Sem isso, não entra como responsável de produto à venda.';

UPDATE grupo_pessoa p SET produtora_autorizada = TRUE
WHERE p.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM produto_venda v WHERE v.responsavel_pessoa_id = p.id);
