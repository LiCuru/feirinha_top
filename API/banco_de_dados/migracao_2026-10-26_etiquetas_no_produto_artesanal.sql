-- 2026-10-26 — Etiquetas também no PRODUTO (card de Produção/Finanças).
--
-- O card de Finanças é, na maioria das vezes, a linha do produto (o anúncio
-- vinculado a uma produção não vira linha própria). Para etiquetar qualquer
-- card de lá, a etiqueta passa a poder pendurar no produto_artesanal além do
-- anúncio. Mesma tabela produto_tag (dono = pessoa ou grupo); a linha de
-- Finanças mostra a união das etiquetas do produto e dos anúncios ligados a ele.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

CREATE TABLE IF NOT EXISTS produto_artesanal_tag (
    produto_artesanal_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (produto_artesanal_id, tag_id),
    CONSTRAINT fk_produto_artesanal_tag_produto FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_artesanal_tag_tag FOREIGN KEY (tag_id) REFERENCES produto_tag(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_artesanal_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS produto_artesanal_tag_tag_id_idx ON produto_artesanal_tag (tag_id);
