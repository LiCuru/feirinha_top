-- D53 (2026-10-03) — dia do repasse do grupo + descadastro de e-mail de avisos.
-- Para bancos JÁ criados. Ambiente novo não precisa: criacao_das_tabelas.sql
-- já traz tudo. Idempotente (pode rodar duas vezes).
--
-- Depois de rodar: cada grupo que vende precisa escolher o dia do repasse em
-- Configurações do grupo → Dia do repasse, senão não publica anúncio novo
-- (os anúncios no ar seguem vendendo). Vendas já liberadas passam a vencer no
-- primeiro dia de repasse a partir da liberação, com 15 dias de tolerância.

BEGIN;

ALTER TABLE grupo
    ADD COLUMN IF NOT EXISTS repasse_ciclo VARCHAR(10) CHECK (repasse_ciclo IN ('semanal', 'mensal')),
    ADD COLUMN IF NOT EXISTS repasse_dia SMALLINT;

ALTER TABLE grupo DROP CONSTRAINT IF EXISTS ck_grupo_repasse_ciclo_dia;
ALTER TABLE grupo ADD CONSTRAINT ck_grupo_repasse_ciclo_dia CHECK (
    (repasse_ciclo IS NULL AND repasse_dia IS NULL)
    OR (repasse_ciclo = 'semanal' AND repasse_dia BETWEEN 0 AND 6)
    OR (repasse_ciclo = 'mensal' AND repasse_dia BETWEEN 1 AND 28)
);

CREATE TABLE IF NOT EXISTS usuario_email_opt_out (
    usuario_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    categoria VARCHAR(40) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, categoria)
);

COMMENT ON TABLE usuario_email_opt_out IS 'Descadastro de e-mail por categoria de aviso (linha presente = não enviar).';

COMMIT;
