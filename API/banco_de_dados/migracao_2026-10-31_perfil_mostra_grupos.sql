-- 2026-10-31 — O perfil público só mostra o grupo (e os anúncios feitos pelo
-- grupo) com a autorização da pessoa.
--
-- Achado da jornada: /u/<slug> listava todo anúncio do grupo cadastrado pela
-- pessoa (o anúncio do grupo guarda como vendedor quem o digitou) e derivava
-- "grupos desta pessoa" desses anúncios, mesmo com o perfil privado. A
-- associação pessoa↔grupo é dado pessoal; o vendedor de direito do anúncio do
-- grupo é o grupo. Agora: sem a autorização, o perfil lista só anúncios
-- pessoais e nenhum grupo; com ela, os anúncios feitos pelo grupo e os grupos
-- de que participa (estes ainda sob o perfil público).
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS perfil_mostra_grupos BOOLEAN NOT NULL DEFAULT FALSE;
