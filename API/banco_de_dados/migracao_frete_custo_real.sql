-- Migração: compra.frete_custo_real — o que o vendedor PAGOU nos Correios.
--
-- Na baixa de entrega de um pedido com frete 'correios' (baixa = postagem), o
-- vendedor informa quanto pagou no balcão. O valor alimenta o card de Frete
-- do Gastos (recebido × pago), fora dos totais de gastos/ganhos — que seguem
-- sendo só de produção e produto.
--
-- Aplicar com (ver db-schema-apply workflow — nunca `prisma db push`):
--   npx prisma db execute --file banco_de_dados/migracao_frete_custo_real.sql
--
-- Idempotente: ADD COLUMN IF NOT EXISTS.

ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_custo_real DECIMAL(14,2);

COMMENT ON COLUMN compra.frete_custo_real IS 'Quanto o vendedor pagou nos Correios ao postar (método correios), informado na baixa da entrega. NULL nos outros métodos ou quando não informado.';
