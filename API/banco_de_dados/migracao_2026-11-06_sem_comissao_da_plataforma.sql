-- D86 (2026-11-06): sai o resto do "admin financeiro" da plataforma. Desde
-- D78 (sem mensalidade) o grant `financeiro / gerenciar` no nível da
-- plataforma não abria tela nem rota nenhuma, e a tabela
-- `plataforma_comissao` (histórico do % da plataforma, sempre 0 desde D40)
-- não era mais lida nem escrita. Na mesma leva sai a própria ideia de
-- "parte da plataforma" no split de cada compra: a env
-- MARKETPLACE_COMMISSION_PCT, o serviço que a lia e a coluna
-- pagamento_pix.platform_amount (sempre 0 — o marketplace não cobra
-- comissão, ponto). `financeiro` continua como funcionalidade DE GRUPO
-- (grupo_usuario_funcionalidade_acesso) — isto não mexe nela. A divisão de
-- cada venda já paga segue congelada em pagamento_pix.splits (as chaves
-- antigas `platform` e `commission_pct`, quando existem, valem 0 e são
-- ignoradas).
BEGIN;

-- Grants de plataforma `financeiro / *` viram excluídos (soft-delete, como o
-- painel de segurança faz), sem apagar o histórico de quem concedeu.
UPDATE usuario_funcionalidade_acesso ufa
   SET deleted_at = CURRENT_TIMESTAMP
  FROM funcionalidade f
 WHERE f.id = ufa.funcionalidade_id
   AND f.funcionalidade = 'financeiro'
   AND ufa.deleted_at IS NULL;

DROP TABLE IF EXISTS plataforma_comissao;

ALTER TABLE pagamento_pix DROP COLUMN IF EXISTS platform_amount;

COMMIT;
