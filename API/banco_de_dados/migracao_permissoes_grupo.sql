-- =============================================================================
-- MIGRAÇÃO: permissões de grupo — completar o que só existia no arquivo de
-- criação (aprovar, convites) e fechar duplicidade de grants
-- =============================================================================
-- Três coisas que o `criacao_das_tabelas.sql` já traz num banco novo mas
-- nunca ganharam migração para o banco vivo:
--
--   1. acesso `aprovar` — sem a linha, `produtos / aprovar` não existe: a fila
--      de aprovação de anúncios do grupo fica só com o criador e o acesso nem
--      aparece no seletor de permissões.
--   2. coluna `accepted_at` em grupo_usuario_funcionalidade_acesso — NULL =
--      convite pendente; sem ela, TODA consulta de membros/permissões quebra
--      ("Unknown argument accepted_at"). Linhas antigas nascem aceitas.
--   3. índice único parcial sobre grants ativos — a deduplicação era só no
--      código (findFirst → create), então dois cliques concorrentes criavam a
--      permissão duas vezes e a revogação apagava só uma. Antes de criar o
--      índice, as duplicatas já existentes são soft-revogadas (fica a mais
--      antiga).
--
-- Também garante as funcionalidades/acessos de entrega (mesmo conteúdo da
-- migracao_entrega_permissoes.sql) para o caso de aplicar só este arquivo.
--
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_permissoes_grupo.sql
-- Idempotente — seguro re-executar.

INSERT INTO acesso (acesso) VALUES
    ('visualizar'),
    ('gerenciar'),
    ('aprovar'),
    ('entregar')
ON CONFLICT (acesso) DO NOTHING;

-- Renomeia a funcionalidade `plantas` → `producao` (2026-08-16): o nome da
-- superfície é "Nossa Produção" (plantas, plantios, colheitas, processamentos)
-- e "plantas" lia como "só a tabela planta". Grants apontam para o id da
-- linha, então nada se perde. Só renomeia se `producao` ainda não existir.
UPDATE funcionalidade SET funcionalidade = 'producao'
 WHERE funcionalidade = 'plantas'
   AND NOT EXISTS (SELECT 1 FROM funcionalidade WHERE funcionalidade = 'producao');

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('producao'),
    ('produtos'),
    ('financeiro'),
    ('perfil'),
    ('entrega_local'),
    ('entrega_correios'),
    ('entrega_retirada')
ON CONFLICT (funcionalidade) DO NOTHING;

ALTER TABLE grupo_usuario_funcionalidade_acesso
    ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;

COMMENT ON COLUMN grupo_usuario_funcionalidade_acesso.accepted_at
    IS 'NULL = pending invitation awaiting the invitee; set = active grant.';

-- Duplicatas ativas (mesmo grupo/usuário/funcionalidade/acesso): mantém a mais
-- antiga, soft-revoga as demais. deleted_by fica NULL (não foi ninguém).
WITH ranked AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY grupo_id, usuario_id, funcionalidade_id, acesso_id
               ORDER BY granted_at ASC, id ASC
           ) AS rn
    FROM grupo_usuario_funcionalidade_acesso
    WHERE deleted_at IS NULL
)
UPDATE grupo_usuario_funcionalidade_acesso g
   SET deleted_at = CURRENT_TIMESTAMP
  FROM ranked r
 WHERE g.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_grupo_grant_ativo
    ON grupo_usuario_funcionalidade_acesso (grupo_id, usuario_id, funcionalidade_id, acesso_id)
    WHERE deleted_at IS NULL;
