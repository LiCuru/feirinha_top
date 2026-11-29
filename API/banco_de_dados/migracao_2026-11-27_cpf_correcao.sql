-- 2026-11-27: correção de CPF de quem vende passa pela moderação (D106).
--
-- A moderação aprova quem vende conferindo o CPF da conta. Com pedido de
-- venda em análise ou aprovado (da pessoa, ou de um grupo que ela pediu), o
-- CPF deixa de mudar direto nas Configurações: a pessoa pede a correção e a
-- moderação aprova ou recusa. Esta tabela guarda o pedido e a decisão.
--
-- Aditiva. Reverter: DROP TABLE usuario_cpf_correcao.

CREATE TABLE usuario_cpf_correcao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- O CPF que estava na conta quando o pedido foi feito.
    cpf_anterior VARCHAR(11),
    cpf_novo VARCHAR(11) NOT NULL,
    -- O que a pessoa escreveu ao pedir ("digitei errado").
    motivo TEXT,
    status VARCHAR(12) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'recusada', 'cancelada')),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decidido_por UUID,
    decidido_em TIMESTAMP(3),
    motivo_recusa TEXT
);

CREATE UNIQUE INDEX uq_usuario_cpf_correcao_pendente ON usuario_cpf_correcao (usuario_id) WHERE status = 'pendente';
CREATE INDEX idx_usuario_cpf_correcao_status ON usuario_cpf_correcao (status, created_at);

COMMENT ON TABLE usuario_cpf_correcao IS 'Correção de CPF de quem vende (D106): com pedido de venda em análise ou aprovado, o CPF não muda direto; a pessoa pede e a moderação aprova ou recusa. Um pedido pendente por conta. Apagada junto com a conta.';

ALTER TABLE usuario_cpf_correcao
ADD CONSTRAINT fk_usuario_cpf_correcao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_cpf_correcao
ADD CONSTRAINT fk_usuario_cpf_correcao_decidido_por
    FOREIGN KEY (decidido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;
