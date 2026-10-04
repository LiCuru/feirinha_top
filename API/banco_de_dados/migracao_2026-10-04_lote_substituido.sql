-- 2026-10-04 — lote de repasse substituído (pago de novo após contestação) e
-- "não recebi" (contestação de lote sem comprovante).
-- Para bancos JÁ criados. Ambiente novo não precisa: criacao_das_tabelas.sql
-- já traz tudo. Idempotente (pode rodar duas vezes).
--
-- Antes: recusar o comprovante e "pagar de novo" movia as linhas do ledger
-- para um lote novo e deixava o antigo ÓRFÃO (0 vendas, comprovante recusado,
-- confirmação travada para sempre) — e ele continuava em Meus repasses.
-- Agora o antigo aponta para o novo (substituido_por), sai das listas e seus
-- comprovantes aparecem no lote novo como histórico ("pagamento anterior").
-- O bloco final conserta os órfãos já existentes: cada lote sem linhas e sem
-- confirmação passa a apontar para o lote seguinte do mesmo favorecido.

BEGIN;

ALTER TABLE grupo_repasse_lote ADD COLUMN IF NOT EXISTS substituido_por UUID;
-- "Não recebi": contestação de lote sem comprovante próprio.
ALTER TABLE grupo_repasse_lote ADD COLUMN IF NOT EXISTS contestado_em TIMESTAMP(3);
ALTER TABLE grupo_repasse_lote ADD COLUMN IF NOT EXISTS contestado_motivo VARCHAR(500);
COMMENT ON COLUMN grupo_repasse_lote.contestado_em IS 'Favorecido disse "não recebi" num lote sem comprovante próprio; comprovante posterior não recusado levanta.';
COMMENT ON COLUMN grupo_repasse_lote.substituido_por IS 'Lote que substituiu este (pago de novo após contestação). Não nulo = histórico, fora das listas.';

ALTER TABLE grupo_repasse_lote DROP CONSTRAINT IF EXISTS fk_grupo_repasse_lote_substituido;
ALTER TABLE grupo_repasse_lote
    ADD CONSTRAINT fk_grupo_repasse_lote_substituido FOREIGN KEY (substituido_por) REFERENCES grupo_repasse_lote (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_grupo_repasse_lote_substituido ON grupo_repasse_lote (substituido_por) WHERE substituido_por IS NOT NULL;

-- Órfãos de antes: lote sem nenhuma linha no ledger e sem confirmação →
-- o primeiro lote posterior do mesmo grupo/favorecido/papel o substituiu.
UPDATE grupo_repasse_lote l
   SET substituido_por = (
        SELECT n.id
          FROM grupo_repasse_lote n
         WHERE n.grupo_id = l.grupo_id
           AND n.papel = l.papel
           AND n.pago_em > l.pago_em
           AND n.id <> l.id
           AND (n.pessoa_id IS NOT DISTINCT FROM l.pessoa_id)
           AND (n.produtor_id IS NOT DISTINCT FROM l.produtor_id)
         ORDER BY n.pago_em ASC
         LIMIT 1
       )
 WHERE l.substituido_por IS NULL
   AND l.confirmado_em IS NULL
   AND NOT EXISTS (SELECT 1 FROM repasse r WHERE r.lote_id = l.id)
   AND EXISTS (
        SELECT 1 FROM grupo_repasse_lote n
         WHERE n.grupo_id = l.grupo_id AND n.papel = l.papel AND n.pago_em > l.pago_em AND n.id <> l.id
           AND (n.pessoa_id IS NOT DISTINCT FROM l.pessoa_id) AND (n.produtor_id IS NOT DISTINCT FROM l.produtor_id)
       );

COMMIT;
