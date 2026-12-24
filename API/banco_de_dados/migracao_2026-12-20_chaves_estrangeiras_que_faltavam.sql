-- 2026-12-20: chaves estrangeiras que faltavam.
--
-- Achado ao apagar uma conta de teste direto no banco: a linha de
-- usuario_identidade ficou para trás, apontando para ninguém. O schema.prisma
-- declarava a relação, mas este banco nunca teve a chave. Revisão do banco
-- inteiro: 16 colunas que apontam para usuario, grupo ou imagem sem a regra
-- gravada no banco. Esta migração cria as 16.
--
-- Regra de cada uma:
--   CASCADE  = a linha só existe por causa do dono (documento de identidade,
--              carrinho, cidades de entrega): sem o dono, sai junto.
--   SET NULL = a coluna diz QUEM fez algo (aprovou, recusou, cortou, pediu);
--              sem a pessoa, o registro fica e a autoria vira NULL.
--
-- FICAM SEM CHAVE, de propósito (decisão da operadora, 2026-12-20: registro
-- financeiro tem de sobreviver a qualquer apagamento de conta):
--   mensalidade, mensalidade_comprovante, mensalidade_preco,
--   grupo_repasse_lote.pago_por, grupo_repasse_comprovante.imagem_id e
--   .rejeitado_por.
-- Também ficam sem chave, por já serem assim de propósito: vitrine_visita
-- (conta visita a link velho), e as colunas que apontam para "qualquer
-- tabela" ou para fora do sistema (notificacao.ref_id, moderacao_evento.alvo_id,
-- card_historico.entidade_id, tabela_modificada.id_na_tabela_modificada,
-- anuncio_federado.id_origem, compra.frete_me_ordem_id, *.chave_envio).
--
-- Lembrete: o "apagar conta" do app ANONIMIZA a linha de usuario, não a
-- apaga (UserService.deleteUser), e grupo nunca é apagado. Nenhuma destas
-- chaves dispara no uso normal; elas valem para apagamento direto no banco.
--
-- Antes de criar cada chave, a migração acerta as linhas órfãs (dono que já
-- não existe): apaga as de CASCADE, anula as de SET NULL. Sem isso o banco
-- recusaria a chave.
--
-- Reverter: ALTER TABLE <tabela> DROP CONSTRAINT fk_<tabela>_<coluna>; (as
-- linhas órfãs apagadas não voltam).

BEGIN;

DELETE FROM usuario_identidade x WHERE x.usuario_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.usuario_id);
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;

DELETE FROM usuario_identidade x WHERE x.imagem_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM imagem y WHERE y.id = x.imagem_id);
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_imagem_id FOREIGN KEY (imagem_id) REFERENCES imagem (id) ON DELETE CASCADE;

UPDATE usuario_identidade x SET reviewed_by = NULL WHERE x.reviewed_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.reviewed_by);
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE atividade_financeira x SET grupo_id = NULL WHERE x.grupo_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM grupo y WHERE y.id = x.grupo_id);
ALTER TABLE atividade_financeira
    ADD CONSTRAINT fk_atividade_financeira_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE SET NULL;

DELETE FROM carrinho_item x WHERE x.usuario_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.usuario_id);
ALTER TABLE carrinho_item
    ADD CONSTRAINT fk_carrinho_item_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;

DELETE FROM entrega_local_cidade x WHERE x.usuario_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.usuario_id);
ALTER TABLE entrega_local_cidade
    ADD CONSTRAINT fk_entrega_local_cidade_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;

DELETE FROM entrega_local_cidade x WHERE x.grupo_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM grupo y WHERE y.id = x.grupo_id);
ALTER TABLE entrega_local_cidade
    ADD CONSTRAINT fk_entrega_local_cidade_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE;

UPDATE feirinha_confiada x SET created_by = NULL WHERE x.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.created_by);
ALTER TABLE feirinha_confiada
    ADD CONSTRAINT fk_feirinha_confiada_created_by FOREIGN KEY (created_by) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE feirinha_confiada x SET cortada_por = NULL WHERE x.cortada_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.cortada_por);
ALTER TABLE feirinha_confiada
    ADD CONSTRAINT fk_feirinha_confiada_cortada_por FOREIGN KEY (cortada_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE anuncio_federado x SET oculto_por = NULL WHERE x.oculto_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.oculto_por);
ALTER TABLE anuncio_federado
    ADD CONSTRAINT fk_anuncio_federado_oculto_por FOREIGN KEY (oculto_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE compra_bloqueio_comprador x SET revogado_por = NULL WHERE x.revogado_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.revogado_por);
ALTER TABLE compra_bloqueio_comprador
    ADD CONSTRAINT fk_compra_bloqueio_comprador_revogado_por FOREIGN KEY (revogado_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE usuario_vendedor_autorizacao x SET documento_pedido_por = NULL WHERE x.documento_pedido_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.documento_pedido_por);
ALTER TABLE usuario_vendedor_autorizacao
    ADD CONSTRAINT fk_usuario_vendedor_autorizacao_documento_pedido_por FOREIGN KEY (documento_pedido_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE grupo_vendedor_autorizacao x SET documento_pedido_por = NULL WHERE x.documento_pedido_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.documento_pedido_por);
ALTER TABLE grupo_vendedor_autorizacao
    ADD CONSTRAINT fk_grupo_vendedor_autorizacao_documento_pedido_por FOREIGN KEY (documento_pedido_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE produto_venda x SET aprovado_por = NULL WHERE x.aprovado_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.aprovado_por);
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_aprovado_por FOREIGN KEY (aprovado_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE produto_venda x SET reprovado_por = NULL WHERE x.reprovado_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.reprovado_por);
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_reprovado_por FOREIGN KEY (reprovado_por) REFERENCES usuario (id) ON DELETE SET NULL;

UPDATE usuario x SET compra_bloqueada_por = NULL WHERE x.compra_bloqueada_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuario y WHERE y.id = x.compra_bloqueada_por);
ALTER TABLE usuario
    ADD CONSTRAINT fk_usuario_compra_bloqueada_por FOREIGN KEY (compra_bloqueada_por) REFERENCES usuario (id) ON DELETE SET NULL;

COMMIT;
