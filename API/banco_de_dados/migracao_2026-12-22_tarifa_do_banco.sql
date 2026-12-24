-- 2026-12-22 — tarifa do banco no Pix conferido pelo banco.
--
-- O banco que confere o Pix pela API cobra uma tarifa por Pix recebido (no
-- Efí, 1,19% segundo a página pública). Quem instala informa o percentual da
-- conta em PIX_BANCO_<n>_TARIFA_PERCENTUAL; quando o banco confirma o
-- pagamento, o servidor grava aqui a tarifa ESTIMADA daquele pedido (valor do
-- Pix × percentual do dia). Finanças mostra a soma num card próprio. NULL =
-- Pix com comprovante, conta sem percentual informado, ou pedido anterior a
-- esta data. Registro financeiro: sem chave estrangeira nova (D153).

BEGIN;

ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS tarifa_banco NUMERIC(14,4);

COMMIT;
