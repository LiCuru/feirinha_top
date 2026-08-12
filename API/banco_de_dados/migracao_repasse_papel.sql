-- Repasse do grupo a quem ENTREGA, ao lado do repasse a quem produz.
--
-- Por que uma coluna nova: a unicidade do ledger era (compra, usuario, grupo),
-- e numa associação pequena a MESMA pessoa produz e entrega. Sem distinguir o
-- papel, o quinhão de produção e a taxa de entrega da mesma compra colidiriam
-- na UNIQUE — e uma das duas nunca seria paga.
--
-- `papel` também vai no lote, para "Meus repasses" dizer a quem recebe se
-- aquele Pix é da produção ou da entrega.
--
-- Idempotente — seguro rodar mais de uma vez.
-- Aplicar com: npx prisma db execute --file banco_de_dados/migracao_repasse_papel.sql --schema prisma/schema.prisma

ALTER TABLE repasse
    ADD COLUMN IF NOT EXISTS papel VARCHAR(20) NOT NULL DEFAULT 'produtor';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_repasse_papel') THEN
        ALTER TABLE repasse ADD CONSTRAINT ck_repasse_papel
            CHECK (papel IN ('produtor', 'entrega'));
    END IF;
END $$;

-- A UNIQUE passa a incluir o papel: a mesma pessoa pode receber, pela mesma
-- compra, o que produziu E o que entregou — mas só uma vez cada.
--
-- NULLS NOT DISTINCT conserta um furo que já existia: o favorecido é usuario
-- OU grupo, então uma das duas colunas é sempre NULL — e no Postgres NULLs
-- contam como distintos numa UNIQUE. Ou seja, a restrição que devia impedir
-- pagar a mesma compra duas vezes ao mesmo favorecido nunca disparava. Exige
-- PG 15+ (aqui roda 18).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_repasse_compra_favorecido') THEN
        ALTER TABLE repasse DROP CONSTRAINT uq_repasse_compra_favorecido;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_repasse_compra_favorecido_papel') THEN
        ALTER TABLE repasse ADD CONSTRAINT uq_repasse_compra_favorecido_papel
            UNIQUE NULLS NOT DISTINCT (compra_id, usuario_id, grupo_id, papel);
    END IF;
END $$;

-- Uma compra tem UM entregador — o frete é um custo único, pago uma vez.
-- A UNIQUE acima não garante isso: com favorecidos DIFERENTES (entregou A,
-- pagou; reverteu; re-entregou B) ela aceitaria um segundo repasse de
-- entrega e o grupo pagaria o mesmo frete duas vezes. Índice parcial fecha
-- o furo no banco; a correção de um pagamento errado é manual (estorno),
-- nunca um segundo repasse.
CREATE UNIQUE INDEX IF NOT EXISTS uq_repasse_entrega_unica
    ON repasse (compra_id) WHERE papel = 'entrega';

ALTER TABLE grupo_repasse_lote
    ADD COLUMN IF NOT EXISTS papel VARCHAR(20) NOT NULL DEFAULT 'produtor';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_grupo_repasse_lote_papel') THEN
        ALTER TABLE grupo_repasse_lote ADD CONSTRAINT ck_grupo_repasse_lote_papel
            CHECK (papel IN ('produtor', 'entrega'));
    END IF;
END $$;
