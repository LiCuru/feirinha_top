-- 2026-11-30: sai o Uber Direct (D113), entra o Delivery por distância com
-- motoboy chamado pelo WhatsApp (D114).
--
-- 1. Desfaz migracao_2026-11-29_uber_direct.sql (arquivo removido do
--    repositório). IF EXISTS: em banco que nunca recebeu aquela migração,
--    esta parte não faz nada.
-- 2. usuario/grupo.entrega_local_km_valor: R$ por km de rota, somado à taxa
--    de Delivery (entrega_local_valor). NULL = só a taxa fixa, como antes.
-- 3. compra: os km de rota medidos no checkout e a chamada do motoboy.
--    frete_motoboy_nonce é sorteado ao chamar; o link da corrida é um HMAC
--    dele (o banco não guarda o link). valor = o que quem vende ofereceu
--    pela corrida. nome/whatsapp/aceito_em = quem aceitou.
--
-- Reverter (2 e 3): ALTER TABLE usuario DROP COLUMN entrega_local_km_valor;
-- ALTER TABLE grupo DROP COLUMN entrega_local_km_valor; ALTER TABLE compra
-- DROP COLUMN frete_distancia_km, DROP COLUMN frete_motoboy_nonce, DROP
-- COLUMN frete_motoboy_chamado_em, DROP COLUMN frete_motoboy_valor, DROP COLUMN frete_motoboy_nome, DROP
-- COLUMN frete_motoboy_whatsapp, DROP COLUMN frete_motoboy_aceito_em.

DROP TABLE IF EXISTS uber_direct_conta;

ALTER TABLE compra
    DROP COLUMN IF EXISTS frete_uber_entrega_id,
    DROP COLUMN IF EXISTS frete_uber_status,
    DROP COLUMN IF EXISTS frete_uber_rastreio_url,
    DROP COLUMN IF EXISTS frete_uber_pedido_em;

ALTER TABLE usuario ADD COLUMN entrega_local_km_valor DECIMAL(10,2);
ALTER TABLE grupo ADD COLUMN entrega_local_km_valor DECIMAL(10,2);

ALTER TABLE compra
    ADD COLUMN frete_distancia_km DECIMAL(7,2),
    ADD COLUMN frete_motoboy_nonce VARCHAR(32),
    ADD COLUMN frete_motoboy_chamado_em TIMESTAMP(3),
    ADD COLUMN frete_motoboy_valor DECIMAL(10,2),
    ADD COLUMN frete_motoboy_nome VARCHAR(80),
    ADD COLUMN frete_motoboy_whatsapp VARCHAR(20),
    ADD COLUMN frete_motoboy_aceito_em TIMESTAMP(3);
