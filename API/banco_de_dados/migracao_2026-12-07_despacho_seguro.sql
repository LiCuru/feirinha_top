-- 2026-12-07: seguro do despacho opcional.
--
-- O despacho pelo Melhor Envio passou a levar seguro no valor dos produtos
-- (com nota fiscal o Melhor Envio exige valor segurado igual ao da nota).
-- Quem vende sem nota (só com CPF, declaração de conteúdo) pode desligar: o
-- frete fica mais barato e os serviços com teto de valor declarado voltam a
-- aparecer, mas o pacote viaja sem cobertura.
--
--   usuario.despacho_com_seguro / grupo.despacho_com_seguro
--       a chave de quem vende, nas Configurações. Padrão: ligado. Quem emite
--       nota despacha sempre com seguro, qualquer que seja o valor daqui.
--   compra.frete_seguro
--       se o frete deste pedido foi COTADO com seguro. A etiqueta sai igual à
--       cotação mesmo que a chave mude depois. NULL = pedido sem despacho ou
--       anterior a esta migração (cotado sem seguro).
--
-- Aditiva. Reverter: ALTER TABLE usuario DROP COLUMN despacho_com_seguro;
-- ALTER TABLE grupo DROP COLUMN despacho_com_seguro; ALTER TABLE compra DROP
-- COLUMN frete_seguro.

ALTER TABLE usuario ADD COLUMN despacho_com_seguro BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE grupo ADD COLUMN despacho_com_seguro BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE compra ADD COLUMN frete_seguro BOOLEAN;
