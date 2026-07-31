-- =============================================================================
-- MIGRAÇÃO: comissão da plataforma (admin financeiro) + entrega/frete
-- =============================================================================
-- Data: 2026-07-30
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_frete_comissao_plataforma.sql --schema prisma/schema.prisma
--
-- 1. plataforma_comissao — % da plataforma em cada venda, definido pelo admin
--    financeiro (grant financeiro/gerenciar) em vez de env var. Append-only
--    como grupo_commission: a última linha vale; env MARKETPLACE_COMMISSION_PCT
--    vira fallback quando a tabela está vazia.
-- 2. usuario/grupo — configuração de entrega do vendedor:
--    entrega_local_valor: taxa fixa da entrega local feita pelo próprio
--      vendedor (0 = grátis, NULL = não oferece entrega local);
--    envio_correios: o vendedor aceita despachar pelos Correios.
-- 3. produto_venda — enviavel_correios (perecível = FALSE, default) + peso e
--    dimensões usados na cotação de frete.
-- 4. compra — método/valor/serviço/prazo do frete escolhido no checkout.
--    O frete é 100% do produtor e fica FORA da base de comissão (plataforma e
--    grupo calculam % só sobre o subtotal dos produtos).
-- =============================================================================

-- 1. Comissão da plataforma ------------------------------------------------------
CREATE TABLE IF NOT EXISTS plataforma_comissao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commission_percent DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL,
    CONSTRAINT fk_plataforma_comissao_creator
        FOREIGN KEY (created_by) REFERENCES usuario (id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_plataforma_comissao_created
    ON plataforma_comissao (created_at DESC);

COMMENT ON TABLE plataforma_comissao IS 'Histórico append-only do % da plataforma em cada venda — última linha vale. Editado pelo admin financeiro (grant financeiro/gerenciar); env MARKETPLACE_COMMISSION_PCT é fallback quando vazio.';

-- 2. Configuração de entrega do vendedor -----------------------------------------
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS entrega_local_valor DECIMAL(14,2) DEFAULT 0;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS envio_correios BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE grupo   ADD COLUMN IF NOT EXISTS entrega_local_valor DECIMAL(14,2) DEFAULT 0;
ALTER TABLE grupo   ADD COLUMN IF NOT EXISTS envio_correios BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN usuario.entrega_local_valor IS 'Taxa fixa da entrega local feita pelo vendedor (0 = grátis; NULL = não oferece entrega local).';
COMMENT ON COLUMN usuario.envio_correios IS 'Vendedor aceita despachar pelos Correios (só produtos com enviavel_correios).';
COMMENT ON COLUMN grupo.entrega_local_valor IS 'Taxa fixa da entrega local do grupo (0 = grátis; NULL = não oferece entrega local).';
COMMENT ON COLUMN grupo.envio_correios IS 'Grupo aceita despachar pelos Correios (só produtos com enviavel_correios).';

-- 3. Produto: enviável pelos Correios + dados de cotação -------------------------
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS enviavel_correios BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS peso_gramas INTEGER;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS altura_cm INTEGER;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS largura_cm INTEGER;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS comprimento_cm INTEGER;

COMMENT ON COLUMN produto_venda.enviavel_correios IS 'FALSE (default) = perecível/só entrega local; TRUE = pode ser despachado pelos Correios.';
COMMENT ON COLUMN produto_venda.peso_gramas IS 'Peso por unidade para cotação de frete (NULL → default 500 g na cotação).';
COMMENT ON COLUMN produto_venda.altura_cm IS 'Dimensões da embalagem por unidade para cotação (NULL → mínimos dos Correios).';

-- 4. Compra: frete escolhido no checkout -----------------------------------------
ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_metodo VARCHAR(20);
ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_valor DECIMAL(14,2);
ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_servico VARCHAR(30);
ALTER TABLE compra ADD COLUMN IF NOT EXISTS frete_prazo_dias INTEGER;

COMMENT ON COLUMN compra.frete_metodo IS 'local (entrega pelo vendedor, taxa fixa) | correios. NULL em compras antigas.';
COMMENT ON COLUMN compra.frete_valor IS 'Valor do frete somado ao total. 100% do produtor — fora da base de comissão.';
COMMENT ON COLUMN compra.frete_servico IS 'Serviço cotado: PAC | SEDEX | estimado (fallback sem contrato Correios) | local.';
COMMENT ON COLUMN compra.frete_prazo_dias IS 'Prazo estimado de entrega em dias úteis (cotação Correios), quando disponível.';
