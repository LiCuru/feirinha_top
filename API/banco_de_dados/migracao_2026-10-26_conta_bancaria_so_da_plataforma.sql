-- 2026-10-26 (D73) — Sai a conta com API Pix da própria vendedora/do grupo.
--
-- Criar a credencial no painel do provedor é tarefa de computador (inviável
-- para quem vende pelo celular) e guardar um token que move dinheiro de cada
-- vendedora era risco demais para a plataforma carregar. Os pedidos voltam ao
-- Pix manual (chave + comprovante + baixa). Fica só a conta da PLATAFORMA
-- (2026-10-22), que confirma a mensalidade. Também em
-- banco_de_dados/criacao_das_tabelas.sql.

-- Contas de vendedoras/grupos deixam de existir (as credenciais cifradas somem).
DELETE FROM conta_bancaria_api WHERE NOT plataforma;

-- O pedido não aponta mais para uma conta: todo pagamento_pix é BR Code estático.
ALTER TABLE pagamento_pix DROP COLUMN IF EXISTS conta_bancaria_api_id;

ALTER TABLE conta_bancaria_api DROP CONSTRAINT IF EXISTS conta_bancaria_api_dono_check;
ALTER TABLE conta_bancaria_api DROP COLUMN IF EXISTS usuario_id;
ALTER TABLE conta_bancaria_api DROP COLUMN IF EXISTS grupo_id;
ALTER TABLE conta_bancaria_api ALTER COLUMN plataforma SET DEFAULT true;
-- Toda linha é a conta da plataforma; o índice único parcial já garante uma só.
ALTER TABLE conta_bancaria_api ADD CONSTRAINT conta_bancaria_api_plataforma_check CHECK (plataforma);

COMMENT ON TABLE conta_bancaria_api IS 'Conta da PLATAFORMA com API Pix (2026-10-22): a cobrança de cada mensalidade nasce nela e é confirmada pelo provedor. Segredos cifrados pelo cofre (COFRE_CHAVE). Até D73 (2026-10-26) guardava também a conta da própria vendedora/do grupo — saiu.';
COMMENT ON COLUMN conta_bancaria_api.plataforma IS 'Sempre true (D73): só existe a conta da plataforma, uma só (índice único parcial).';
