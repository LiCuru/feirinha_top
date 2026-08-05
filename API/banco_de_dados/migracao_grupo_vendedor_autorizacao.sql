-- Migração: grupo_vendedor_autorizacao — autorização de venda do GRUPO.
--
-- O DONO do grupo solicita, um admin da plataforma (grant moderacao/gerenciar)
-- aprova/rejeita/revoga, e só então anúncios grupo-branded podem ser criados.
-- Quem anuncia continua precisando da própria aprovação pessoal: as duas
-- filas se compõem, não se substituem.
--
-- Aplicar com (ver db-schema-apply workflow — nunca `prisma db push`):
--   npx prisma db execute --file banco_de_dados/migracao_grupo_vendedor_autorizacao.sql
--
-- Idempotente: CREATE TABLE/INDEX IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS grupo_vendedor_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    requested_by UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT,
    CONSTRAINT fk_grupo_vendedor_autorizacao_grupo
        FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_grupo_vendedor_autorizacao_requester
        FOREIGN KEY (requested_by) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_grupo_vendedor_autorizacao_reviewer
        FOREIGN KEY (reviewed_by) REFERENCES usuario(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_grupo_vendedor_autorizacao_grupo_status
    ON grupo_vendedor_autorizacao (grupo_id, status);
CREATE INDEX IF NOT EXISTS idx_grupo_vendedor_autorizacao_pending
    ON grupo_vendedor_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE grupo_vendedor_autorizacao IS 'Fila de aprovação de venda dos GRUPOS: o dono solicita, admin da plataforma aprova. Última linha aprovada = grupo autorizado a anunciar.';
