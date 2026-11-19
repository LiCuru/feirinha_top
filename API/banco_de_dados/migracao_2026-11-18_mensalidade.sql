-- D93 (2026-11-18): a mensalidade volta, em versão manual.
--
-- Quem usa a Feirinha para vender (pessoa ou grupo) paga uma mensalidade por
-- Pix para a conta do grupo da plataforma, anexa o comprovante e a operadora
-- confere e confirma: o cliente fica liberado por mais um mês. Sem provedor
-- de pagamento, sem webhook. Primeiro mês é de teste; a operadora pode dar
-- cortesia. Cada período é uma linha (append-only); "vencida" e "suspensa"
-- são derivadas da última linha, nunca gravadas.
--
-- Aditiva: só cria tabelas. Reverter = DROP TABLE das três.

CREATE TABLE mensalidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Exatamente um dos dois: o cliente.
    usuario_id UUID,
    grupo_id UUID,
    -- teste = primeiro mês; paga = Pix conferido; cortesia = dispensa da operadora
    tipo VARCHAR(10) NOT NULL,
    meses INTEGER NOT NULL DEFAULT 1,
    -- O que entrou de fato (0 em teste e cortesia).
    valor_centavos INTEGER NOT NULL DEFAULT 0,
    -- O que o período custaria pela tabela do dia (NULL = preço ainda não definido).
    valor_tabela_centavos INTEGER,
    valido_de TIMESTAMP(3) NOT NULL,
    valido_ate TIMESTAMP(3) NOT NULL,
    motivo VARCHAR(300),
    -- Quem registrou (NULL = o sistema, no mês de teste).
    marcado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL)),
    CHECK (tipo IN ('teste', 'paga', 'cortesia')),
    CHECK (meses BETWEEN 1 AND 12),
    CHECK (valido_ate > valido_de)
);
CREATE INDEX idx_mensalidade_usuario ON mensalidade (usuario_id, valido_ate DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_mensalidade_grupo ON mensalidade (grupo_id, valido_ate DESC) WHERE grupo_id IS NOT NULL;
-- Um mês de teste por cliente, para sempre.
CREATE UNIQUE INDEX uq_mensalidade_teste_usuario ON mensalidade (usuario_id) WHERE tipo = 'teste' AND usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_mensalidade_teste_grupo ON mensalidade (grupo_id) WHERE tipo = 'teste' AND grupo_id IS NOT NULL;
COMMENT ON TABLE mensalidade IS 'D93: períodos da mensalidade de quem vende (pessoa ou grupo). Append-only: teste (1º mês), paga (Pix conferido pela operadora) ou cortesia. A situação é derivada da linha de maior valido_ate.';

CREATE TABLE mensalidade_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    grupo_id UUID,
    -- O valor da tabela no dia do envio (o que a pessoa viu para pagar).
    valor_centavos INTEGER NOT NULL DEFAULT 0,
    observacao VARCHAR(300),
    imagem_id UUID NOT NULL,
    enviado_por UUID NOT NULL,
    -- pendente | confirmado | recusado
    status VARCHAR(12) NOT NULL DEFAULT 'pendente',
    mensalidade_id UUID,
    decidido_por UUID,
    decidido_em TIMESTAMP(3),
    motivo_recusa VARCHAR(300),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL)),
    CHECK (status IN ('pendente', 'confirmado', 'recusado'))
);
CREATE INDEX idx_mensalidade_comprovante_status ON mensalidade_comprovante (status, created_at DESC);
CREATE INDEX idx_mensalidade_comprovante_usuario ON mensalidade_comprovante (usuario_id, created_at DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_mensalidade_comprovante_grupo ON mensalidade_comprovante (grupo_id, created_at DESC) WHERE grupo_id IS NOT NULL;
-- Um comprovante aguardando conferência por cliente.
CREATE UNIQUE INDEX uq_mensalidade_comprovante_pendente_usuario ON mensalidade_comprovante (usuario_id) WHERE status = 'pendente' AND usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_mensalidade_comprovante_pendente_grupo ON mensalidade_comprovante (grupo_id) WHERE status = 'pendente' AND grupo_id IS NOT NULL;
COMMENT ON TABLE mensalidade_comprovante IS 'D93: comprovante do Pix da mensalidade. pendente → confirmado (gera a linha em mensalidade) ou recusado (com motivo). Arquivo no bucket privado, lido pelo proxy autenticado.';

CREATE TABLE mensalidade_preco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- usuario = quem vende sozinho; grupo = o grupo
    alvo VARCHAR(8) NOT NULL,
    valor_centavos INTEGER NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (alvo IN ('usuario', 'grupo')),
    CHECK (valor_centavos >= 0)
);
CREATE INDEX idx_mensalidade_preco_alvo ON mensalidade_preco (alvo, created_at DESC);
COMMENT ON TABLE mensalidade_preco IS 'D93: tabela de preços da mensalidade, append-only. Vale a linha mais nova de cada alvo; sem linha, o preço ainda não foi definido.';
