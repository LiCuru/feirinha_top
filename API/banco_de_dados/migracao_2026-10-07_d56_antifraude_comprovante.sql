-- 2026-10-07 — D56: freios contra comprovante falso que trava estoque.
-- Para bancos JÁ criados. Ambiente novo não precisa: criacao_das_tabelas.sql
-- já traz tudo. Idempotente (pode rodar duas vezes). Só adiciona.
--
-- O que entra:
--   • usuario.compra_bloqueada_*: quarentena de COMPRA (conta segue entrando
--     e vendendo, mas não fecha pedido). Automática com recusa de comprovante
--     por 2+ vendedores distintos em 30 dias; manual pela moderação; reversível.
--   • denuncia.compra_id: a denúncia de golpe sai do pedido e a moderação abre
--     pedido e comprovantes direto da fila.
--   • compra_bloqueio_comprador: o vendedor/grupo não aceita mais pedidos de
--     um comprador (nasce do "não confere" + "bloquear"). Reversível.

BEGIN;

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS compra_bloqueada_em TIMESTAMP(3);
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS compra_bloqueada_por UUID;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS compra_bloqueada_motivo TEXT;
COMMENT ON COLUMN usuario.compra_bloqueada_em IS 'D56: quarentena de compra (não fecha pedido novo). NULL = livre. compra_bloqueada_por NULL = sistema.';

ALTER TABLE denuncia ADD COLUMN IF NOT EXISTS compra_id UUID;
CREATE INDEX IF NOT EXISTS idx_denuncia_compra ON denuncia (compra_id) WHERE compra_id IS NOT NULL;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_denuncia_compra_id') THEN
        ALTER TABLE denuncia ADD CONSTRAINT fk_denuncia_compra_id FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS compra_bloqueio_comprador (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comprador_id        UUID NOT NULL,
    usuario_vendedor_id UUID,
    grupo_vendedor_id   UUID,
    criado_por          UUID NOT NULL,
    compra_id           UUID,
    motivo              TEXT,
    created_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revogado_em         TIMESTAMP(3),
    revogado_por        UUID,
    CHECK ((usuario_vendedor_id IS NOT NULL)::int + (grupo_vendedor_id IS NOT NULL)::int = 1),
    CHECK (comprador_id <> usuario_vendedor_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_compra_bloqueio_vendedor ON compra_bloqueio_comprador (comprador_id, usuario_vendedor_id) WHERE revogado_em IS NULL AND usuario_vendedor_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_compra_bloqueio_grupo    ON compra_bloqueio_comprador (comprador_id, grupo_vendedor_id)   WHERE revogado_em IS NULL AND grupo_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_compra_bloqueio_comprador ON compra_bloqueio_comprador (comprador_id) WHERE revogado_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_compra_bloqueio_vendedor  ON compra_bloqueio_comprador (usuario_vendedor_id) WHERE revogado_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_compra_bloqueio_grupo     ON compra_bloqueio_comprador (grupo_vendedor_id) WHERE revogado_em IS NULL;
COMMENT ON TABLE compra_bloqueio_comprador IS 'D56: vendedor/grupo que não aceita mais pedidos de um comprador (nasce da recusa de comprovante). Escopo: a relação dos dois. Reversível.';
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_compra_bloqueio_comprador_comprador_id') THEN
        ALTER TABLE compra_bloqueio_comprador ADD CONSTRAINT fk_compra_bloqueio_comprador_comprador_id FOREIGN KEY (comprador_id) REFERENCES usuario(id) ON DELETE CASCADE;
        ALTER TABLE compra_bloqueio_comprador ADD CONSTRAINT fk_compra_bloqueio_comprador_usuario_vendedor_id FOREIGN KEY (usuario_vendedor_id) REFERENCES usuario(id) ON DELETE CASCADE;
        ALTER TABLE compra_bloqueio_comprador ADD CONSTRAINT fk_compra_bloqueio_comprador_grupo_vendedor_id FOREIGN KEY (grupo_vendedor_id) REFERENCES grupo(id) ON DELETE CASCADE;
        ALTER TABLE compra_bloqueio_comprador ADD CONSTRAINT fk_compra_bloqueio_comprador_criado_por FOREIGN KEY (criado_por) REFERENCES usuario(id) ON DELETE CASCADE;
        ALTER TABLE compra_bloqueio_comprador ADD CONSTRAINT fk_compra_bloqueio_comprador_compra_id FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;
    END IF;
END $$;

COMMIT;
