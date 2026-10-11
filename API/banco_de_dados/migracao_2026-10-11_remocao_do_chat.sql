-- 2026-10-11 — Remoção do chat interno.
--
-- A conversa entre comprador e vendedor passa a ser pelo WhatsApp: o
-- comprador informa o número no checkout (obrigatório, junto do endereço) e o
-- pedido mostra o número de cada lado. As tabelas conversa/mensagem e as
-- colunas da denúncia que citavam uma mensagem saem. Também em
-- banco_de_dados/criacao_das_tabelas.sql.

ALTER TABLE denuncia DROP CONSTRAINT IF EXISTS fk_denuncia_mensagem_id;
ALTER TABLE denuncia DROP CONSTRAINT IF EXISTS fk_denuncia_conversa_id;
ALTER TABLE denuncia DROP COLUMN IF EXISTS mensagem_id;
ALTER TABLE denuncia DROP COLUMN IF EXISTS conversa_id;

DROP TABLE IF EXISTS mensagem;
DROP TABLE IF EXISTS conversa;

-- Avisos antigos de mensagem (sino) não apontam mais para nada.
DELETE FROM notificacao WHERE tipo = 'nova_mensagem' OR ref_tipo = 'conversa';
