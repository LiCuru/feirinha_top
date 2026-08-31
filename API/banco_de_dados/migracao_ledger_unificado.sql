-- ============================================================================
-- MIGRAÇÃO DE DADOS (uma vez, num banco que ainda tem a tabela `gasto` e/ou a
-- coluna `atividade_financeira.categoria`): unifica o ledger financeiro.
--
--   A. A "atividade avulsa" vira entidade (`atividade_avulsa`): uma linha por
--      categoria distinta do ledger — pessoal (created_by) ou de grupo — criada
--      a partir das strings `categoria` (ou do `nome`, nas linhas legadas que
--      agrupavam por ele). Os lançamentos passam a apontar por
--      `atividade_avulsa_id`; a coluna `categoria` morre.
--   B. A tabela `gasto` (despesas de produção presas a uma atividade/planta) é
--      consolidada em `atividade_financeira` como tipo='gasto', PRESERVANDO os
--      ids; ganha as colunas `descricao` e `planta_ou_semente_id`. `gasto` morre.
--
-- Como rodar (ordem obrigatória — mesmo fluxo da migracao_atividade_unificada):
--   1. este arquivo:   psql -d ecde_db -v ON_ERROR_STOP=1 -f migracao_ledger_unificado.sql
--   2. o rebuild:      scripts/rebuild-db-from-schema.sh
--      (o rebuild re-cria o schema a partir de criacao_das_tabelas.sql — que já
--       só conhece o ledger unificado — e re-insere os dados; por isso este
--       arquivo NÃO cria FKs/índices: o rebuild faz isso, da fonte canônica.)
--
-- Idempotente: se `atividade_avulsa` já existe, não faz nada.
-- ============================================================================
DO $$
BEGIN
    IF to_regclass('public.atividade_avulsa') IS NOT NULL THEN
        RAISE NOTICE 'atividade_avulsa já existe — migração já aplicada, nada a fazer';
        RETURN;
    END IF;
    IF to_regclass('public.atividade_financeira') IS NULL THEN
        RAISE NOTICE 'atividade_financeira não existe — banco novo, nada a migrar';
        RETURN;
    END IF;

    -- ── A. categoria (string) → atividade_avulsa (entidade) ─────────────────
    CREATE TABLE atividade_avulsa (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        nome VARCHAR(255) NOT NULL,
        grupo_id UUID,
        created_by UUID NOT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted BOOLEAN NOT NULL DEFAULT FALSE,
        deleted_by UUID,
        deleted_at TIMESTAMP(3)
    );

    CREATE TABLE atividade_avulsa_imagem (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        atividade_avulsa_id UUID NOT NULL,
        imagem_id UUID NOT NULL,
        principal BOOLEAN NOT NULL DEFAULT FALSE,
        created_by UUID NOT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted BOOLEAN NOT NULL DEFAULT FALSE,
        deleted_by UUID,
        deleted_at TIMESTAMP(3)
    );

    -- Fonte: lançamentos avulsos (sem espécie e sem produto artesanal) —
    -- inclui os soft-deletados, para um restore não órfanar a categoria.
    -- A chave é coalesce(categoria, nome): linhas legadas agrupavam pelo nome.
    CREATE TEMP TABLE _avulsa_src ON COMMIT DROP AS
    SELECT coalesce(nullif(trim(categoria), ''), nome) AS nome,
           grupo_id, created_by, created_at
    FROM atividade_financeira
    WHERE especie_id IS NULL AND produto_artesanal_id IS NULL;

    -- Uma entidade por categoria distinta (case-insensitive) por escopo; o
    -- created_at/created_by vêm do lançamento mais antigo da categoria.
    INSERT INTO atividade_avulsa (nome, grupo_id, created_by, created_at)
    SELECT DISTINCT ON (grupo_id, lower(nome)) nome, grupo_id, created_by, created_at
    FROM _avulsa_src WHERE grupo_id IS NOT NULL
    ORDER BY grupo_id, lower(nome), created_at;

    INSERT INTO atividade_avulsa (nome, grupo_id, created_by, created_at)
    SELECT DISTINCT ON (created_by, lower(nome)) nome, NULL, created_by, created_at
    FROM _avulsa_src WHERE grupo_id IS NULL
    ORDER BY created_by, lower(nome), created_at;

    ALTER TABLE atividade_financeira ADD COLUMN atividade_avulsa_id UUID;

    UPDATE atividade_financeira af
    SET atividade_avulsa_id = av.id
    FROM atividade_avulsa av
    WHERE af.especie_id IS NULL AND af.produto_artesanal_id IS NULL
      AND lower(coalesce(nullif(trim(af.categoria), ''), af.nome)) = lower(av.nome)
      AND af.grupo_id IS NOT DISTINCT FROM av.grupo_id
      AND (av.grupo_id IS NOT NULL OR av.created_by = af.created_by);

    ALTER TABLE atividade_financeira DROP COLUMN categoria;

    -- ── B. gasto → atividade_financeira (tipo='gasto', ids preservados) ─────
    ALTER TABLE atividade_financeira ADD COLUMN descricao TEXT;
    ALTER TABLE atividade_financeira ADD COLUMN planta_ou_semente_id UUID;

    IF to_regclass('public.gasto') IS NOT NULL THEN
        INSERT INTO atividade_financeira
            (id, tipo, nome, valor, descricao, data_atividade,
             atividade_id, planta_ou_semente_id,
             created_by, created_at, deleted, deleted_by, deleted_at)
        SELECT id, 'gasto', nome, valor, descricao, data_gasto,
               atividade_id, planta_ou_semente_id,
               created_by, created_at, deleted, deleted_by, deleted_at
        FROM gasto;

        DROP TABLE gasto;
    END IF;

    RAISE NOTICE 'ledger unificado: % categorias materializadas, % lançamentos no total',
        (SELECT count(*) FROM atividade_avulsa),
        (SELECT count(*) FROM atividade_financeira);
END $$;
