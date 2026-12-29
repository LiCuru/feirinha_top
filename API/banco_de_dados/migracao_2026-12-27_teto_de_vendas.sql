-- 2026-12-27 (D179): teto de vendas pagas e ainda não entregues.
--
-- A conta do teto sai dos pedidos que já existem; aqui só ficam as LIBERAÇÕES
-- da moderação, dos dois tipos:
--   • comprador_id NULO  = "Tirar o teto" de quem vende (vale até encerrado_em);
--   • comprador_id cheio = pedido acima do teto: quem comprou pediu, a
--     moderação toca em "Liberar este pedido" (liberado_em) e a compra que usou
--     a liberação fica em compra_id.
--
-- Aditiva. Reverter: DROP TABLE venda_teto_liberacao;
CREATE TABLE venda_teto_liberacao (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_vendedor_id UUID,
    grupo_vendedor_id   UUID,
    comprador_id        UUID,
    valor               NUMERIC(14, 2),
    pedido_em           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    liberado_por        UUID,
    liberado_em         TIMESTAMP(3),
    encerrado_em        TIMESTAMP(3),
    compra_id           UUID,
    CHECK ((usuario_vendedor_id IS NOT NULL)::int + (grupo_vendedor_id IS NOT NULL)::int = 1),
    CHECK ((comprador_id IS NULL) = (valor IS NULL)),
    CONSTRAINT fk_venda_teto_usuario_vendedor FOREIGN KEY (usuario_vendedor_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_grupo_vendedor FOREIGN KEY (grupo_vendedor_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_comprador FOREIGN KEY (comprador_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_liberado_por FOREIGN KEY (liberado_por) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT fk_venda_teto_compra FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL
);
CREATE INDEX idx_venda_teto_usuario ON venda_teto_liberacao (usuario_vendedor_id);
CREATE INDEX idx_venda_teto_grupo ON venda_teto_liberacao (grupo_vendedor_id);
CREATE INDEX idx_venda_teto_comprador ON venda_teto_liberacao (comprador_id);
CREATE INDEX idx_venda_teto_compra ON venda_teto_liberacao (compra_id);
COMMENT ON TABLE venda_teto_liberacao IS 'D179: liberações da moderação sobre o teto de vendas pagas e não entregues (tirar o teto de quem vende; liberar um pedido grande).';
