-- 2026-10-22 — A mensalidade de quem vende passa a ser confirmada pelo banco,
-- igual ao pagamento de um pedido.
--
-- Antes: chave Pix estática da plataforma (env) + comprovante anexado + um
-- operador conferindo o extrato. Agora: a PLATAFORMA liga a própria conta com
-- API Pix (a mesma tabela conta_bancaria_api das vendedoras, com
-- plataforma = true); cada pagamento de mensalidade vira uma cobrança
-- dinâmica criada no banco da plataforma com o nosso txid; o banco avisa
-- (webhook), a varredura confere e a tela pergunta "já caiu?" — e a baixa só
-- sai depois de reconsultar a cobrança no banco. Confirmou = nasce a linha em
-- `assinatura`. Também em banco_de_dados/criacao_das_tabelas.sql.

-- Um terceiro dono possível para a conta bancária: a plataforma (uma só).
ALTER TABLE conta_bancaria_api ADD COLUMN IF NOT EXISTS plataforma BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE conta_bancaria_api DROP CONSTRAINT IF EXISTS conta_bancaria_api_dono_check;
ALTER TABLE conta_bancaria_api ADD CONSTRAINT conta_bancaria_api_dono_check
    CHECK ((usuario_id IS NOT NULL)::int + (grupo_id IS NOT NULL)::int + plataforma::int = 1);
CREATE UNIQUE INDEX IF NOT EXISTS uq_conta_bancaria_api_plataforma ON conta_bancaria_api (plataforma) WHERE plataforma;
COMMENT ON COLUMN conta_bancaria_api.plataforma IS 'true = a conta da PLATAFORMA, que recebe a mensalidade de quem vende (2026-10-22). Só pode existir uma. Exatamente um dono por linha: pessoa, grupo ou plataforma.';

CREATE TABLE IF NOT EXISTS assinatura_cobranca (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Exatamente um dos dois: quem paga.
    usuario_id UUID REFERENCES usuario(id) ON DELETE CASCADE,
    grupo_id UUID REFERENCES grupo(id) ON DELETE CASCADE,
    plano VARCHAR(20) NOT NULL,
    meses INTEGER NOT NULL DEFAULT 1,
    valor_centavos INTEGER NOT NULL,
    -- O txid da cob criada no banco da plataforma (é por ele que o webhook,
    -- a varredura e a consulta reencontram a cobrança).
    txid VARCHAR(35) NOT NULL,
    -- Pix copia-e-cola devolvido pelo banco (o QR é desenhado a partir dele).
    qr_code_text TEXT NOT NULL,
    conta_bancaria_api_id UUID REFERENCES conta_bancaria_api(id) ON DELETE SET NULL,
    -- pendente | paga | expirada | cancelada
    status VARCHAR(12) NOT NULL DEFAULT 'pendente',
    expires_at TIMESTAMP(3) NOT NULL,
    paid_at TIMESTAMP(3),
    pix_e2e VARCHAR(32),
    -- A linha de `assinatura` que esta cobrança gerou ao ser paga.
    assinatura_id UUID,
    ultimo_payload JSONB,
    criado_por UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assinatura_cobranca_txid_key UNIQUE (txid),
    CHECK ((usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL)),
    CHECK (plano IN ('individual', 'grupo_ate_10', 'grupo_ate_25', 'grupo_acima')),
    CHECK (status IN ('pendente', 'paga', 'expirada', 'cancelada')),
    CHECK (meses BETWEEN 1 AND 12)
);

CREATE INDEX IF NOT EXISTS idx_assinatura_cobranca_usuario ON assinatura_cobranca (usuario_id, created_at DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assinatura_cobranca_grupo ON assinatura_cobranca (grupo_id, created_at DESC) WHERE grupo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assinatura_cobranca_conta_status ON assinatura_cobranca (conta_bancaria_api_id, status);

COMMENT ON TABLE assinatura_cobranca IS 'Cobrança Pix dinâmica da mensalidade de quem vende (2026-10-22), criada na API Pix do banco da PLATAFORMA com o nosso txid. Confirmada pelo banco (webhook/varredura/consulta, sempre reconsultando a cob) → nasce a linha em assinatura. Substitui chave estática + comprovante.';
COMMENT ON COLUMN assinatura_cobranca.status IS 'pendente (QR no ar) | paga (banco devolveu CONCLUIDA; assinatura_id preenchido) | expirada (passou de expires_at sem pagar) | cancelada (quem paga desistiu; cob removida no banco).';

-- O comentário da tabela descrevia o modelo antigo (Pix manual ao CNPJ).
COMMENT ON TABLE assinatura IS 'Mensalidade de quem vende (D35), append-only. Uma linha por pagamento/cortesia com período; vencida = última linha com valido_ate < now(). Paga por cobrança Pix dinâmica no banco da plataforma (assinatura_cobranca, confirmada pelo banco) ou registrada à mão pelo admin financeiro (cortesia). Gate atrás de COBRANCA_ATIVA.';
