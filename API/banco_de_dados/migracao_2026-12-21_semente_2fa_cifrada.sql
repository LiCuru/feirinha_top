-- 2026-12-21 — semente do 2FA cifrada e código de uso único (A02-1, A07-9).
--
-- A coluna passa a caber o valor cifrado (`v1:` + base64, ~111 caracteres) e
-- ganha companhia: o último passo de 30 s aceito, para o mesmo código não
-- valer duas vezes. As sementes que já existem são cifradas pela própria API
-- no boot, quando TWO_FACTOR_SECRET_KEY está no env (utils/semente2fa.ts).

BEGIN;

ALTER TABLE usuario ALTER COLUMN two_factor_secret TYPE VARCHAR(255);
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS two_factor_ultimo_passo INTEGER;

COMMIT;
