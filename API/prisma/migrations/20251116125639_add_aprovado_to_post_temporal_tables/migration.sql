-- AlterTable: Add aprovado column to post_nome
ALTER TABLE "post_nome" ADD COLUMN "aprovado" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: Add aprovado column to post_descricao
ALTER TABLE "post_descricao" ADD COLUMN "aprovado" BOOLEAN NOT NULL DEFAULT true;

-- Comment on columns
COMMENT ON COLUMN "post_nome"."aprovado" IS 'Indica se o nome do post foi aprovado pela moderação de conteúdo';
COMMENT ON COLUMN "post_descricao"."aprovado" IS 'Indica se a descrição do post foi aprovada pela moderação de conteúdo';
