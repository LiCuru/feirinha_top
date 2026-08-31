-- ============================================================================
-- LIMPEZA DA DERIVA schema.prisma ↔ criacao_das_tabelas.sql (2026-08-30)
--
-- Remove do banco vivo o que o schema canônico deixou de descrever: tabelas
-- mortas (0 linhas, nenhum uso no código, sem modelo Prisma) e colunas de
-- funcionalidades descontinuadas. Rodar ANTES de scripts/rebuild-db-from-schema.sh
-- — o rebuild restaura os dados por nome de coluna/tabela, então tudo que o
-- arquivo canônico esqueceu precisa sair do banco primeiro, senão a checagem
-- de contagens acusa perda de dados (por design).
--
-- A tabela grupo_ou_usuario_fornece (vazia) é DERRUBADA aqui e recriada pelo
-- rebuild já na forma nova (a do modelo Prisma: produto_id em vez de
-- grupo_vendedor_id, PK própria).
--
-- Idempotente: IF EXISTS em tudo; re-rodar não faz nada.
--   psql -d ecde_db -v ON_ERROR_STOP=1 -f migracao_limpeza_deriva_schema.sql
-- ============================================================================

-- Tabelas mortas (todas com 0 linhas em dev/staging; sem modelo Prisma; sem uso).
DROP TABLE IF EXISTS usuario_badge CASCADE;
DROP TABLE IF EXISTS contributor_badge CASCADE;
DROP TABLE IF EXISTS avaliacao_vendedor_comentario CASCADE;
DROP TABLE IF EXISTS clima_previsao_log CASCADE;
DROP TABLE IF EXISTS usuario_is_vendedor CASCADE;
-- Vazia e com forma antiga (grupo_vendedor_id/timestamp); o rebuild recria na
-- forma do modelo Prisma (produto_id, id PK, modified_at).
DROP TABLE IF EXISTS grupo_ou_usuario_fornece CASCADE;

-- Colunas de funcionalidades descontinuadas (todas sem nenhum valor não-default).
ALTER TABLE especie
    DROP COLUMN IF EXISTS variedade CASCADE,
    DROP COLUMN IF EXISTS banned CASCADE,
    DROP COLUMN IF EXISTS banned_by CASCADE,
    DROP COLUMN IF EXISTS banned_at CASCADE;

ALTER TABLE usuario
    DROP COLUMN IF EXISTS expert_verified CASCADE,
    DROP COLUMN IF EXISTS expert_verified_by CASCADE,
    DROP COLUMN IF EXISTS expert_verified_at CASCADE;

ALTER TABLE imagem
    DROP COLUMN IF EXISTS reason_disapproved CASCADE;
