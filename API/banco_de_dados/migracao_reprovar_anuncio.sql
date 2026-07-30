-- migracao_reprovar_anuncio.sql
--
-- Gives the lens approval queue a second outcome. Until now a pending grupo
-- listing could only be approved (aprovado_em stamped) — there was no way to
-- turn one down, so anything the grupo did not want sat in the queue forever.
--
-- Mirrors the aprovado_por/aprovado_em pair, plus an optional free-text reason
-- that becomes the body of the notificacao sent to whoever submitted it.
--
-- The queue is "grupo_vendedor_id = <grupo> AND aprovado_em IS NULL"; it now
-- also excludes reprovado_em IS NOT NULL. Editing a listing clears BOTH stamps
-- (see aprovacaoResetPatch), so a seller who fixes what was wrong sends it back
-- to the queue for a fresh decision.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_reprovar_anuncio.sql

ALTER TABLE produto_venda
    ADD COLUMN IF NOT EXISTS reprovado_por UUID,
    ADD COLUMN IF NOT EXISTS reprovado_em TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS reprovado_motivo VARCHAR(500);

-- NO foreign key on reprovado_por, matching its siblings aprovado_por and
-- vinculado_por: produto_venda's "who stamped this" audit columns are all
-- unconstrained. An earlier draft of this migration added one, which was wrong
-- twice over — it was absent from criacao_das_tabelas.sql (so a fresh database
-- and a migrated one disagreed), and with no ON DELETE clause it defaulted to
-- NO ACTION, which would have blocked deleting any usuario who had ever turned
-- an anúncio down. Dropped here so databases that ran that draft converge.
ALTER TABLE produto_venda
    DROP CONSTRAINT IF EXISTS fk_produto_venda_reprovado_por;
