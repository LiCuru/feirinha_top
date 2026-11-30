-- 2026-11-29: integração com o Uber Direct (entregador chamado pelo pedido).
--
-- Cada vendedor (pessoa) ou grupo cadastra as credenciais da PRÓPRIA conta
-- do Uber Direct (Customer ID, Client ID e Client Secret, do painel deles).
-- Num pedido de Entrega na cidade (frete_metodo = 'local'), quem pode dar a
-- baixa pede o entregador pelo pedido; a corrida é cobrada pela Uber na conta
-- cadastrada. Sem conta (ou sem UBER_DIRECT_TOKEN_KEY na API) nada muda: quem
-- vende entrega por conta própria.
--
-- As credenciais e o token ficam CIFRADOS (AES-256-GCM, chave
-- UBER_DIRECT_TOKEN_KEY, que só existe no ambiente da API).
--
-- Aditiva. Reverter: DROP TABLE uber_direct_conta; ALTER TABLE compra DROP
-- COLUMN frete_uber_entrega_id, frete_uber_status, frete_uber_rastreio_url,
-- frete_uber_pedido_em.

CREATE TABLE uber_direct_conta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Dono da conta: a pessoa OU o grupo (nunca os dois).
    usuario_id UUID,
    grupo_id UUID,
    -- JSON {customer_id, client_id, client_secret}, cifrado.
    credenciais_cifradas TEXT NOT NULL,
    -- Token de acesso (client_credentials, vale 30 dias), cifrado.
    access_token_cifrado TEXT,
    access_expira_em TIMESTAMP(3),
    conectado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uber_direct_conta_dono_check CHECK (
        (usuario_id IS NOT NULL AND grupo_id IS NULL)
        OR (usuario_id IS NULL AND grupo_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_uber_direct_conta_usuario ON uber_direct_conta (usuario_id) WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_uber_direct_conta_grupo ON uber_direct_conta (grupo_id) WHERE grupo_id IS NOT NULL;

COMMENT ON TABLE uber_direct_conta IS 'Conta do Uber Direct cadastrada por um vendedor (pessoa) ou grupo. Credenciais e token cifrados com UBER_DIRECT_TOKEN_KEY.';

ALTER TABLE uber_direct_conta
ADD CONSTRAINT fk_uber_direct_conta_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE uber_direct_conta
ADD CONSTRAINT fk_uber_direct_conta_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE uber_direct_conta
ADD CONSTRAINT fk_uber_direct_conta_conectado_por
    FOREIGN KEY (conectado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra
    ADD COLUMN frete_uber_entrega_id VARCHAR(60),
    ADD COLUMN frete_uber_status VARCHAR(30),
    ADD COLUMN frete_uber_rastreio_url VARCHAR(500),
    ADD COLUMN frete_uber_pedido_em TIMESTAMP(3);
