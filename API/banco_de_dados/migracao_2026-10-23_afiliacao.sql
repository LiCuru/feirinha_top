-- 2026-10-23 — Afiliação: venda da assinatura pelo link de quem indica.
--
-- A Feirinha vende a própria assinatura pelo grupo da plataforma: cada
-- mensalidade paga vira uma VENDA INTERNA de um anúncio interno do grupo, com
-- responsável = quem indicou a conta/grupo pelo link (?v=@slug); o split
-- congela o quinhão (1/3) e o repasse corre nos lotes do grupo. Também em
-- banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS indicado_por_usuario_id UUID;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS indicado_em TIMESTAMP(3);
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS fk_usuario_indicado_por_usuario_id;
ALTER TABLE usuario ADD CONSTRAINT fk_usuario_indicado_por_usuario_id
    FOREIGN KEY (indicado_por_usuario_id) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE grupo ADD COLUMN IF NOT EXISTS indicado_por_usuario_id UUID;
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS indicado_em TIMESTAMP(3);
ALTER TABLE grupo DROP CONSTRAINT IF EXISTS fk_grupo_indicado_por_usuario_id;
ALTER TABLE grupo ADD CONSTRAINT fk_grupo_indicado_por_usuario_id
    FOREIGN KEY (indicado_por_usuario_id) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS interno BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE assinatura ADD COLUMN IF NOT EXISTS compra_id UUID UNIQUE;
ALTER TABLE assinatura DROP CONSTRAINT IF EXISTS fk_assinatura_compra_id;
ALTER TABLE assinatura ADD CONSTRAINT fk_assinatura_compra_id
    FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS afiliacao_aceite (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    grupo_id UUID NOT NULL,
    versao VARCHAR(20) NOT NULL,
    aceito_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip VARCHAR(45),
    user_agent VARCHAR(255),
    CONSTRAINT uq_afiliacao_aceite_versao UNIQUE (usuario_id, grupo_id, versao)
);
CREATE INDEX IF NOT EXISTS idx_afiliacao_aceite_grupo_id ON afiliacao_aceite (grupo_id);
ALTER TABLE afiliacao_aceite DROP CONSTRAINT IF EXISTS fk_afiliacao_aceite_usuario_id;
ALTER TABLE afiliacao_aceite ADD CONSTRAINT fk_afiliacao_aceite_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE afiliacao_aceite DROP CONSTRAINT IF EXISTS fk_afiliacao_aceite_grupo_id;
ALTER TABLE afiliacao_aceite ADD CONSTRAINT fk_afiliacao_aceite_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE;
