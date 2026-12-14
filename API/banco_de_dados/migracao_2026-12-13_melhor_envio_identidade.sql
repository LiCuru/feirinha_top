-- 2026-12-13: de QUEM é a conta do Melhor Envio conectada.
--
-- Até aqui o site guardava só a autorização (os tokens), sem saber de qual
-- conta do Melhor Envio ela era. A mesma conta de lá pode ser conectada em
-- várias contas da Feirinha (a pessoa e o grupo dela, por exemplo), e também
-- por engano, num navegador que já estava logado no Melhor Envio de outra
-- pessoa: a etiqueta sairia da carteira errada sem ninguém perceber.
--
-- Na conexão o site passa a perguntar ao Melhor Envio os dados da conta
-- (GET /api/v2/me) e guarda o identificador, o e-mail e o nome. Servem para
-- mostrar em Configurações a qual conta a pessoa está conectada e avisar
-- quando a mesma conta está conectada em outro lugar. Não proíbe nada.
--
-- NULL = conexão anterior a esta data, ou o Melhor Envio não informou: a tela
-- diz que a conta não foi identificada e sugere conectar de novo.
--
-- Aditiva. Reverter: DROP INDEX + DROP das três colunas.

ALTER TABLE melhor_envio_conta
    ADD COLUMN me_conta_id VARCHAR(64),
    ADD COLUMN me_email VARCHAR(255),
    ADD COLUMN me_nome VARCHAR(255);

CREATE INDEX idx_melhor_envio_conta_me_conta ON melhor_envio_conta (me_conta_id) WHERE me_conta_id IS NOT NULL;
