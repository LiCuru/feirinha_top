-- 2026-12-11: o motoboy avisa que entregou (complemento da D114).
--
-- A página pública da corrida ganha o botão "Avisar que entreguei". O aviso
-- NÃO dá a baixa do pedido: grava o instante aqui e manda uma notificação a
-- quem vende, que confere e toca em "Registrar entrega".
--
-- compra.frete_motoboy_avisou_em: quando o motoboy que aceitou avisou que
-- entregou (NULL = não avisou). É apagado junto com o resto da chamada
-- quando quem vende cancela ou troca de motoboy.
--
-- Reverter: ALTER TABLE compra DROP COLUMN frete_motoboy_avisou_em;

ALTER TABLE compra ADD COLUMN frete_motoboy_avisou_em TIMESTAMP(3);
