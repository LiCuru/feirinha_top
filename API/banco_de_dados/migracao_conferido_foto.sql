-- Foto da conferência do pedido (Vendas feitas → etapa "Conferido").
-- O vendedor pode fotografar a mercadoria no momento da conferência, antes de
-- sair para entrega. A foto fica presa ao evento append-only do workflow
-- (compra_status_evento, acao = 'conferir') e serve de registro do estado real
-- do pedido — proteção contra disputas com fotos adulteradas por IA alegando
-- produto impróprio para consumo.
ALTER TABLE compra_status_evento
    ADD COLUMN IF NOT EXISTS imagem_id UUID REFERENCES imagem(id) ON DELETE SET NULL;
