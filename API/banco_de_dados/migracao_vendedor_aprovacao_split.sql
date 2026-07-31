-- =============================================================================
-- MIGRAÇÃO: aprovação manual de vendedores + split de pagamento por grupo
-- =============================================================================
-- Data: 2026-07-30
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_vendedor_aprovacao_split.sql --schema prisma/schema.prisma
--
-- 1. usuario_vendedor_autorizacao — fila de aprovação manual de vendedores
--    (Tier 0 do onboarding). Mesmo shape da usuario_sementes_autorizacao:
--    o usuário solicita, anexa documentos (CPF etc.), um moderador aprova/
--    rejeita/revoga. "Está aprovado?" = última linha com status='aprovada'.
-- 2. vendedor_documento_imagem — documentos anexados à solicitação. Tabela
--    própria (não reutiliza documento_imagem) para não mexer no FK NOT NULL
--    da fila de sementes.
-- 3. pagamento_pix.split_mode / split_config_id — como o split foi executado:
--    'ledger' (registrado no JSON `splits`, repasse manual) ou 'psp' (split
--    nativo da Efí — exige que todos os favorecidos tenham conta Efí).
-- 4. usuario.efi_conta / grupo.efi_conta — número da conta Efí do favorecido,
--    necessário apenas para o split nativo no PSP (favorecido: {cpf, conta}).
-- =============================================================================

-- 1. Fila de aprovação de vendedores --------------------------------------------
CREATE TABLE IF NOT EXISTS usuario_vendedor_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- pendente   : aguardando revisão do moderador
    -- aprovada   : revisor aceitou; o usuário pode publicar anúncios
    -- rejeitada  : documentos insuficientes (rejection_reason preenchido)
    -- revogada   : moderador revogou uma aprovação anterior
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT,
    CONSTRAINT fk_vendedor_autorizacao_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE,
    CONSTRAINT fk_vendedor_autorizacao_reviewer
        FOREIGN KEY (reviewed_by) REFERENCES usuario (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_usuario_vendedor_autorizacao_user_status
    ON usuario_vendedor_autorizacao (usuario_id, status);
CREATE INDEX IF NOT EXISTS idx_usuario_vendedor_autorizacao_pending
    ON usuario_vendedor_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE usuario_vendedor_autorizacao IS 'Fila de aprovação manual de vendedores (Tier 0). Última linha aprovada = vendedor autorizado a anunciar.';
COMMENT ON COLUMN usuario_vendedor_autorizacao.status IS 'pendente → aprovada/rejeitada/revogada. Última linha aprovada = autorização ativa.';

-- 2. Documentos anexados --------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendedor_documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_vendedor_documento_autorizacao
        FOREIGN KEY (autorizacao_id) REFERENCES usuario_vendedor_autorizacao (id) ON DELETE CASCADE,
    CONSTRAINT fk_vendedor_documento_imagem
        FOREIGN KEY (imagem_id) REFERENCES imagem (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_vendedor_documento_imagem_autorizacao
    ON vendedor_documento_imagem (autorizacao_id);

COMMENT ON TABLE vendedor_documento_imagem IS 'Documentos (imagens) anexados a uma solicitação de aprovação de vendedor (CPF, comprovantes etc.). LGPD: minimização — revisar e então apagar; manter só o veredito.';

-- 3. pagamento_pix: rastro do split ---------------------------------------------
ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS split_mode VARCHAR(10);
ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS split_config_id VARCHAR(60);

COMMENT ON COLUMN pagamento_pix.split_mode IS 'ledger = divisão registrada em `splits` (repasse manual); psp = split nativo Efí vinculado à cobrança.';
COMMENT ON COLUMN pagamento_pix.split_config_id IS 'ID da configuração de split na Efí (/v2/gn/split/config) quando split_mode=psp.';

-- 4. Conta Efí dos favorecidos ---------------------------------------------------
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS efi_conta VARCHAR(20);
ALTER TABLE grupo   ADD COLUMN IF NOT EXISTS efi_conta VARCHAR(20);

COMMENT ON COLUMN usuario.efi_conta IS 'Número da conta Efí do usuário — favorecido do split nativo Pix (split só funciona entre contas Efí). NULL = repasse via ledger.';
COMMENT ON COLUMN grupo.efi_conta IS 'Número da conta Efí do grupo — favorecido do split nativo Pix. NULL = repasse via ledger.';

-- 5. Semântica da comissão do grupo (tabela já existia, sem uso até agora) -------
COMMENT ON TABLE grupo_commission IS 'Histórico append-only do percentual de comissão do grupo: a última linha por created_at vale. commission_percent = % de uma venda com marca do grupo que fica com o GRUPO; o restante vai ao produtor (usuario_vendedor_id).';
COMMENT ON COLUMN grupo_commission.commission_percent IS '0.00–100.00. Parte do grupo numa venda grupo-branded; 100 − x = parte do produtor.';
