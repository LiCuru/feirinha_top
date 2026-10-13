-- 2026-10-12 — Remoção da integração com a Efí (PSP).
--
-- A plataforma não é intermediadora financeira: todo pagamento de compra é
-- Pix manual direto para a chave do vendedor ou do grupo, e a única
-- confirmação de Pix recebido pela plataforma é a da mensalidade de quem
-- vende (assinatura). Saem as colunas da conta Efí (favorecido do split
-- nativo) e o id da configuração de split na Efí. A tabela `repasse` fica:
-- é o ledger do repasse grupo→pessoa (lotes), que continua.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE usuario DROP COLUMN IF EXISTS efi_conta;
ALTER TABLE grupo DROP COLUMN IF EXISTS efi_conta;
ALTER TABLE pagamento_pix DROP COLUMN IF EXISTS split_config_id;
COMMENT ON COLUMN pagamento_pix.split_mode IS 'Sempre manual: o comprador paga direto na chave do vendedor/grupo; a divisão em `splits` é informativa.';
