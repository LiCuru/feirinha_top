-- migracao_security_indexes.sql
-- Indexes matched to the security console's actual query predicates (BE-08).
-- Apply with:
--   npx prisma db execute --file banco_de_dados/migracao_security_indexes.sql --schema prisma/schema.prisma
--
-- Plain CREATE INDEX (not CONCURRENTLY) so it runs inside prisma db execute's
-- implicit transaction. Tables are small at pilot scale; revisit CONCURRENTLY
-- if any of these grows large before this is applied in production.

-- The single hottest scan: fingerprint_hash is looked up on EVERY request.
CREATE INDEX IF NOT EXISTS device_detail_fingerprint_hash_idx
    ON device_detail (fingerprint_hash);

-- password_reset_attempt: filtered by time and by device.
CREATE INDEX IF NOT EXISTS password_reset_attempt_attempted_at_idx
    ON password_reset_attempt (attempted_at DESC);
CREATE INDEX IF NOT EXISTS password_reset_attempt_asking_device_idx
    ON password_reset_attempt (device_detail_asking_id);

-- sessao_detail: joined by device in the device-detail view.
CREATE INDEX IF NOT EXISTS sessao_detail_device_idx
    ON sessao_detail (device_detail_id);

-- usuario_trusted_device: looked up by device and by user+device.
CREATE INDEX IF NOT EXISTS usuario_trusted_device_device_idx
    ON usuario_trusted_device (device_detail_id);
CREATE INDEX IF NOT EXISTS usuario_trusted_device_user_device_idx
    ON usuario_trusted_device (usuario_id, device_detail_id);

-- usuario_nome: embedded (latest-by-timestamp) in nearly every admin list query.
CREATE INDEX IF NOT EXISTS usuario_nome_user_ts_idx
    ON usuario_nome (usuario_id, timestamp DESC);

-- tabela_modificada: joined by tabela_id in activity-log table filters.
CREATE INDEX IF NOT EXISTS tabela_modificada_tabela_idx
    ON tabela_modificada (tabela_id);

-- sessao: revoked-sessions view orders by revoked_at; device lookups.
CREATE INDEX IF NOT EXISTS sessao_revoked_at_idx
    ON sessao (revoked_at DESC);
CREATE INDEX IF NOT EXISTS sessao_device_idx
    ON sessao (device_detail_id);

-- usuario_forbidden_device: unforbidden + device lookups.
CREATE INDEX IF NOT EXISTS usuario_forbidden_device_device_idx
    ON usuario_forbidden_device (device_detail_id);
