-- AlterTable: Add deleted column to comentario
ALTER TABLE "comentario" ADD COLUMN "deleted" BOOLEAN NOT NULL DEFAULT false;

-- Comment on column
COMMENT ON COLUMN "comentario"."deleted" IS 'Indica se o comentário foi excluído pelo usuário (soft delete)';

-- Create index for filtering non-deleted comments (optional but recommended)
CREATE INDEX "comentario_deleted_idx" ON "comentario"("deleted");
