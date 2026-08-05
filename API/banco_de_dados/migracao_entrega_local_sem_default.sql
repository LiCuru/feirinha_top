-- =============================================================================
-- MIGRAÇÃO: entrega na cidade deixa de ser padrão (usuário e grupo)
-- =============================================================================
-- Data: 2026-08-02
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_entrega_local_sem_default.sql --schema prisma/schema.prisma
--
-- `entrega_local_valor` guarda a taxa fixa da entrega que o vendedor (ou o
-- grupo) faz na própria cidade: 0 = grátis, NULL = NÃO OFERECE. A coluna
-- nascia com DEFAULT 0, então todo cadastro novo já saía prometendo entrega
-- local de graça — sem nunca ter declarado que entrega, e sem ter dito em
-- quais cidades. Na vitrine isso vira selo de "entrega local disponível"
-- (produtoVendaService monta `entrega_local` como `entrega_local_valor
-- IS NOT NULL`), ou seja, uma promessa que o vendedor não fez.
--
-- Removendo o DEFAULT a coluna nasce NULL e a entrega na cidade fica opt-in,
-- igual aos outros dois métodos (`envio_correios` e `retirada_local`, ambos
-- BOOLEAN NOT NULL DEFAULT FALSE).
--
-- ATENÇÃO — esta migração NÃO mexe nas linhas existentes. Quem já está com 0
-- continua oferecendo entrega grátis, inclusive quem herdou o 0 do default
-- antigo sem ter escolhido. Para auditar depois:
--
--   SELECT count(*) FROM usuario WHERE entrega_local_valor = 0;
--   SELECT count(*) FROM grupo   WHERE entrega_local_valor = 0;
--
-- Zerar esses casos é decisão de produto (desliga entrega de vendedor real),
-- então fica fora daqui de propósito.
-- =============================================================================

ALTER TABLE usuario ALTER COLUMN entrega_local_valor DROP DEFAULT;
ALTER TABLE grupo   ALTER COLUMN entrega_local_valor DROP DEFAULT;

COMMENT ON COLUMN usuario.entrega_local_valor IS 'Taxa fixa da entrega local feita pelo vendedor (0 = grátis; NULL = não oferece). Sem default: nasce NULL, a entrega na cidade é opt-in.';
COMMENT ON COLUMN grupo.entrega_local_valor IS 'Taxa fixa da entrega local do grupo (0 = grátis; NULL = não oferece). Sem default: nasce NULL, a entrega na cidade é opt-in.';
