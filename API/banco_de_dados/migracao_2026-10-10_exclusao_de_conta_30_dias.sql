-- 2026-10-10 — Exclusão de conta com carência de 30 dias (D57).
--
-- "Apagar minha conta" deixa de apagar na hora: marca o pedido em
-- exclusao_solicitada_em, encerra as sessões e tira os anúncios da vitrine.
-- Entrar de novo dentro do prazo mostra a tela de cancelar. Uma varredura
-- diária (ContaExclusaoService) executa o apagamento (UserService.deleteUser)
-- quando o pedido completa a carência. NULL = nenhum pedido pendente.
-- Também em banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS exclusao_solicitada_em TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS idx_usuario_exclusao_pendente
    ON usuario (exclusao_solicitada_em)
    WHERE exclusao_solicitada_em IS NOT NULL AND deleted = FALSE;
