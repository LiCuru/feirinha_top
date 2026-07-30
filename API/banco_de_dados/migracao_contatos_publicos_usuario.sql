-- migracao_contatos_publicos_usuario.sql
--
-- Gives a PERSON's contact surfaces the same público/privado opt-in the grupo
-- ones already have, so /u/<slug> can show the contacts their owner chose to
-- publish. Default FALSE: every existing contact stays private until its owner
-- flips it.
--
-- usuario_whatsapp.publico already exists (it was created with the table);
-- only the other two surfaces are missing it.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_contatos_publicos_usuario.sql

ALTER TABLE usuario_social_profile
    ADD COLUMN IF NOT EXISTS publico BOOLEAN NOT NULL DEFAULT FALSE;

-- usuario_endereco is event-sourced (CREATE/DELETE rows per endereco_id), so
-- the flag rides on the event: the latest non-DELETE row for an endereco_id
-- carries its current visibility, exactly like modification_type does.
ALTER TABLE usuario_endereco
    ADD COLUMN IF NOT EXISTS publico BOOLEAN NOT NULL DEFAULT FALSE;
