-- 2026-11-13: índices nas chaves estrangeiras que não tinham nenhum.
-- O Postgres cria índice sozinho na chave primária, mas NÃO na chave
-- estrangeira. Sem ele, "os pedidos deste vendedor", "o título atual deste
-- anúncio", "os aceites desta pessoa" leem a tabela inteira, e apagar uma conta
-- (ON DELETE CASCADE) varre cada tabela filha. Hoje as tabelas são pequenas e
-- não se nota; o índice é para a consulta não piorar conforme a feira cresce.
-- Só entraram colunas de "buscar os filhos pelo pai" que o código consulta.
-- Colunas de auditoria (created_by, deleted_by, reviewed_by...) ficaram de
-- fora de propósito: ninguém busca por elas, e índice custa na escrita.
-- Aditivo e idempotente. Volta: DROP INDEX de cada nome abaixo.
BEGIN;
CREATE INDEX IF NOT EXISTS idx_produto_titulo_produto_id_fk ON produto_titulo (produto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_produto_descricao_produto_id_fk ON produto_descricao (produto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_produto_preco_unitario_produto_unidade_tipo_id_fk ON produto_preco_unitario (produto_unidade_tipo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_bio_usuario_id_fk ON usuario_bio (usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_grupo_bio_grupo_id_fk ON grupo_bio (grupo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_password_usuario_id_fk ON usuario_password (usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_termos_de_uso_usuario_id_fk ON usuario_termos_de_uso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_politica_de_privacidade_usuario_id_fk ON usuario_politica_de_privacidade (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_funcionalidade_acesso_usuario_id_fk ON usuario_funcionalidade_acesso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_usuario_funcionalidade_acesso_usuario_id_fk ON grupo_usuario_funcionalidade_acesso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_pessoa_usuario_id_fk ON grupo_pessoa (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_endereco_usuario_id_fk ON usuario_endereco (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_whatsapp_usuario_id_fk ON usuario_whatsapp (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_social_profile_usuario_id_fk ON usuario_social_profile (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_endereco_grupo_id_fk ON grupo_endereco (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_whatsapp_grupo_id_fk ON grupo_whatsapp (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_social_profile_grupo_id_fk ON grupo_social_profile (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_ou_usuario_fornece_produto_id_fk ON grupo_ou_usuario_fornece (produto_id);
CREATE INDEX IF NOT EXISTS idx_compra_usuario_vendedor_id_fk ON compra (usuario_vendedor_id);
CREATE INDEX IF NOT EXISTS idx_compra_grupo_vendedor_id_fk ON compra (grupo_vendedor_id);
CREATE INDEX IF NOT EXISTS idx_repasse_usuario_id_fk ON repasse (usuario_id);
CREATE INDEX IF NOT EXISTS idx_repasse_grupo_id_fk ON repasse (grupo_id);
CREATE INDEX IF NOT EXISTS idx_repasse_pessoa_id_fk ON repasse (pessoa_id);
CREATE INDEX IF NOT EXISTS idx_card_historico_usuario_id_fk ON card_historico (usuario_id);
CREATE INDEX IF NOT EXISTS idx_card_historico_grupo_id_fk ON card_historico (grupo_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_sessao_id_fk ON sessao_detail (sessao_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_usuario_id_fk ON sessao_detail (usuario_id);
CREATE INDEX IF NOT EXISTS idx_sessao_ip_log_sessao_id_fk ON sessao_ip_log (sessao_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_token_usuario_id_fk ON password_reset_token (usuario_id);
CREATE INDEX IF NOT EXISTS idx_two_factor_email_otp_usuario_id_fk ON two_factor_email_otp (usuario_id);
COMMIT;
