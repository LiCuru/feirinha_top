-- migracao_perfil_publico.sql
--
-- Adds the opt-in public-profile flag to usuario. When TRUE, /u/<slug> (the
-- seller's storefront) is viewable by logged-out visitors. Default FALSE keeps
-- every existing profile private until its owner opts in.
--
--   psql "$DATABASE_URL" -f banco_de_dados/migracao_perfil_publico.sql

ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS perfil_publico BOOLEAN NOT NULL DEFAULT FALSE;
