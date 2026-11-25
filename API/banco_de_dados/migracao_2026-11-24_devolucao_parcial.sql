-- 2026-11-24: devolução parcial (CDC art. 49 por item).
--
-- Até aqui a devolução era do PEDIDO inteiro. Agora quem compra escolhe
-- quais itens (e quantas unidades de cada) devolver:
--   • compra_devolucao_item: uma linha por item escolhido em cada pedido de
--     devolução. `reembolsada_em` NULL = aguardando o aceite de quem vende.
--   • compra.devolvido_valor: soma do que já foi reembolsado em devoluções
--     PARCIAIS (o pedido continua 'entregue'). NULL = nunca houve. Quando o
--     pedido inteiro é devolvido ele fecha em 'reembolsado', como antes.
--
-- Aditiva. Reverter: DROP TABLE compra_devolucao_item; ALTER TABLE compra
-- DROP COLUMN devolvido_valor.

ALTER TABLE compra ADD COLUMN devolvido_valor DECIMAL(14,2);
COMMENT ON COLUMN compra.devolvido_valor IS 'Soma reembolsada em devoluções parciais (pedido segue entregue). NULL = nenhuma.';

CREATE TABLE compra_devolucao_item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    compra_produto_id UUID NOT NULL,
    -- Quantas unidades (pacotes) deste item voltam.
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    -- preço pago × quantidade, congelado no pedido de devolução.
    valor DECIMAL(14,2) NOT NULL,
    solicitada_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- NULL = aguardando o aceite; preenchido quando o reembolso é registrado.
    reembolsada_em TIMESTAMP(3)
);

CREATE INDEX idx_compra_devolucao_item_compra ON compra_devolucao_item (compra_id);
CREATE INDEX idx_compra_devolucao_item_compra_produto ON compra_devolucao_item (compra_produto_id);

COMMENT ON TABLE compra_devolucao_item IS 'Itens (e quantidades) escolhidos por quem compra em cada pedido de devolução. reembolsada_em NULL = pendente.';

ALTER TABLE compra_devolucao_item
ADD CONSTRAINT fk_cdi_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_devolucao_item
ADD CONSTRAINT fk_cdi_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE CASCADE;
