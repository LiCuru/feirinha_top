-- migracao_repasse_comprovante_rejeicao.sql
-- Producer can mark a repasse comprovante as invalid before confirming receipt.
-- Apply with:
--   npx prisma db execute --file banco_de_dados/migracao_repasse_comprovante_rejeicao.sql --schema prisma/schema.prisma

ALTER TABLE grupo_repasse_comprovante
    ADD COLUMN IF NOT EXISTS rejeitado_em  timestamp(3),
    ADD COLUMN IF NOT EXISTS rejeitado_por uuid,
    ADD COLUMN IF NOT EXISTS motivo        varchar(500);
