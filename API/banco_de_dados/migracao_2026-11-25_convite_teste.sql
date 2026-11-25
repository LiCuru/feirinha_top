-- 2026-11-25: teste fechado (D100) — lista de convidados a vender.
--
-- Com MODO_TESTE_FECHADO=true na API, só pede autorização para vender quem a
-- moderação convidou: a PESSOA pelo e-mail da conta (pode ser convidada antes
-- de criar a conta) e o GRUPO pelo próprio grupo. Sem a variável a tabela não
-- é consultada. Remover um convite não apaga a linha (removido_em): fica o
-- registro de quem convidou e de quem tirou.
--
-- Aditiva. Reverter: DROP TABLE convite_teste.

CREATE TABLE convite_teste (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('pessoa', 'grupo')),
    -- Pessoa: e-mail da conta, em minúsculas.
    email VARCHAR(100),
    -- Grupo: o grupo convidado.
    grupo_id UUID,
    convidado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removido_em TIMESTAMP(3),
    removido_por UUID,
    CONSTRAINT convite_teste_alvo_check CHECK (
        (tipo = 'pessoa' AND email IS NOT NULL AND grupo_id IS NULL)
        OR (tipo = 'grupo' AND grupo_id IS NOT NULL AND email IS NULL)
    )
);

CREATE UNIQUE INDEX uq_convite_teste_email_ativo ON convite_teste (email) WHERE removido_em IS NULL AND email IS NOT NULL;
CREATE UNIQUE INDEX uq_convite_teste_grupo_ativo ON convite_teste (grupo_id) WHERE removido_em IS NULL AND grupo_id IS NOT NULL;

COMMENT ON TABLE convite_teste IS 'Teste fechado (MODO_TESTE_FECHADO): quem a moderação convidou a pedir autorização de venda — pessoa por e-mail, grupo por id. removido_em NULL = convite valendo.';

ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_convidado_por
    FOREIGN KEY (convidado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_removido_por
    FOREIGN KEY (removido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;
