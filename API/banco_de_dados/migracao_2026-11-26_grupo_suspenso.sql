-- 2026-11-26: suspensão de grupo pela moderação (D103).
--
-- Até aqui a moderação só podia REVOGAR a autorização de venda do grupo, o
-- que impede anúncio novo mas deixa os anúncios antigos no ar e os pedidos
-- entrando. A suspensão tira o grupo do ar: a página pública e os anúncios
-- somem, ninguém faz pedido novo e as vendas em aberto são encerradas ou
-- avisadas. As contas das integrantes não são tocadas, e o caixa e a
-- prestação de contas continuam visíveis a elas.
--
-- suspenso_em NULL = grupo normal. Cada ida e volta fica em admin_action_log
-- (suspender_grupo / reativar_grupo), com o motivo.
--
-- Aditiva. Reverter: DROP das três colunas.

ALTER TABLE grupo
    ADD COLUMN suspenso_em TIMESTAMP(3),
    ADD COLUMN suspenso_por UUID,
    ADD COLUMN suspenso_motivo TEXT;

ALTER TABLE grupo
ADD CONSTRAINT fk_grupo_suspenso_por
    FOREIGN KEY (suspenso_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

CREATE INDEX idx_grupo_suspenso ON grupo (suspenso_em) WHERE suspenso_em IS NOT NULL;
