-- Migração: imagem.imagem_url de VARCHAR(255) para VARCHAR(500).
--
-- Os placeholders de foto do seed são SVGs inline (data-URI) — locais, sem
-- rede. Para renderizarem em TODO navegador (o Firefox rejeita '<', '>' e
-- espaços crus em data-URIs; o Chrome tolera), o SVG precisa ser
-- percent-encodado por inteiro, o que não cabe em 255 caracteres. URLs reais
-- (R2/CDN) seguem curtas; só o teto da coluna sobe.
--
-- Aplicar com (ver db-schema-apply workflow — nunca `prisma db push`):
--   npx prisma db execute --file banco_de_dados/migracao_imagem_url_500.sql
--
-- Idempotente: ALTER TYPE para o mesmo tipo é inócuo.

ALTER TABLE imagem ALTER COLUMN imagem_url TYPE VARCHAR(500);
