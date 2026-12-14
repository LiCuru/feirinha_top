-- 2026-12-13 (D136): a moderação pode pedir um documento ao GRUPO antes de
-- aprovar a venda, como já pede à pessoa (D95).
--
-- Até aqui a fila de grupos só tinha aprovar ou rejeitar, e o pedido do grupo
-- não levava documento nenhum. Faltando um contrato social, um CNPJ, a ata de
-- uma associação, a moderação tinha de rejeitar e o grupo começar de novo.
--
-- Estado novo `aguardando_documento`: o pedido sai da fila e espera o grupo.
-- A linha guarda QUAL documento foi pedido, a mensagem, quando e por quem.
-- Quem administra o grupo envia a foto; o pedido volta a `pendente` e os
-- campos são limpos (o histórico fica em grupo_vendedor_autorizacao_evento).
-- O arquivo mora no bucket privado; só a moderação abre.
--
-- Aditiva. Reverter: passar para 'pendente' quem estiver em
-- 'aguardando_documento', voltar os dois CHECK, DROP da tabela e das colunas.

ALTER TABLE grupo_vendedor_autorizacao DROP CONSTRAINT grupo_vendedor_autorizacao_status_check;
ALTER TABLE grupo_vendedor_autorizacao ADD CONSTRAINT grupo_vendedor_autorizacao_status_check
    CHECK (status IN ('pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada'));
ALTER TABLE grupo_vendedor_autorizacao
    ADD COLUMN documento_pedido VARCHAR(120),
    ADD COLUMN documento_pedido_mensagem TEXT,
    ADD COLUMN documento_pedido_em TIMESTAMP(3),
    ADD COLUMN documento_pedido_por UUID;

ALTER TABLE grupo_vendedor_autorizacao_evento DROP CONSTRAINT grupo_vendedor_autorizacao_evento_acao_check;
ALTER TABLE grupo_vendedor_autorizacao_evento ADD CONSTRAINT grupo_vendedor_autorizacao_evento_acao_check
    CHECK (acao IN ('aprovada', 'rejeitada', 'revogada', 'reativada', 'documento_pedido', 'documento_enviado'));

CREATE TABLE grupo_vendedor_documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    enviado_por UUID,
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_grupo_vendedor_documento_imagem_autorizacao
    ON grupo_vendedor_documento_imagem (autorizacao_id);

COMMENT ON TABLE grupo_vendedor_documento_imagem IS 'Documentos que a moderação pediu ao grupo antes de aprovar a venda (D136). Arquivo no bucket privado.';

ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES grupo_vendedor_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_imagem
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_enviado_por
    FOREIGN KEY (enviado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;
