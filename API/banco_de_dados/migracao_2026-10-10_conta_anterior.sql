-- 2026-10-10 — Recuperação do histórico de uma conta apagada (D57, parte 2).
--
-- Quando a conta é apagada, o retrato fiscal fica em cadastro_fiscal_historico
-- (motivo 'exclusao_de_conta') e os pedidos ficam com "Conta removida". Uma
-- conta NOVA com o mesmo CPF/CNPJ NÃO é ligada a isso automaticamente — seria
-- a porta para quem conhece o CPF de alguém "herdar" o histórico. A ligação só
-- acontece por ato da moderação, depois de aprovar o documento de identidade
-- da conta nova (ContaAnteriorService.vincular). Sem relação Prisma, padrão
-- de nota_fiscal_imagem_id. Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS conta_anterior_id UUID;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS conta_anterior_vinculada_em TIMESTAMP(3);
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS conta_anterior_vinculada_por UUID;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_usuario_conta_anterior') THEN
        ALTER TABLE usuario ADD CONSTRAINT fk_usuario_conta_anterior
            FOREIGN KEY (conta_anterior_id) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_usuario_conta_anterior_vinculada_por') THEN
        ALTER TABLE usuario ADD CONSTRAINT fk_usuario_conta_anterior_vinculada_por
            FOREIGN KEY (conta_anterior_vinculada_por) REFERENCES usuario(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Uma conta apagada só pode ser recuperada por UMA conta nova.
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_conta_anterior ON usuario (conta_anterior_id) WHERE conta_anterior_id IS NOT NULL;
