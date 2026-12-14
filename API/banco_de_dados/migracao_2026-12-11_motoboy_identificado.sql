-- 2026-12-11 (D125): entregador identificado e confirmado por quem vende.
--
-- Até aqui, o primeiro que abrisse o link da corrida e digitasse um nome e um
-- WhatsApp via na hora o endereço de quem comprou. Agora:
--   1. só pede a corrida quem tem conta com o documento de identidade
--      aprovado pela moderação;
--   2. quem vende confirma (ou recusa) o entregador;
--   3. só depois da confirmação os endereços e contatos abrem para ele.
--
-- compra.frete_motoboy_pedido_em: quando o entregador pediu a corrida (NULL =
-- ninguém pediu). frete_motoboy_aceito_em passa a ser o instante em que quem
-- vende CONFIRMOU. Recusar apaga o pedido (nome, WhatsApp, conta) e deixa o
-- link aberto para outro; cancelar a chamada apaga tudo, como antes.
--
-- Reverter: ALTER TABLE compra DROP COLUMN frete_motoboy_pedido_em;

ALTER TABLE compra ADD COLUMN frete_motoboy_pedido_em TIMESTAMP(3);
