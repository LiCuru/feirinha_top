-- 2026-11-13: registro único de E2E, valendo para as duas pernas.
-- Cada tabela já recusava E2E repetido (migracao_2026-11-13_e2e_unico.sql),
-- mas o MESMO E2E num pagamento de um pedido e num reembolso de outro só era
-- barrado pelo código (busca antes de gravar): duas requisições juntas
-- passavam. Agora todo E2E informado entra aqui, e a chave primária recusa o
-- segundo uso. O mesmo pedido pode reenviar o próprio E2E na mesma perna.
-- Aditivo e idempotente. Volta: DROP TABLE pix_e2e_usado.
BEGIN;
CREATE TABLE IF NOT EXISTS pix_e2e_usado (
    e2e_id VARCHAR(32) PRIMARY KEY,
    compra_id UUID NOT NULL,
    perna VARCHAR(10) NOT NULL,
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pix_e2e_usado_compra FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE CASCADE,
    CONSTRAINT ck_pix_e2e_usado_perna CHECK (perna IN ('pagamento', 'reembolso'))
);
CREATE INDEX IF NOT EXISTS idx_pix_e2e_usado_compra ON pix_e2e_usado (compra_id);
COMMENT ON TABLE pix_e2e_usado IS 'Registro único de identificadores Pix (E2E) informados: um E2E vale para UM pedido e UMA perna (pagamento do comprador ou reembolso do vendedor). A chave primária é quem garante, no banco, que o mesmo E2E não aparece num pagamento e num reembolso de pedidos diferentes (2026-11-13).';
-- O que já existe entra no registro (hoje não há nenhum E2E gravado).
INSERT INTO pix_e2e_usado (e2e_id, compra_id, perna)
SELECT c.e2e_id, p.compra_id, 'pagamento' FROM pagamento_pix_comprovante c JOIN pagamento_pix p ON p.id = c.pagamento_pix_id
 WHERE c.e2e_id IS NOT NULL ON CONFLICT (e2e_id) DO NOTHING;
INSERT INTO pix_e2e_usado (e2e_id, compra_id, perna)
SELECT reembolso_e2e_id, id, 'reembolso' FROM compra WHERE reembolso_e2e_id IS NOT NULL ON CONFLICT (e2e_id) DO NOTHING;
COMMIT;
