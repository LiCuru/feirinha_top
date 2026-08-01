-- migracao_grupo_perfil_publico.sql
--
-- Adds the public-storefront flag to grupo, mirroring usuario.perfil_publico.
-- When TRUE, /g/<slug> is viewable by logged-out visitors.
--
-- Default TRUE (and NOT the FALSE that usuario uses): the grupo page has always
-- been public, so defaulting to FALSE would take every existing grupo off the
-- air on deploy. A grupo is a collective that advertises itself; the person is
-- the one who starts closed.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_grupo_perfil_publico.sql

ALTER TABLE grupo
    ADD COLUMN IF NOT EXISTS perfil_publico BOOLEAN NOT NULL DEFAULT TRUE;
