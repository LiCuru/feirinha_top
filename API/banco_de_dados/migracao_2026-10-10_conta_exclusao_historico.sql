-- 2026-10-10 — Histórico de exclusão e recuperação de conta (D57, parte 3).
--
-- Trilha append-only do ciclo de vida de uma conta apagada: quem pediu, quem
-- cancelou, quando a varredura executou, que retrato fiscal ficou retido, quem
-- na moderação vinculou uma conta nova ao histórico (e a partir de qual
-- documento), e quando a retenção fiscal foi purgada. Tabela própria, FORA da
-- poda de logs de segurança (2 anos): esta trilha acompanha os dados fiscais
-- (6 anos) e as cascas anônimas de usuário, que nunca somem.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS conta_exclusao_historico (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id           UUID NOT NULL,
    evento               VARCHAR(40) NOT NULL
        CHECK (evento IN ('exclusao_solicitada', 'exclusao_cancelada', 'exclusao_executada',
                          'fiscal_retido', 'conta_anterior_vinculada', 'historico_recuperado_por',
                          'fiscal_purgado')),
    -- NULL = sistema (varredura diária).
    ator_id              UUID,
    -- A outra conta do vínculo (antiga ↔ nova), quando houver.
    conta_relacionada_id UUID,
    ip                   VARCHAR(45),
    detalhe              TEXT,
    metadata             JSONB,
    criado_em            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_conta_exclusao_historico_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_conta_exclusao_historico_ator
        FOREIGN KEY (ator_id) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT fk_conta_exclusao_historico_relacionada
        FOREIGN KEY (conta_relacionada_id) REFERENCES usuario(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_conta_exclusao_historico_usuario
    ON conta_exclusao_historico (usuario_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_conta_exclusao_historico_relacionada
    ON conta_exclusao_historico (conta_relacionada_id);
