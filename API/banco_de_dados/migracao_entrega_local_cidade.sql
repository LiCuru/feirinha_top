-- =============================================================================
-- MIGRAÇÃO: cidades de entrega local do vendedor (usuário e grupo)
-- =============================================================================
-- Data: 2026-07-30
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_entrega_local_cidade.sql --schema prisma/schema.prisma
--
-- entrega_local_cidade — cidades onde um vendedor faz entrega LOCAL, além do
-- próprio município. Exatamente um de (usuario_id, grupo_id) preenchido — a
-- config pertence ao dono da venda: o grupo num anúncio grupo-branded, senão
-- o usuário. Sem linhas = entrega local só no município do endereço do
-- vendedor (comportamento anterior mantido). O FreteService casa o destino do
-- comprador por ibge_code quando ambos têm, senão por (cidade, uf)
-- normalizados.
-- =============================================================================

CREATE TABLE IF NOT EXISTS entrega_local_cidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    grupo_id UUID,
    cidade VARCHAR(120) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    ibge_code VARCHAR(10),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_entrega_local_cidade_dono
        CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL)),
    CONSTRAINT fk_entrega_local_cidade_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE,
    CONSTRAINT fk_entrega_local_cidade_grupo
        FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entrega_local_cidade_usuario ON entrega_local_cidade (usuario_id);
CREATE INDEX IF NOT EXISTS idx_entrega_local_cidade_grupo ON entrega_local_cidade (grupo_id);

COMMENT ON TABLE entrega_local_cidade IS 'Cidades onde o vendedor (usuário XOR grupo) faz entrega local além do próprio município. Sem linhas = só o município do endereço do vendedor.';
