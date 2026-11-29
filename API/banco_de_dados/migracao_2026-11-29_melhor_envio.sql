-- 2026-11-29: integração com o Melhor Envio (etiqueta comprada pelo site).
--
-- Cada vendedor (pessoa) ou grupo conecta a PRÓPRIA conta do Melhor Envio
-- (OAuth). Com a conta conectada, o frete do método 'correios' é cotado lá, e
-- quem despacha compra a etiqueta pelo pedido, paga com o saldo da conta
-- conectada e recebe o rastreio sem digitar. Sem conta conectada (ou sem as
-- variáveis MELHOR_ENVIO_* na API) nada muda: estimativa + balcão.
--
-- Os tokens ficam CIFRADOS (AES-256-GCM, chave MELHOR_ENVIO_TOKEN_KEY, que só
-- existe no ambiente da API) — um dump do banco não dá acesso à conta de
-- ninguém.
--
-- Aditiva. Reverter: DROP TABLE melhor_envio_conta; ALTER TABLE compra DROP
-- COLUMN frete_me_servico_id, frete_coleta, frete_me_ordem_id,
-- frete_me_protocolo, frete_me_status, frete_me_etiqueta_em.

CREATE TABLE melhor_envio_conta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Dono da conta conectada: a pessoa OU o grupo (nunca os dois).
    usuario_id UUID,
    grupo_id UUID,
    access_token_cifrado TEXT NOT NULL,
    refresh_token_cifrado TEXT NOT NULL,
    access_expira_em TIMESTAMP(3) NOT NULL,
    -- Passado este momento a pessoa precisa autorizar de novo.
    refresh_expira_em TIMESTAMP(3) NOT NULL,
    conectado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT melhor_envio_conta_dono_check CHECK (
        (usuario_id IS NOT NULL AND grupo_id IS NULL)
        OR (usuario_id IS NULL AND grupo_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_melhor_envio_conta_usuario ON melhor_envio_conta (usuario_id) WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_melhor_envio_conta_grupo ON melhor_envio_conta (grupo_id) WHERE grupo_id IS NOT NULL;

COMMENT ON TABLE melhor_envio_conta IS 'Conta do Melhor Envio conectada por um vendedor (pessoa) ou grupo, via OAuth. Tokens cifrados com MELHOR_ENVIO_TOKEN_KEY.';

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_conectado_por
    FOREIGN KEY (conectado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra
    ADD COLUMN frete_me_servico_id INTEGER,
    ADD COLUMN frete_coleta BOOLEAN,
    ADD COLUMN frete_me_ordem_id UUID,
    ADD COLUMN frete_me_protocolo VARCHAR(40),
    ADD COLUMN frete_me_status VARCHAR(20),
    ADD COLUMN frete_me_etiqueta_em TIMESTAMP(3);
