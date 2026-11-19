-- D95 (2026-11-18): a moderação pode pedir um documento que faltou na
-- solicitação de vendedor, em vez de só aprovar ou rejeitar.
--
-- Estado novo `aguardando_documento`: a solicitação sai da fila da moderação
-- e fica esperando a pessoa. A linha guarda QUAL documento foi pedido, a
-- mensagem da moderação, quando e por quem. Enviado o documento, a
-- solicitação volta a `pendente` e os campos são limpos (o histórico fica em
-- usuario_vendedor_autorizacao_evento: documento_pedido / documento_enviado).
--
-- Aditiva. Reverter: voltar os dois CHECK e DROP COLUMN das quatro colunas
-- (antes, passar para 'pendente' quem estiver em 'aguardando_documento').

ALTER TABLE usuario_vendedor_autorizacao DROP CONSTRAINT usuario_vendedor_autorizacao_status_check;
ALTER TABLE usuario_vendedor_autorizacao ADD CONSTRAINT usuario_vendedor_autorizacao_status_check
    CHECK (status IN ('pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada'));
ALTER TABLE usuario_vendedor_autorizacao
    ADD COLUMN documento_pedido VARCHAR(120),
    ADD COLUMN documento_pedido_mensagem TEXT,
    ADD COLUMN documento_pedido_em TIMESTAMP(3),
    ADD COLUMN documento_pedido_por UUID;
COMMENT ON COLUMN usuario_vendedor_autorizacao.documento_pedido IS 'Documento que a moderação pediu (status aguardando_documento). NULL fora desse estado.';

ALTER TABLE usuario_vendedor_autorizacao_evento DROP CONSTRAINT usuario_vendedor_autorizacao_evento_acao_check;
ALTER TABLE usuario_vendedor_autorizacao_evento ADD CONSTRAINT usuario_vendedor_autorizacao_evento_acao_check
    CHECK (acao IN ('aprovada', 'rejeitada', 'revogada', 'reativada', 'documento_pedido', 'documento_enviado'));
