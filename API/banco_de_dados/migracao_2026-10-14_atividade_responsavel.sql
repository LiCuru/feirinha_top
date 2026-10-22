-- 2026-10-14 — "De quem é" na produção (atividade).
--
-- A produção (plantio / colheita / fabricação) não tinha dona própria: uma
-- linha de Finanças nascida de uma atividade sem plantação (fabricação solta,
-- atividade criada pelo "vincular a" do + gasto) não tinha a quem atribuir.
-- Agora a atividade tem a sua pessoa: nasce herdando a dona da planta / do
-- produto em que pendura e troca pelo botão do card
-- (PUT /atividades/:id/responsavel). Também em criacao_das_tabelas.sql.

ALTER TABLE atividade ADD COLUMN IF NOT EXISTS responsavel_pessoa_id UUID;

ALTER TABLE atividade DROP CONSTRAINT IF EXISTS fk_atividade_responsavel;
ALTER TABLE atividade
    ADD CONSTRAINT fk_atividade_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_atividade_responsavel ON atividade (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;

COMMENT ON COLUMN atividade.responsavel_pessoa_id IS 'De quem é a produção (grupo_pessoa); NULL = do grupo. Nasce herdando a dona da planta / do produto; trocável por PUT /atividades/:id/responsavel (2026-10-14).';

-- Dado existente: a produção do grupo herda a dona da planta / do produto
-- em que pendura (a mesma regra que vale daqui em diante na criação).
UPDATE atividade a SET responsavel_pessoa_id = p.responsavel_pessoa_id
  FROM planta_ou_semente p
 WHERE a.planta_ou_semente_id = p.id AND a.responsavel_pessoa_id IS NULL AND a.grupo_id IS NOT NULL AND p.responsavel_pessoa_id IS NOT NULL;
UPDATE atividade a SET responsavel_pessoa_id = pa.responsavel_pessoa_id
  FROM produto_artesanal pa
 WHERE a.produto_artesanal_id = pa.id AND a.responsavel_pessoa_id IS NULL AND a.grupo_id IS NOT NULL AND pa.responsavel_pessoa_id IS NOT NULL;
