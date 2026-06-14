-- migracao_compra_status_evento.sql
--
-- Moves compra's inline workflow audit columns (cancelled_at/by, separado_por/at,
-- conferido_por/at, entregue_por/at) into an append-only history table,
-- compra_status_evento. Run ONCE against an existing database that was created
-- before this change (fresh DBs get the new shape straight from
-- criacao_das_tabelas.sql). `compra.status` stays as the denormalized cache.
--
-- Safe to run inside a transaction; it backfills every existing transition into
-- the new table BEFORE dropping the columns, so no audit history is lost.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_compra_status_evento.sql

BEGIN;

-- 1. New history table + FKs (idempotent guards so a half-run can be retried).
CREATE TABLE IF NOT EXISTS compra_status_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    de_status VARCHAR(50),
    para_status VARCHAR(50) NOT NULL,
    acao VARCHAR(20) NOT NULL,
    ator_id UUID,
    nota TEXT,
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_compra_status_evento_compra ON compra_status_evento (compra_id, criado_em);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_compra_status_evento_compra_id') THEN
        ALTER TABLE compra_status_evento ADD CONSTRAINT fk_compra_status_evento_compra_id
            FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_compra_status_evento_ator_id') THEN
        ALTER TABLE compra_status_evento ADD CONSTRAINT fk_compra_status_evento_ator_id
            FOREIGN KEY (ator_id) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 2. Backfill one event per reached milestone, ordered so criado_em reflects the
--    real sequence. Only runs if the table is still empty (re-run safe).
INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, NULL, 'pending', 'criar', usuario_comprador_id, timestamp
FROM compra
WHERE NOT EXISTS (SELECT 1 FROM compra_status_evento);

INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, 'pending', 'pago', 'pagar', NULL, paid_at
FROM compra WHERE paid_at IS NOT NULL;

INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, 'pago', 'separado', 'separar', separado_por, separado_at
FROM compra WHERE separado_at IS NOT NULL;

INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, 'separado', 'conferido', 'conferir', conferido_por, conferido_at
FROM compra WHERE conferido_at IS NOT NULL;

INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, 'conferido', 'entregue', 'entregar', entregue_por, entregue_at
FROM compra WHERE entregue_at IS NOT NULL;

INSERT INTO compra_status_evento (compra_id, de_status, para_status, acao, ator_id, criado_em)
SELECT id, NULL, 'cancelado', 'cancelar', cancelled_by, cancelled_at
FROM compra WHERE cancelled_at IS NOT NULL;

-- 3. Drop the obsolete FK constraints, then the columns.
ALTER TABLE compra DROP CONSTRAINT IF EXISTS fk_compra_cancelled_by;
ALTER TABLE compra DROP CONSTRAINT IF EXISTS fk_compra_separado_por;
ALTER TABLE compra DROP CONSTRAINT IF EXISTS fk_compra_conferido_por;
ALTER TABLE compra DROP CONSTRAINT IF EXISTS fk_compra_entregue_por;

ALTER TABLE compra
    DROP COLUMN IF EXISTS cancelled_at,
    DROP COLUMN IF EXISTS cancelled_by,
    DROP COLUMN IF EXISTS separado_por,
    DROP COLUMN IF EXISTS separado_at,
    DROP COLUMN IF EXISTS conferido_por,
    DROP COLUMN IF EXISTS conferido_at,
    DROP COLUMN IF EXISTS entregue_por,
    DROP COLUMN IF EXISTS entregue_at;

COMMIT;
