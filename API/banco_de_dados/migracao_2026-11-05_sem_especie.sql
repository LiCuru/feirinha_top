-- 2026-11-05 (D85): a espécie sai do sistema. O catálogo botânico
-- (especie, especie_nome_popular, variedade, especie_unificacao) existia para
-- ligar produção, anúncio, lançamento e horas a uma espécie e para o admin
-- de plantas. Nada disso é usado: a produção pendura no produto, o ZARC lê o
-- próprio catálogo (zarc_recomendacao.zarc_crop_code), e o admin de espécies
-- não tinha quem o usasse. Saem as quatro tabelas, as colunas que apontavam
-- para elas, a funcionalidade `planta_admin` e as linhas de histórico de card
-- do tipo espécie.
--
-- Dado vivo no dev (05/11): 63 produções com especie_id (o vínculo cai; a
-- produção continua, pendurada no produto), 1 com variedade, 2 lançamentos e
-- 4 registros de horas no card de espécie (apagados: o card deixa de existir),
-- 14 linhas de histórico de card de espécie (apagadas), 0 grants de
-- planta_admin, 0 anúncios com espécie.
--
-- Conferência antes de rodar:
--   SELECT count(*) FROM atividade_financeira WHERE especie_id IS NOT NULL;
--   SELECT count(*) FROM trabalho_registro WHERE especie_id IS NOT NULL;

BEGIN;

-- Lançamentos e horas que só tinham a espécie como card: sem card, saem.
DELETE FROM atividade_financeira_imagem WHERE atividade_financeira_id IN (SELECT id FROM atividade_financeira WHERE especie_id IS NOT NULL);
DELETE FROM atividade_financeira WHERE especie_id IS NOT NULL;
DELETE FROM trabalho_registro WHERE especie_id IS NOT NULL AND produto_artesanal_id IS NULL AND produto_venda_id IS NULL AND atividade_id IS NULL;
UPDATE trabalho_registro SET especie_id = NULL WHERE especie_id IS NOT NULL;
DELETE FROM card_historico WHERE entidade_tipo = 'especie';

-- Colunas (DROP COLUMN derruba índices e FKs delas; os CHECKs que as citavam
-- são recriados sem o termo).
ALTER TABLE trabalho_registro DROP CONSTRAINT IF EXISTS chk_trabalho_registro_alvo;
ALTER TABLE trabalho_registro DROP COLUMN IF EXISTS especie_id;
ALTER TABLE trabalho_registro ADD CONSTRAINT chk_trabalho_registro_alvo CHECK (
    (CASE WHEN produto_artesanal_id IS NOT NULL THEN 1 ELSE 0 END
     + CASE WHEN produto_venda_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
    AND (produto_artesanal_id IS NOT NULL OR produto_venda_id IS NOT NULL OR atividade_id IS NOT NULL)
);
ALTER TABLE atividade_financeira DROP COLUMN IF EXISTS especie_id;
ALTER TABLE atividade DROP COLUMN IF EXISTS especie_id;
ALTER TABLE atividade DROP COLUMN IF EXISTS variedade_id;
ALTER TABLE produto_venda DROP COLUMN IF EXISTS especie_id;
ALTER TABLE produto_venda DROP COLUMN IF EXISTS variedade_id;
ALTER TABLE card_historico DROP CONSTRAINT IF EXISTS chk_card_historico_tipo;
ALTER TABLE card_historico ADD CONSTRAINT chk_card_historico_tipo CHECK (entidade_tipo IN ('anuncio', 'produto_artesanal', 'atividade_avulsa'));

-- Tabelas, filhas primeiro.
DROP TABLE IF EXISTS especie_unificacao;
DROP TABLE IF EXISTS especie_nome_popular;
DROP TABLE IF EXISTS variedade;
DROP TABLE IF EXISTS especie;

-- Funcionalidade de plataforma que só o admin de espécies usava.
DELETE FROM usuario_funcionalidade_acesso WHERE funcionalidade_id IN (SELECT id FROM funcionalidade WHERE funcionalidade = 'planta_admin');
DELETE FROM funcionalidade WHERE funcionalidade = 'planta_admin';

-- Comentários que citavam a espécie (o check de schema compara também os comentários).
COMMENT ON TABLE observacao_localizacao IS 'Geographic context of a produção (atividade.localizacao_id). One row per observation; clima/solo are derived from coords.';
COMMENT ON TABLE trabalho_registro IS 'Hours of own work logged on a produto artesanal or anúncio from Minhas finanças ("+ hr trabalhada"). Time only, no money: the finance panel derives R$/h as (earned − spent) ÷ hours. Never part of the ledger totals.';
COMMENT ON COLUMN atividade_financeira.produto_artesanal_id IS 'Optional produto-artesanal attribution — set when the entry was added from a produto artesanal row; NULL otherwise. Exclusive with produto_venda_id.';
COMMENT ON COLUMN atividade_financeira.produto_venda_id IS 'Lançamento manual feito no card do anúncio (D67); exclusivo com produto_artesanal_id. SET NULL ao apagar o anúncio.';

COMMIT;
