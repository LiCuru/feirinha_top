-- 2026-10-26 — Etiquetas de produto (categorias livres nos anúncios).
--
-- A pessoa (ou o grupo, sob a lente) põe etiquetas nos anúncios — "doces",
-- "artesanato", "horta" — e Finanças mostra um card por etiqueta somando o
-- que cada categoria vendeu e gastou. A etiqueta é do DONO da venda (pessoa
-- ou grupo), sem repetição por dono (nome_chave = minúsculas, espaços
-- normalizados). Ligação N:N com o anúncio; etiqueta sem anúncio é apagada.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS produto_tag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Dono: pessoa (fora de grupo) OU grupo. Exatamente um dos dois.
    usuario_id UUID,
    grupo_id UUID,
    nome VARCHAR(40) NOT NULL,
    nome_chave VARCHAR(40) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_produto_tag_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_tag_grupo FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT ck_produto_tag_dono CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS produto_tag_usuario_id_nome_chave_key ON produto_tag (usuario_id, nome_chave);
CREATE UNIQUE INDEX IF NOT EXISTS produto_tag_grupo_id_nome_chave_key ON produto_tag (grupo_id, nome_chave);
COMMENT ON TABLE produto_tag IS 'Etiquetas (categorias livres) de anúncios, por dono da venda (pessoa ou grupo).';

CREATE TABLE IF NOT EXISTS produto_venda_tag (
    produto_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (produto_id, tag_id),
    CONSTRAINT fk_produto_venda_tag_produto FOREIGN KEY (produto_id) REFERENCES produto_venda(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_venda_tag_tag FOREIGN KEY (tag_id) REFERENCES produto_tag(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_venda_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS produto_venda_tag_tag_id_idx ON produto_venda_tag (tag_id);
