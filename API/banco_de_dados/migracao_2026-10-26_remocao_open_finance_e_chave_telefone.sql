-- 2026-10-26 (D74) — Sai o "Pagar pelo meu banco" (Pix pelo Open Finance,
-- D64) e as chaves Pix de telefone ganham o +55.
--
-- 1. Open Finance: nunca houve iniciador contratado; só o banco de mentira em
--    dev. A operadora pediu "deixe como era antigamente": o pedido é pago com
--    o BR Code na chave de quem vende + comprovante + baixa, e só. A tabela de
--    tentativas (append-only, vazia em produção) vai embora.
-- 2. Chave Pix de telefone: o BR Code levava "11974468497" e o banco do
--    comprador respondia "chave não encontrada" — no Pix, telefone é
--    "+5511974468497". Normaliza o que já está salvo; o código passa a salvar
--    assim (utils/chavePix.ts).
-- Também em banco_de_dados/criacao_das_tabelas.sql.

DROP TABLE IF EXISTS pagamento_iniciacao;

UPDATE grupo   SET pix_key = '+55' || pix_key WHERE pix_key_type = 'telefone' AND pix_key ~ '^[0-9]{10,11}$';
UPDATE usuario SET pix_key = '+55' || pix_key WHERE pix_key_type = 'telefone' AND pix_key ~ '^[0-9]{10,11}$';
