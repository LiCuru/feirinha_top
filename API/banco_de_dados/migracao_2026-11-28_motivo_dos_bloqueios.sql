-- 2026-11-28: todo bloqueio guarda exatamente por que aconteceu (D110).
--
-- Um bloqueio sem o motivo gravado não pode ser conferido, contestado nem
-- corrigido. O IP bloqueado (ip_block) e as ações automáticas
-- (auto_action_log) já guardavam bem o porquê; estes quatro, não:
--   • usuario_lockout: só um motivo curto;
--   • usuario_forbidden_device e forbidden_device: nada além de quem e quando;
--   • navegador conhecido travado (usuario_aparelho_conhecido): só a hora do fim.
--
-- reason:   a regra que disparou, em poucas palavras (ou o texto de quem bloqueou).
-- detalhes: JSON montado por services/security/motivoBloqueio.ts, sempre com
--           { regra, descricao, decidido_por, numeros, provas }:
--             regra        o nome fixo da regra (ex.: senhas_erradas);
--             descricao    a regra por extenso, com os números do momento;
--             decidido_por 'sistema' ou 'pessoa' (o id fica em locked_by / forbidden_by);
--             numeros      o que foi contado (tentativas, janela, IPs distintos…);
--             provas       ids dos registros que serviram de base.
--
-- É registro interno: a mensagem mostrada a quem foi bloqueado continua
-- genérica. Segue o prazo de guarda dos demais registros de segurança.
--
-- Aditiva. NULL no histórico anterior. Reverter: DROP das colunas.

ALTER TABLE usuario_lockout ADD COLUMN detalhes JSONB;

ALTER TABLE usuario_forbidden_device
    ADD COLUMN reason VARCHAR(255),
    ADD COLUMN detalhes JSONB;

ALTER TABLE forbidden_device
    ADD COLUMN reason VARCHAR(255),
    ADD COLUMN detalhes JSONB;

ALTER TABLE usuario_aparelho_conhecido
    ADD COLUMN bloqueado_em TIMESTAMP(3),
    ADD COLUMN bloqueado_motivo VARCHAR(255),
    ADD COLUMN bloqueado_detalhes JSONB;
