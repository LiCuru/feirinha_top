-- ============================================================================
-- MIGRAÇÃO DE DADOS (uma vez, num banco que ainda tem a coluna
-- `produto_venda.atividade_id`): proveniência do anúncio vira N:N.
--
--   O anúncio passa a poder apontar mais de uma atividade (plantio + colheita
--   + fabricação). Cada `produto_venda.atividade_id` existente vira uma linha
--   em `produto_venda_atividade`, levando junto `vinculado_por` /
--   `vinculado_em` (quando NULL, vale created_at do anúncio — a data em que o
--   vínculo já existia, na pior das hipóteses). As três colunas morrem.
--
-- Como rodar (ordem obrigatória — mesmo fluxo da migracao_atividade_unificada):
--   1. este arquivo:   psql -d ecde_db -v ON_ERROR_STOP=1 -f migracao_produto_venda_atividades.sql
--   2. o rebuild:      scripts/rebuild-db-from-schema.sh
--      (o rebuild re-cria o schema a partir de criacao_das_tabelas.sql e
--       re-insere os dados; por isso este arquivo NÃO cria FKs/índices.)
--
-- Idempotente: sem a coluna `produto_venda.atividade_id`, não faz nada.
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'produto_venda' AND column_name = 'atividade_id'
    ) THEN
        RAISE NOTICE 'produto_venda.atividade_id não existe — migração já aplicada (ou banco novo), nada a fazer';
        RETURN;
    END IF;

    CREATE TABLE IF NOT EXISTS produto_venda_atividade (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        produto_id UUID NOT NULL,
        atividade_id UUID NOT NULL,
        vinculado_por UUID,
        vinculado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_produto_venda_atividade UNIQUE (produto_id, atividade_id)
    );

    INSERT INTO produto_venda_atividade (produto_id, atividade_id, vinculado_por, vinculado_em)
    SELECT pv.id, pv.atividade_id, pv.vinculado_por, COALESCE(pv.vinculado_em, pv.created_at)
    FROM produto_venda pv
    WHERE pv.atividade_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM atividade a WHERE a.id = pv.atividade_id)
    ON CONFLICT (produto_id, atividade_id) DO NOTHING;

    RAISE NOTICE 'produto_venda_atividade: % vínculo(s) migrado(s)', (SELECT count(*) FROM produto_venda_atividade);

    -- CASCADE derruba FK/índices que citam as colunas.
    ALTER TABLE produto_venda
        DROP COLUMN atividade_id CASCADE,
        DROP COLUMN vinculado_por CASCADE,
        DROP COLUMN vinculado_em CASCADE;
END $$;
