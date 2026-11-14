-- 2026-11-13: chave de envio nos lançamentos e nas horas.
-- Formulário de gasto, ganho ou horas enviado duas vezes (toque duplo, ou a
-- conexão cai e a pessoa manda de novo) gravava dois lançamentos iguais e a
-- soma dobrava. Não há chave natural (dois gastos iguais no mesmo dia são
-- legítimos), então a tela gera um código por formulário aberto e o banco
-- recusa o segundo com o mesmo código da mesma pessoa.
-- Aditivo e idempotente. Volta: DROP dos índices e das colunas.
BEGIN;
ALTER TABLE atividade_financeira ADD COLUMN IF NOT EXISTS chave_envio UUID;
ALTER TABLE trabalho_registro ADD COLUMN IF NOT EXISTS chave_envio UUID;
CREATE UNIQUE INDEX IF NOT EXISTS uq_atividade_financeira_chave_envio ON atividade_financeira (created_by, chave_envio) WHERE chave_envio IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_trabalho_registro_chave_envio ON trabalho_registro (created_by, chave_envio) WHERE chave_envio IS NOT NULL;
COMMENT ON COLUMN atividade_financeira.chave_envio IS 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).';
COMMENT ON COLUMN trabalho_registro.chave_envio IS 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).';
COMMIT;
