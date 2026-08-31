-- ============================================================================
-- MIGRAÇÃO DE DADOS (uma vez, num banco que ainda tem plantio/colheita/
-- processamento): funde as três tabelas na entidade única `atividade`,
-- PRESERVANDO OS IDs, e re-aponta denuncia / gasto / atividade_financeira /
-- produto_venda para `atividade_id`.
--
-- Como rodar (ordem obrigatória):
--   1. este arquivo:   psql -d ecde_db -v ON_ERROR_STOP=1 -f migracao_atividade_unificada.sql
--   2. o rebuild:      scripts/rebuild-db-from-schema.sh
--      (o rebuild re-cria o schema a partir de criacao_das_tabelas.sql — que já
--       só conhece `atividade` — e re-insere os dados; por isso este arquivo NÃO
--       cria FKs/índices: o rebuild faz isso, a partir da fonte canônica).
--
-- Idempotente: se `atividade` já existe, não faz nada.
-- ============================================================================
DO $$
BEGIN
    IF to_regclass('public.atividade') IS NOT NULL THEN
        RAISE NOTICE 'atividade já existe — migração já aplicada, nada a fazer';
        RETURN;
    END IF;
    IF to_regclass('public.plantio') IS NULL THEN
        RAISE NOTICE 'plantio não existe — banco novo, nada a migrar';
        RETURN;
    END IF;

    -- ── 1. tabela unificada ─────────────────────────────────────────────────
    CREATE TABLE atividade (
        id UUID PRIMARY KEY,
        tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('plantio', 'colheita', 'fabricacao')),
        subtipo VARCHAR(30),
        especie_id UUID,
        variedade_id UUID,
        grupo_id UUID,
        planta_ou_semente_id UUID,
        produto_artesanal_id UUID,
        localizacao_id UUID,
        origem_id UUID,
        data DATE,
        quantidade DECIMAL(14,4),
        unidade_id UUID,
        lote VARCHAR(120),
        taxa_germinacao DECIMAL(5,2),
        realizado_por UUID,
        descricao TEXT,
        visibility VARCHAR(20) NOT NULL DEFAULT 'private',
        deleted BOOLEAN NOT NULL DEFAULT FALSE,
        deleted_by UUID,
        deleted_at TIMESTAMP(3),
        created_by UUID NOT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- plantio → tipo 'plantio'
    INSERT INTO atividade (id, tipo, especie_id, variedade_id, grupo_id, planta_ou_semente_id, localizacao_id,
                           data, descricao, visibility, deleted, deleted_by, deleted_at, created_by, created_at, realizado_por)
    SELECT id, 'plantio', especie_id, variedade_id, grupo_id, planta_ou_semente_id, localizacao_id,
           data_plantio, descricao, visibility, deleted, deleted_by, deleted_at, created_by, created_at, created_by
    FROM plantio;

    -- colheita → tipo 'colheita'; origem = plantio; herda a planta do plantio
    INSERT INTO atividade (id, tipo, especie_id, variedade_id, grupo_id, planta_ou_semente_id, origem_id,
                           data, quantidade, unidade_id, realizado_por, descricao, visibility,
                           deleted, deleted_by, deleted_at, created_by, created_at)
    SELECT c.id, 'colheita', c.especie_id, c.variedade_id, c.grupo_id, p.planta_ou_semente_id, c.plantio_id,
           c.data_colheita, c.quantidade_colhida, c.unidade_id, COALESCE(c.colhido_por, c.created_by), c.descricao, c.visibility,
           c.deleted, c.deleted_by, c.deleted_at, c.created_by, c.created_at
    FROM colheita c
    LEFT JOIN plantio p ON p.id = c.plantio_id;

    -- processamento → tipo 'fabricacao'; subtipo = tipo antigo; origem = colheita;
    -- herda a planta pela cadeia colheita → plantio
    INSERT INTO atividade (id, tipo, subtipo, especie_id, variedade_id, grupo_id, planta_ou_semente_id, produto_artesanal_id,
                           origem_id, data, taxa_germinacao, lote, realizado_por, descricao, visibility,
                           deleted, deleted_by, deleted_at, created_by, created_at)
    SELECT pr.id, 'fabricacao', pr.tipo, pr.especie_id, pr.variedade_id, pr.grupo_id, pl.planta_ou_semente_id, pr.produto_artesanal_id,
           pr.colheita_id, pr.data_processamento, pr.taxa_germinacao, pr.lote, pr.created_by, pr.descricao, pr.visibility,
           pr.deleted, pr.deleted_by, pr.deleted_at, pr.created_by, pr.created_at
    FROM processamento pr
    LEFT JOIN colheita c ON c.id = pr.colheita_id
    LEFT JOIN plantio pl ON pl.id = c.plantio_id;

    -- ── 2. filhas (imagens, comentários, histórico de visibilidade) ─────────
    CREATE TABLE atividade_public (
        id UUID PRIMARY KEY, atividade_id UUID NOT NULL, visibility VARCHAR(20) NOT NULL,
        public_by UUID NOT NULL, public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO atividade_public SELECT id, plantio_id, visibility, public_by, public_at FROM plantio_public;
    INSERT INTO atividade_public SELECT id, colheita_id, visibility, public_by, public_at FROM colheita_public;
    INSERT INTO atividade_public SELECT id, processamento_id, visibility, public_by, public_at FROM processamento_public;

    CREATE TABLE atividade_imagem (
        id UUID PRIMARY KEY, atividade_id UUID NOT NULL, imagem_id UUID NOT NULL,
        ordem INTEGER NOT NULL DEFAULT 0, principal BOOLEAN NOT NULL DEFAULT FALSE, data_da_imagem DATE,
        created_by UUID NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_by UUID, deleted_at TIMESTAMP(3)
    );
    INSERT INTO atividade_imagem (id, atividade_id, imagem_id, ordem, principal, data_da_imagem, created_by, created_at, deleted, deleted_by, deleted_at)
    SELECT id, plantio_id, imagem_id, ordem, principal, data_da_imagem, created_by, created_at, deleted, deleted_by, deleted_at FROM plantio_imagem
    UNION ALL
    SELECT id, colheita_id, imagem_id, ordem, principal, data_da_imagem, created_by, created_at, deleted, deleted_by, deleted_at FROM colheita_imagem
    UNION ALL
    SELECT id, processamento_id, imagem_id, ordem, principal, data_da_imagem, created_by, created_at, deleted, deleted_by, deleted_at FROM processamento_imagem;

    CREATE TABLE atividade_comentario (
        id UUID PRIMARY KEY, atividade_id UUID NOT NULL, comentario TEXT NOT NULL, data_do_comentario DATE,
        created_by UUID NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted BOOLEAN NOT NULL DEFAULT FALSE, deleted_by UUID, deleted_at TIMESTAMP(3)
    );
    INSERT INTO atividade_comentario (id, atividade_id, comentario, data_do_comentario, created_by, created_at, deleted, deleted_by, deleted_at)
    SELECT id, plantio_id, comentario, data_do_comentario, created_by, created_at, deleted, deleted_by, deleted_at FROM plantio_comentario
    UNION ALL
    SELECT id, colheita_id, comentario, data_do_comentario, created_by, created_at, deleted, deleted_by, deleted_at FROM colheita_comentario
    UNION ALL
    SELECT id, processamento_id, comentario, data_do_comentario, created_by, created_at, deleted, deleted_by, deleted_at FROM processamento_comentario;

    -- ── 3. re-apontar as FKs (uma coluna no lugar de três) ──────────────────
    -- DROP COLUMN ... CASCADE derruba os CHECKs/índices que citam as colunas
    -- antigas; o rebuild recria os novos a partir do arquivo canônico.
    ALTER TABLE denuncia ADD COLUMN atividade_id UUID;
    UPDATE denuncia SET atividade_id = COALESCE(plantio_id, colheita_id, processamento_id);
    ALTER TABLE denuncia DROP COLUMN plantio_id CASCADE, DROP COLUMN colheita_id CASCADE, DROP COLUMN processamento_id CASCADE;

    ALTER TABLE gasto ADD COLUMN atividade_id UUID;
    UPDATE gasto SET atividade_id = COALESCE(plantio_id, colheita_id, processamento_id);
    ALTER TABLE gasto DROP COLUMN plantio_id CASCADE, DROP COLUMN colheita_id CASCADE, DROP COLUMN processamento_id CASCADE;

    ALTER TABLE atividade_financeira ADD COLUMN atividade_id UUID;
    UPDATE atividade_financeira SET atividade_id = COALESCE(plantio_id, colheita_id, processamento_id);
    ALTER TABLE atividade_financeira DROP COLUMN plantio_id CASCADE, DROP COLUMN colheita_id CASCADE, DROP COLUMN processamento_id CASCADE;

    -- Anúncio: um vínculo só — fica com o elo mais à jusante (a cadeia
    -- fabricação → colheita → plantio continua acessível por origem_id).
    ALTER TABLE produto_venda ADD COLUMN atividade_id UUID;
    UPDATE produto_venda SET atividade_id = COALESCE(processamento_id, colheita_id, plantio_id);
    ALTER TABLE produto_venda DROP COLUMN plantio_id CASCADE, DROP COLUMN colheita_id CASCADE, DROP COLUMN processamento_id CASCADE;

    -- Horas trabalhadas: novo vínculo opcional à atividade.
    ALTER TABLE trabalho_registro ADD COLUMN atividade_id UUID;

    -- ── 4. fora com as tabelas antigas ──────────────────────────────────────
    DROP TABLE plantio_public, plantio_imagem, plantio_comentario,
               colheita_public, colheita_imagem, colheita_comentario,
               processamento_public, processamento_imagem, processamento_comentario CASCADE;
    DROP TABLE processamento, colheita, plantio CASCADE;

    RAISE NOTICE 'atividade: % linhas migradas', (SELECT count(*) FROM atividade);
END $$;
