-- 2026-10-23 — (1) Início e fim nas horas trabalhadas; (2) histórico de cada card.
--
-- (1) A pessoa pode registrar o horário em que trabalhou ("das 8h às 11h30"),
--     não só a duração. Guardado em MINUTOS desde a meia-noite (0..1440): sem
--     fuso nem data embutida, que é o que um TIME do Prisma traria. Com os dois,
--     horas = (fim − início) ÷ 60, calculado pelo serviço; o gráfico semanal de
--     Finanças desenha cada registro como uma barra do início ao fim no dia.
--     Os dois são opcionais e andam juntos.
-- (2) card_historico: o "i" de cada card de produção e de Finanças mostra o que
--     mudou nele, quem mudou e quando. Um card é uma entidade — anúncio, produto
--     artesanal, espécie (no ledger de alguém) ou atividade avulsa. A espécie é
--     compartilhada entre todo mundo, então o histórico é particionado como o
--     ledger: grupo_id (lente do grupo) ou usuario_id (lente pessoal).
--     `area` separa produção de financeiro: na lente, quem não vê o financeiro
--     do grupo não lê os eventos com valores.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE trabalho_registro ADD COLUMN IF NOT EXISTS hora_inicio_min SMALLINT;
ALTER TABLE trabalho_registro ADD COLUMN IF NOT EXISTS hora_fim_min SMALLINT;
ALTER TABLE trabalho_registro DROP CONSTRAINT IF EXISTS chk_trabalho_registro_intervalo;
ALTER TABLE trabalho_registro ADD CONSTRAINT chk_trabalho_registro_intervalo CHECK (
    (hora_inicio_min IS NULL AND hora_fim_min IS NULL)
    OR (hora_inicio_min BETWEEN 0 AND 1439 AND hora_fim_min BETWEEN 1 AND 1440 AND hora_fim_min > hora_inicio_min)
);
COMMENT ON COLUMN trabalho_registro.hora_inicio_min IS 'Start of the work, minutes since midnight (0..1439); NULL when only the duration was given. Paired with hora_fim_min.';
COMMENT ON COLUMN trabalho_registro.hora_fim_min IS 'End of the work, minutes since midnight (1..1440, > start); horas = (fim − início) ÷ 60.';

CREATE TABLE IF NOT EXISTS card_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entidade_tipo VARCHAR(20) NOT NULL,
    entidade_id UUID NOT NULL,
    grupo_id UUID,
    usuario_id UUID,
    area VARCHAR(12) NOT NULL,
    acao VARCHAR(40) NOT NULL,
    descricao VARCHAR(500) NOT NULL,
    registrado_por UUID,
    registrado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_card_historico_tipo CHECK (entidade_tipo IN ('anuncio', 'produto_artesanal', 'especie', 'atividade_avulsa')),
    CONSTRAINT chk_card_historico_area CHECK (area IN ('producao', 'financeiro')),
    CONSTRAINT chk_card_historico_ledger CHECK ((grupo_id IS NULL) <> (usuario_id IS NULL)),
    CONSTRAINT fk_card_historico_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_card_historico_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_card_historico_registrado_por FOREIGN KEY (registrado_por) REFERENCES usuario(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_card_historico_entidade ON card_historico (entidade_tipo, entidade_id, registrado_em DESC);
COMMENT ON TABLE card_historico IS 'Edit history behind the "i" on each production / Finanças card: what changed, who, when. Partitioned like the ledger (grupo_id XOR usuario_id); area hides money events from members without financeiro access.';
COMMENT ON COLUMN card_historico.descricao IS 'Human-readable pt-BR line shown as is ("Gasto “Soda” editado: valor R$ 12,00 → R$ 15,00").';
