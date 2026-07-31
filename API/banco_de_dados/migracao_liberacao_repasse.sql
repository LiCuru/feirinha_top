-- =============================================================================
-- MIGRAÇÃO: liberação de repasse (CDC art. 49) + ledger de repasses
-- =============================================================================
-- Data: 2026-07-30
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_liberacao_repasse.sql --schema prisma/schema.prisma
--
-- 1. compra.liberacao_prevista — quando o dinheiro do vendedor/grupo pode ser
--    repassado. Estampada na CONFIRMAÇÃO DE ENTREGA (marcarEntregue):
--      • pedido só com itens perecíveis (enviavel_correios = FALSE em todos)
--        → libera imediatamente (o direito de arrependimento do art. 49 do
--        CDC não alcança perecíveis);
--      • pedido com QUALQUER item não perecível → entrega + 7 dias corridos
--        (janela de arrependimento; o prazo conta do RECEBIMENTO do produto).
--    NULL = pedido ainda não entregue (o relógio nem começou).
-- 2. repasse — ledger append-only dos repasses EXECUTADOS, um por
--    (compra × favorecido). A fila de pendências é DERIVADA (compras pagas +
--    entregues + liberadas − repasses já feitos) — nada de estado duplicado.
-- =============================================================================

ALTER TABLE compra ADD COLUMN IF NOT EXISTS liberacao_prevista TIMESTAMP(3);

COMMENT ON COLUMN compra.liberacao_prevista IS 'Quando o repasse ao vendedor/grupo é liberado. Estampada na entrega: perecíveis → imediato; qualquer item não perecível → +7 dias (CDC art. 49, prazo conta do recebimento). NULL = ainda não entregue.';

CREATE TABLE IF NOT EXISTS repasse (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    -- Exatamente um dos dois: o favorecido é o produtor OU o grupo.
    usuario_id UUID,
    grupo_id UUID,
    valor DECIMAL(14,2) NOT NULL,
    -- Snapshot da chave no momento do repasse (a do perfil pode mudar depois).
    pix_key VARCHAR(255),
    -- pix_manual : admin pagou por fora e marcou aqui
    -- efi_envio  : disparado pela API de Envio Pix da Efí
    -- simulado   : modo EFI_FAKE (dev)
    metodo VARCHAR(20) NOT NULL,
    -- endToEndId do Pix de envio, quando via Efí.
    e2e_id VARCHAR(100),
    observacao TEXT,
    pago_por UUID NOT NULL,
    pago_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_repasse_compra   FOREIGN KEY (compra_id)  REFERENCES compra (id)  ON DELETE CASCADE,
    CONSTRAINT fk_repasse_usuario  FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT fk_repasse_grupo    FOREIGN KEY (grupo_id)   REFERENCES grupo (id)   ON DELETE SET NULL,
    CONSTRAINT fk_repasse_pago_por FOREIGN KEY (pago_por)   REFERENCES usuario (id) ON DELETE RESTRICT,
    -- Um repasse por favorecido por compra (produtor e grupo separados).
    CONSTRAINT uq_repasse_compra_favorecido UNIQUE (compra_id, usuario_id, grupo_id),
    CONSTRAINT ck_repasse_favorecido CHECK (
        (usuario_id IS NOT NULL AND grupo_id IS NULL) OR
        (usuario_id IS NULL AND grupo_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_repasse_compra ON repasse (compra_id);
CREATE INDEX IF NOT EXISTS idx_repasse_pago_em ON repasse (pago_em DESC);

COMMENT ON TABLE repasse IS 'Ledger append-only dos repasses executados (um por compra × favorecido). A fila de pendências é derivada: compras pagas + entregues + liberacao_prevista vencida − linhas daqui.';
