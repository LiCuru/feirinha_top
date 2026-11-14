-- 2026-11-05: a entidade "planta" (planta_ou_semente e suas tabelas-filhas)
-- sai do banco. Desde a unificação da produção (D60, 2026-10-11) a tela de
-- Produção só mostra produtos e as produções penduradas neles; em 2026-10-26
-- cada planta virou um produto artesanal com o MESMO id (nomes, descrições,
-- fotos, visibilidade, produções e lançamentos copiados) e ficou marcada como
-- excluída. Este passo remove o esqueleto que sobrou: colunas que apontavam
-- para a planta, as sete tabelas e seus índices/constraints.
--
-- No dev (05/11): 24 plantas, todas já migradas e excluídas; 0 produções,
-- 0 lançamentos e 0 denúncias ainda apontando para planta. Nada de dado vivo
-- se perde — as fotos (18) já estão em produto_artesanal_imagem.
--
-- Conferência antes de rodar (tudo deve dar 0):
--   SELECT count(*) FROM planta_ou_semente WHERE deleted_at IS NULL;
--   SELECT count(*) FROM atividade WHERE planta_ou_semente_id IS NOT NULL;
--   SELECT count(*) FROM atividade_financeira WHERE planta_ou_semente_id IS NOT NULL;
--   SELECT count(*) FROM denuncia WHERE planta_ou_semente_id IS NOT NULL;

BEGIN;

-- Colunas que apontavam para a planta (DROP COLUMN derruba os índices e as
-- FKs delas; o CHECK do arco exclusivo da denúncia é recriado sem o termo).
ALTER TABLE denuncia DROP CONSTRAINT IF EXISTS denuncia_alvo_unico;
ALTER TABLE denuncia DROP COLUMN IF EXISTS planta_ou_semente_id;
ALTER TABLE denuncia ADD CONSTRAINT denuncia_alvo_unico CHECK (
    (produto_id IS NOT NULL)::int
  + (usuario_id IS NOT NULL)::int
  + (atividade_id IS NOT NULL)::int = 1
);

ALTER TABLE atividade DROP COLUMN IF EXISTS planta_ou_semente_id;
ALTER TABLE atividade_financeira DROP COLUMN IF EXISTS planta_ou_semente_id;

-- As tabelas da planta, filhas primeiro.
DROP TABLE IF EXISTS planta_visibility_vote;
DROP TABLE IF EXISTS planta_visibility_proposal;
DROP TABLE IF EXISTS planta_imagem;
DROP TABLE IF EXISTS planta_descricao;
DROP TABLE IF EXISTS planta_nome;
DROP TABLE IF EXISTS planta_ou_semente_public;
DROP TABLE IF EXISTS planta_ou_semente;

COMMENT ON TABLE produto_artesanal IS 'A produção: produtos (o que a pessoa cultiva ou fabrica) — as atividades (produções) penduram aqui. Desde 2026-11-05 é a única entidade de produção (planta_ou_semente saiu).';
COMMENT ON COLUMN produto_artesanal.grupo_id IS 'Lente: NULL = pessoal; grupo dono quando compartilhado/criado sob a lente.';
COMMENT ON COLUMN atividade.responsavel_pessoa_id IS 'De quem é a produção (grupo_pessoa); NULL = do grupo. Nasce herdando a dona do produto; trocável por PUT /atividades/:id/responsavel (2026-10-14).';

COMMIT;
