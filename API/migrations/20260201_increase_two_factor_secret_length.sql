-- Increase two_factor_secret column length to support base32 encoded secrets
ALTER TABLE usuario ALTER COLUMN two_factor_secret TYPE VARCHAR(64);
