-- 2026-12-20 — compra.endereco_id: apagar um endereço não apaga mais o pedido.
--
-- A chave estava com ON DELETE CASCADE: apagar a linha de `endereco` levaria o
-- pedido junto (e, com ele, o registro da venda). Passa a SET NULL, que é o
-- que o schema.prisma já declarava: o pedido fica, só sem o endereço.
-- Nenhuma linha é alterada por esta migração.

BEGIN;

ALTER TABLE compra DROP CONSTRAINT fk_compra_endereco_id;
ALTER TABLE compra
ADD CONSTRAINT fk_compra_endereco_id
FOREIGN KEY (endereco_id) REFERENCES endereco (id) ON DELETE SET NULL;

COMMIT;
