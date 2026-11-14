-- 2026-11-13: um só repasse de ENTREGA por compra, garantido pelo banco.
-- O frete é um custo único da compra. O código (GrupoRepasseService.pagar)
-- confere isso lendo os repasses antes de gravar, e o comentário dizia que o
-- índice uq_repasse_entrega_unica garantia o mesmo no banco, mas o índice
-- nunca foi criado. Sem ele, duas pessoas do financeiro pagando o frete da
-- mesma compra no mesmo instante, cada uma a um favorecido, passavam as duas
-- (a UNIQUE do ledger é por favorecido, não cobre este caso).
-- Conferido antes: nenhuma compra tem mais de um repasse de entrega.
-- Aditivo e idempotente. Volta: DROP INDEX uq_repasse_entrega_unica.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS uq_repasse_entrega_unica ON repasse (compra_id) WHERE papel = 'entrega';
COMMIT;
