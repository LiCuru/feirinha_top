-- CreateTable: post_imagem temporal table
CREATE TABLE "post_imagem" (
    "post_id" INTEGER NOT NULL,
    "imagem_id" INTEGER NOT NULL,
    "modified_by" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_imagem_pkey" PRIMARY KEY ("post_id","imagem_id","modified_by","timestamp")
);

-- AddForeignKey
ALTER TABLE "post_imagem" ADD CONSTRAINT "post_imagem_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_imagem" ADD CONSTRAINT "post_imagem_imagem_id_fkey" FOREIGN KEY ("imagem_id") REFERENCES "imagem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_imagem" ADD CONSTRAINT "post_imagem_modified_by_fkey" FOREIGN KEY ("modified_by") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "post_imagem_post_id_timestamp_idx" ON "post_imagem"("post_id", "timestamp" DESC);

-- Comment on table
COMMENT ON TABLE "post_imagem" IS 'Tabela temporal para rastrear imagens associadas aos posts ao longo do tempo';
COMMENT ON COLUMN "post_imagem"."post_id" IS 'ID do post';
COMMENT ON COLUMN "post_imagem"."imagem_id" IS 'ID da imagem vinculada';
COMMENT ON COLUMN "post_imagem"."modified_by" IS 'Usuário que vinculou a imagem';
COMMENT ON COLUMN "post_imagem"."timestamp" IS 'Timestamp da associação';
