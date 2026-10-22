-- 2026-10-21 — Confirmação automática de Pix pela API do banco de quem vende.
--
-- A vendedora (ou o grupo) liga a própria conta com API Pix (hoje: Efí). A
-- cobrança do pedido passa a nascer no banco DELA, com o nosso txid, e o
-- pagamento é confirmado pelo banco — webhook + varredura — sem comprovante
-- nem baixa manual. O dinheiro continua indo direto para a conta dela (D61);
-- a plataforma só automatiza o que ela faria no app do banco. As credenciais
-- ficam cifradas (AES-256-GCM, chave COFRE_CHAVE fora do banco de dados).
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS conta_bancaria_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID REFERENCES usuario(id) ON DELETE CASCADE,
    grupo_id UUID REFERENCES grupo(id) ON DELETE CASCADE,
    banco VARCHAR(20) NOT NULL,
    ambiente VARCHAR(15) NOT NULL DEFAULT 'producao'
        CHECK (ambiente IN ('producao', 'homologacao')),
    chave_pix VARCHAR(255) NOT NULL,
    client_id_cifrado TEXT NOT NULL,
    client_secret_cifrado TEXT NOT NULL,
    certificado_cifrado TEXT NOT NULL,
    certificado_senha_cifrada TEXT,
    certificado_nome VARCHAR(120),
    client_id_final VARCHAR(8),
    webhook_token VARCHAR(64) NOT NULL,
    webhook_url VARCHAR(500),
    webhook_registrado_em TIMESTAMP(3),
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'ativa')),
    escopos VARCHAR(500),
    ultimo_teste_em TIMESTAMP(3),
    ultimo_erro VARCHAR(500),
    ultimo_erro_em TIMESTAMP(3),
    criado_por UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT conta_bancaria_api_usuario_id_key UNIQUE (usuario_id),
    CONSTRAINT conta_bancaria_api_grupo_id_key UNIQUE (grupo_id),
    CONSTRAINT conta_bancaria_api_webhook_token_key UNIQUE (webhook_token),
    -- Exatamente um dono: a pessoa OU o grupo.
    CONSTRAINT conta_bancaria_api_dono_check CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
);

COMMENT ON TABLE conta_bancaria_api IS 'Credenciais da API Pix do banco da própria vendedora/do grupo (2026-10-21): a cobrança nasce no banco dela e o pagamento é confirmado pelo banco. Segredos cifrados pelo cofre (COFRE_CHAVE). A plataforma não recebe o dinheiro (D61).';
COMMENT ON COLUMN conta_bancaria_api.status IS 'pendente (salva, teste ainda não passou) | ativa (conexão testada, escopos conferidos, webhook registrado) — só ativa cria cobrança no banco.';
COMMENT ON COLUMN conta_bancaria_api.webhook_token IS 'Segredo aleatório da URL do webhook desta conta (/webhooks/pix/:token). O aviso do banco é só gatilho: a baixa só sai depois de reconsultar a cobrança no banco com as credenciais da conta.';

ALTER TABLE pagamento_pix ADD COLUMN IF NOT EXISTS conta_bancaria_api_id UUID
    REFERENCES conta_bancaria_api(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS pagamento_pix_conta_bancaria_api_id_pix_status_idx
    ON pagamento_pix (conta_bancaria_api_id, pix_status);

COMMENT ON COLUMN pagamento_pix.conta_bancaria_api_id IS 'Conta com API Pix cujas credenciais criaram a cobrança (cob) com este txid; NULL = BR Code estático, confirmação pelo comprovante.';
