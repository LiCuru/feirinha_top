-- 2026-10-13 — Pix pelo Open Finance (iniciação de pagamento).
--
-- A plataforma NÃO intermedeia o dinheiro (D61): um iniciador de pagamento
-- licenciado pelo Banco Central dispara o Pix da conta do comprador direto
-- para a chave do vendedor/grupo e devolve o resultado. Cada tentativa é uma
-- linha desta tabela (append-only); a confirmação dá a baixa do pedido pelo
-- mesmo caminho da baixa manual. A chave Pix com comprovante continua como
-- segunda opção. Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS pagamento_iniciacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL REFERENCES compra(id) ON DELETE CASCADE,
    -- 'fake' (banco de mentira, só dev/teste) | 'http' (iniciador contratado).
    provedor VARCHAR(20) NOT NULL,
    -- Identificador da iniciação no provedor (null até ele responder).
    iniciacao_id VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'criada'
        CHECK (status IN ('criada', 'autorizada', 'concluida', 'rejeitada', 'cancelada', 'expirada')),
    url_autorizacao VARCHAR(1000),
    chave_destino VARCHAR(255) NOT NULL,
    valor DECIMAL(14, 4) NOT NULL,
    end_to_end_id VARCHAR(100),
    payload_resultado JSONB,
    criado_por UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    concluida_em TIMESTAMP(3),
    CONSTRAINT pagamento_iniciacao_provedor_iniciacao_id_key UNIQUE (provedor, iniciacao_id)
);

CREATE INDEX IF NOT EXISTS pagamento_iniciacao_compra_id_created_at_idx
    ON pagamento_iniciacao (compra_id, created_at DESC);

COMMENT ON TABLE pagamento_iniciacao IS 'Pix pelo Open Finance: tentativas de iniciação de pagamento de uma compra (append-only). O dinheiro vai direto do comprador para a chave do vendedor/grupo; a plataforma só recebe o resultado.';
COMMENT ON COLUMN pagamento_iniciacao.status IS 'criada → autorizada (comprador confirmou no banco) → concluida (Pix liquidado, pedido pago) | rejeitada | cancelada | expirada.';
