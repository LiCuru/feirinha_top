-- 2026-12-05: federação entre feirinhas (D116) — parte 1, o catálogo.
--
-- usuario/grupo.anuncios_viajam: os anúncios de quem vende entram no catálogo
-- público que outras feirinhas leem (GET /federacao/catalogo). Nasce TRUE: o
-- anúncio já é público na vitrine; a chave existe para quem não quer aparecer
-- no site de outra operadora (Configurações da pessoa / do grupo).
--
-- Reverter: ALTER TABLE usuario DROP COLUMN anuncios_viajam;
-- ALTER TABLE grupo DROP COLUMN anuncios_viajam;

ALTER TABLE usuario ADD COLUMN anuncios_viajam BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE grupo ADD COLUMN anuncios_viajam BOOLEAN NOT NULL DEFAULT TRUE;

-- Parte 2, a lista de confiança e a cópia dos anúncios de fora.
--
-- Reverter: DROP TABLE anuncio_federado; DROP TABLE feirinha_confiada;

-- feirinha_confiada
-- Federação (D116, 2026-12-05): a lista de confiança. Cada linha é outra
-- instalação da Feirinha cujo catálogo público esta feirinha BUSCA de tempos
-- em tempos. Cadastrada à mão por quem tem `moderacao / gerenciar`.
-- url_site é o endereço do app de lá: todo link para anúncio e vitrine é
-- montado a partir dele, nunca vem do catálogo. ativa = FALSE é a feirinha
-- "cortada": continua na lista, não é buscada e nada dela aparece.
CREATE TABLE feirinha_confiada (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(80) NOT NULL,
    url_site VARCHAR(200) NOT NULL,
    url_catalogo VARCHAR(300) NOT NULL,
    -- Teto de anúncios aceitos desta feirinha (o que passar é ignorado).
    teto_anuncios INTEGER NOT NULL DEFAULT 200 CHECK (teto_anuncios BETWEEN 1 AND 2000),
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    cortada_em TIMESTAMP(3),
    cortada_por UUID,
    cortada_motivo VARCHAR(300),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Última tentativa, último sucesso (é ele que dá validade aos anúncios),
    -- o erro da última tentativa e quantos anúncios vieram.
    ultima_busca_em TIMESTAMP(3),
    ultimo_sucesso_em TIMESTAMP(3),
    ultimo_erro VARCHAR(300),
    ultima_contagem INTEGER,
    CONSTRAINT feirinha_confiada_url_site_key UNIQUE (url_site)
);

COMMENT ON TABLE feirinha_confiada IS 'Federação (D116): outras instalações da Feirinha cujo catálogo público esta busca. Lista de confiança manual.';

-- anuncio_federado
-- Cópia local de um anúncio do catálogo de outra feirinha. Só o que o
-- catálogo traz: nada de estoque, destaque, avaliação ou contato. A venda
-- acontece na feirinha de origem.
-- data_ordenacao = a data da origem, limitada pela primeira vez que esta
-- feirinha viu o anúncio, e nunca mais muda (a origem não "renova" a data).
-- confirmado_em = a última busca bem-sucedida em que o anúncio veio; ele só
-- aparece se veio na última busca boa da feirinha dele.
-- imagens = [{origem, url, key}]: as fotos são copiadas para o nosso acervo.
CREATE TABLE anuncio_federado (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    feirinha_id UUID NOT NULL REFERENCES feirinha_confiada(id) ON DELETE CASCADE,
    id_origem UUID NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT,
    preco_min DECIMAL(12,2),
    preco_max DECIMAL(12,2),
    unidade VARCHAR(40),
    imagens JSONB NOT NULL DEFAULT '[]',
    etiquetas JSONB NOT NULL DEFAULT '[]',
    vendedor_tipo VARCHAR(10) NOT NULL CHECK (vendedor_tipo IN ('pessoa', 'grupo')),
    vendedor_nome VARCHAR(120) NOT NULL,
    vendedor_slug VARCHAR(80),
    entrega JSONB NOT NULL DEFAULT '{}',
    criado_em_origem TIMESTAMP(3) NOT NULL,
    visto_primeiro_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_ordenacao TIMESTAMP(3) NOT NULL,
    confirmado_em TIMESTAMP(3) NOT NULL,
    -- Moderação daqui: esconder este anúncio de fora.
    oculto_em TIMESTAMP(3),
    oculto_por UUID,
    oculto_motivo VARCHAR(300),
    CONSTRAINT anuncio_federado_origem_key UNIQUE (feirinha_id, id_origem)
);

CREATE INDEX idx_anuncio_federado_feirinha_confirmado ON anuncio_federado (feirinha_id, confirmado_em);

COMMENT ON TABLE anuncio_federado IS 'Federação (D116): cópia local dos anúncios do catálogo de uma feirinha da lista de confiança. A venda fica na origem.';
