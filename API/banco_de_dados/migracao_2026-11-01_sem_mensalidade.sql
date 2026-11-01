-- D78 (2026-11-01): fim da cobrança mensal. O serviço passa a ser gratuito,
-- custeado por doação (prestação de contas no grupo da plataforma, D79).
-- Saem: a mensalidade de quem vende (assinatura, comprovante e cobrança Pix),
-- a conta da plataforma com API Pix (Mercado Pago), a afiliação ("vender a
-- Feirinha" pelo link, aceite do contrato, cupom e indicação) e o anúncio
-- interno em que a venda da assinatura era registrada.
-- Ordem: colunas com FK para cupom_afiliado antes da tabela; filhas antes
-- de `assinatura`. Anúncios internos viram excluídos antes de perder a
-- marca, senão apareceriam na vitrine como anúncios comuns.
BEGIN;

UPDATE produto_venda
   SET ativo = FALSE,
       excluido_em = COALESCE(excluido_em, CURRENT_TIMESTAMP)
 WHERE interno;

ALTER TABLE usuario
    DROP COLUMN IF EXISTS indicado_por_usuario_id,
    DROP COLUMN IF EXISTS indicado_em,
    DROP COLUMN IF EXISTS cupom_id,
    DROP COLUMN IF EXISTS preco_cupom_desde,
    DROP COLUMN IF EXISTS indicacao_grupo_percent;

ALTER TABLE grupo
    DROP COLUMN IF EXISTS indicado_por_usuario_id,
    DROP COLUMN IF EXISTS indicado_em,
    DROP COLUMN IF EXISTS cupom_id,
    DROP COLUMN IF EXISTS preco_cupom_desde,
    DROP COLUMN IF EXISTS indicacao_grupo_percent;

ALTER TABLE produto_venda DROP COLUMN IF EXISTS interno;

DROP TABLE IF EXISTS assinatura_cobranca;
DROP TABLE IF EXISTS assinatura_comprovante;
DROP TABLE IF EXISTS assinatura;
DROP TABLE IF EXISTS afiliacao_aceite;
DROP TABLE IF EXISTS cupom_afiliado;
DROP TABLE IF EXISTS conta_bancaria_api;

COMMIT;
