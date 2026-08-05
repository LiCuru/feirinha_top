-- =============================================================================
-- MIGRAÇÃO: código de rastreio dos Correios na compra
-- =============================================================================
-- Data: 2026-08-02
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_frete_rastreio.sql --schema prisma/schema.prisma
--
-- No método correios, dar baixa na entrega ('entregar') significa POSTADO na
-- agência. Quem posta informa o código de rastreio (ex.: AA123456789BR) nesse
-- momento — é a resposta do comprador para "cadê meu pedido?" sem precisar
-- perguntar ao grupo. Opcional: a baixa funciona sem o código (nem toda
-- postagem sai com ele em mãos), e ele pode ser acrescentado depois numa nova
-- baixa. NULL nos métodos local/retirada e antes da postagem.
-- =============================================================================

ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_rastreio VARCHAR(30);

COMMENT ON COLUMN compra.frete_rastreio IS 'Código de rastreio dos Correios, informado por quem posta ao dar baixa (método correios). NULL nos outros métodos e antes da postagem.';
