-- 2026-10-24 — Cupom de quem vende a Feirinha (D71).
--
-- Preço de tabela e preço com cupom: quem chega pelo link (ou digita o cupom)
-- de uma vendedora paga o preço com cupom PARA SEMPRE; a vendedora recebe a
-- parte dela em cada mensalidade paga enquanto o cliente paga e enquanto ela
-- estiver no grupo da Feirinha (D69). O cupom é pessoal (um por vendedora,
-- código = o @ dela) e pode ser desativado: novas contas deixam de usá-lo; quem
-- já usou mantém o desconto.
--
--   cupom_afiliado            — o cupom de cada vendedora.
--   usuario/grupo.preco_cupom_desde — o DESCONTO em si (não some se o cupom
--                               for desativado ou a conta da vendedora apagada).
--   usuario/grupo.cupom_id    — qual cupom deu o desconto (registro).
--   usuario/grupo.indicacao_grupo_percent — a parte do GRUPO da Feirinha
--                               congelada na indicação: a da vendedora é o resto
--                               e não muda depois.
--   assinatura.valor_tabela_centavos / cupom_id — retrato do preço cobrado.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS cupom_afiliado (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    codigo VARCHAR(40) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    desativado_em TIMESTAMP(3),
    desativado_por UUID,
    CONSTRAINT uq_cupom_afiliado_usuario UNIQUE (usuario_id),
    CONSTRAINT uq_cupom_afiliado_codigo UNIQUE (codigo),
    CONSTRAINT chk_cupom_afiliado_codigo CHECK (codigo ~ '^[a-z0-9._-]{2,40}$'),
    CONSTRAINT fk_cupom_afiliado_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_cupom_afiliado_desativado_por FOREIGN KEY (desativado_por) REFERENCES usuario(id) ON DELETE SET NULL
);
COMMENT ON TABLE cupom_afiliado IS 'Personal discount coupon of a Feirinha seller (D71): code = the seller''s @ at creation. Deactivating stops NEW uses; accounts that already used it keep the discount (preco_cupom_desde).';

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS cupom_id UUID;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS preco_cupom_desde TIMESTAMP(3);
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS indicacao_grupo_percent DECIMAL(5,2);
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS cupom_id UUID;
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS preco_cupom_desde TIMESTAMP(3);
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS indicacao_grupo_percent DECIMAL(5,2);
ALTER TABLE assinatura ADD COLUMN IF NOT EXISTS valor_tabela_centavos INTEGER;
ALTER TABLE assinatura ADD COLUMN IF NOT EXISTS cupom_id UUID;

ALTER TABLE usuario DROP CONSTRAINT IF EXISTS fk_usuario_cupom_id;
ALTER TABLE usuario ADD CONSTRAINT fk_usuario_cupom_id FOREIGN KEY (cupom_id) REFERENCES cupom_afiliado(id) ON DELETE SET NULL;
ALTER TABLE grupo DROP CONSTRAINT IF EXISTS fk_grupo_cupom_id;
ALTER TABLE grupo ADD CONSTRAINT fk_grupo_cupom_id FOREIGN KEY (cupom_id) REFERENCES cupom_afiliado(id) ON DELETE SET NULL;
ALTER TABLE assinatura DROP CONSTRAINT IF EXISTS fk_assinatura_cupom_id;
ALTER TABLE assinatura ADD CONSTRAINT fk_assinatura_cupom_id FOREIGN KEY (cupom_id) REFERENCES cupom_afiliado(id) ON DELETE SET NULL;
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS chk_usuario_indicacao_grupo_percent;
ALTER TABLE usuario ADD CONSTRAINT chk_usuario_indicacao_grupo_percent CHECK (indicacao_grupo_percent IS NULL OR indicacao_grupo_percent BETWEEN 0 AND 100);
ALTER TABLE grupo DROP CONSTRAINT IF EXISTS chk_grupo_indicacao_grupo_percent;
ALTER TABLE grupo ADD CONSTRAINT chk_grupo_indicacao_grupo_percent CHECK (indicacao_grupo_percent IS NULL OR indicacao_grupo_percent BETWEEN 0 AND 100);

COMMENT ON COLUMN usuario.preco_cupom_desde IS 'D71: when this account got the coupon price; set = pays the coupon price forever.';
COMMENT ON COLUMN usuario.indicacao_grupo_percent IS 'D71: the Feirinha group''s share frozen when the referral was recorded; the seller gets the rest on every paid month.';
COMMENT ON COLUMN grupo.preco_cupom_desde IS 'D71: when this group got the coupon price; set = pays the coupon price forever.';
COMMENT ON COLUMN grupo.indicacao_grupo_percent IS 'D71: the Feirinha group''s share frozen when the referral was recorded.';
COMMENT ON COLUMN assinatura.valor_tabela_centavos IS 'D71: list price for the paid period (valor_centavos is what was charged).';
COMMENT ON COLUMN assinatura.cupom_id IS 'D71: coupon that gave the discount on this period, if any.';
