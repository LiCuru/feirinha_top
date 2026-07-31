-- =============================================================================
-- MIGRAÇÃO: retirada no local (usuário e grupo)
-- =============================================================================
-- Data: 2026-07-30
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_retirada_local.sql --schema prisma/schema.prisma
--
-- `retirada_local` = o vendedor (usuário) ou o grupo aceita que o comprador
-- BUSQUE o pedido no endereço dele. É um terceiro método de entrega, ao lado
-- de 'local' (o vendedor leva, taxa fixa) e 'correios':
--
--   • frete 0 — ninguém transporta nada por conta da feirinha;
--   • vale na MESMA área da entrega local (município de origem + as cidades
--     de `entrega_local_cidade`): é a região que o vendedor/grupo atende,
--     seja levando ou recebendo. Quem está fora dela não vê a retirada;
--   • cobre PERECÍVEIS: com retirada disponível nenhum item dessa região
--     fica órfão ("sem opção de entrega") no carrinho.
--
-- A compra grava frete_metodo = 'retirada' com frete_valor 0, para os dois
-- lados verem que o combinado é buscar no local.
-- =============================================================================

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS retirada_local BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE grupo   ADD COLUMN IF NOT EXISTS retirada_local BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN usuario.retirada_local IS 'Vendedor aceita retirada no local: o comprador busca no endereço dele (frete 0, na mesma área da entrega local — município de origem + entrega_local_cidade).';
COMMENT ON COLUMN grupo.retirada_local IS 'Grupo aceita retirada no local: o comprador busca no endereço do grupo (frete 0, na mesma área de entrega do grupo — município de origem + entrega_local_cidade).';
