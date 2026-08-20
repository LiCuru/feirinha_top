-- Migração: arquivo de auditoria dos QR Codes Pix.
--
-- O copia-e-cola (texto) já era persistido; agora a IMAGEM do QR, exatamente
-- como gerada no ato (cobrança da compra / lote de repasse do grupo), vai
-- para o bucket PRIVADO (qrcodes/pagamentos|repasses/) e o banco guarda a KEY.
--
--   pagamento_pix.qr_code_image_url — coluna já existia (nunca preenchida);
--       passa a guardar a KEY do PNG no bucket privado. Sem DDL, só COMMENT.
--   grupo_repasse_lote.qr_code_text / qr_code_key — novas: o copia-e-cola do
--       lote não era persistido em lugar nenhum (só gerado na tela de
--       pendências); agora fica congelado no ato do pagamento + KEY do PNG.
--
-- Aplicar com (ver db-schema-apply workflow — nunca `prisma db push`):
--   npx prisma db execute --file banco_de_dados/migracao_qrcode_auditoria.sql
--
-- Idempotente: ADD COLUMN IF NOT EXISTS. Sem backfill — lotes antigos não
-- têm o copia-e-cola de então; compras antigas podem ser re-arquivadas a
-- partir de qr_code_text se um dia for preciso (script à parte).

ALTER TABLE grupo_repasse_lote ADD COLUMN IF NOT EXISTS qr_code_text TEXT;
ALTER TABLE grupo_repasse_lote ADD COLUMN IF NOT EXISTS qr_code_key VARCHAR(500);

COMMENT ON COLUMN grupo_repasse_lote.qr_code_text IS 'Copia-e-cola Pix gerado para este lote no ato do pagamento (auditoria).';
COMMENT ON COLUMN grupo_repasse_lote.qr_code_key IS 'KEY do PNG do QR no bucket PRIVADO (qrcodes/repasses/); leitura só via proxy autenticado.';

COMMENT ON COLUMN pagamento_pix.qr_code_text IS 'Copia-e-cola (BR Code) da cobrança — artefato canônico, imutável após a criação.';
COMMENT ON COLUMN pagamento_pix.qr_code_image_url IS 'KEY (não URL) do PNG do QR no bucket PRIVADO (qrcodes/pagamentos/), arquivado na criação da cobrança para auditoria; leitura só via proxy autenticado. NULL se o bucket não estava configurado ou o upload falhou.';
