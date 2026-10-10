-- 2026-10-08 — Histórico dos alertas de segurança (auditoria do que foi alertado).
--
-- Os cards da aba "Alertas de segurança" são CALCULADOS na hora, a partir de
-- suspicious_activity_log, auto_action_log, ip_block e usuario, e somem sozinhos
-- quando a condição passa (linha revisada, bloqueio vencido, quarentena
-- liberada). Sem esta tabela não há como responder "o que foi alertado na
-- semana passada e o que se fez a respeito".
--
-- Cada linha é um EPISÓDIO de alerta: nasce na primeira vez que o alerta é
-- calculado (primeira_vez_em), é atualizada a cada recálculo em que ainda
-- aparece (ultima_vez_em, vezes_visto, texto/metadata atuais) e é encerrada
-- quando deixa de aparecer (encerrado_em + motivo). A mesma chave pode voltar
-- depois de encerrada: é outro episódio, outra linha.
--
-- Sem FK para as tabelas de origem de propósito: auditoria tem que sobreviver
-- à limpeza/retenção das tabelas de log.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS security_alert_historico (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chave            VARCHAR(300) NOT NULL,
    tipo             VARCHAR(40)  NOT NULL,
    severidade       VARCHAR(10)  NOT NULL CHECK (severidade IN ('critical', 'warning', 'info')),
    titulo           VARCHAR(300) NOT NULL,
    descricao        TEXT         NOT NULL,
    related_table    VARCHAR(64),
    related_id       VARCHAR(255),
    metadata         JSONB,
    primeira_vez_em  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ultima_vez_em    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    vezes_visto      INTEGER      NOT NULL DEFAULT 1,
    encerrado_em     TIMESTAMP(3),
    encerrado_motivo VARCHAR(40)
        CHECK (encerrado_motivo IS NULL OR encerrado_motivo IN ('revisado', 'condicao_passou'))
);
CREATE UNIQUE INDEX IF NOT EXISTS security_alert_historico_aberto_uidx
    ON security_alert_historico (chave) WHERE encerrado_em IS NULL;
CREATE INDEX IF NOT EXISTS security_alert_historico_periodo_idx
    ON security_alert_historico (primeira_vez_em DESC, ultima_vez_em DESC);
CREATE INDEX IF NOT EXISTS security_alert_historico_tipo_idx
    ON security_alert_historico (tipo, primeira_vez_em DESC);
COMMENT ON TABLE security_alert_historico IS 'Episódios dos alertas de segurança calculados (aba Alertas): nasce ao aparecer, atualiza enquanto aparece, encerra ao sumir (revisado/condição passou). Append-only, sem FK: auditoria sobrevive à retenção dos logs.';
COMMENT ON COLUMN security_alert_historico.chave IS 'Identidade do alerta: tipo + referência (razão+usuário/aparelho, id da ação, id do bloqueio, usuário+data da quarentena, IP+fingerprint). Única entre os episódios abertos.';
COMMENT ON COLUMN security_alert_historico.encerrado_motivo IS 'revisado = alguém marcou a atividade como revisada; condicao_passou = o alerta deixou de ser calculado (bloqueio venceu/estendido, quarentena liberada, janela de tempo passou, ação re-executada).';
