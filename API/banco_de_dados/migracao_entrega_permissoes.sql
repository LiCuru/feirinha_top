-- =============================================================================
-- MIGRAÇÃO: permissões de entrega (aba "Entregas" do Mercado)
-- =============================================================================
-- Novas funcionalidades de grupo — uma por método de entrega de uma compra
-- (compra.frete_metodo):
--   entrega_local     → entrega na cidade  (frete_metodo 'local')
--   entrega_correios  → postagem nos Correios (frete_metodo 'correios')
--   entrega_retirada  → retirada no local  (frete_metodo 'retirada')
--
-- Novo acesso `entregar`: com `entrega_<tipo> / entregar` um membro pode
-- marcar como entregues os pedidos do grupo daquele tipo, sem precisar de
-- `produtos / gerenciar`. `gerenciar` em qualquer entrega_* libera o
-- histórico de entregas (quem entregou o quê + totais a receber).
--
-- Aplicar com:
--   npx prisma db execute --file banco_de_dados/migracao_entrega_permissoes.sql
-- Idempotente (ON CONFLICT DO NOTHING) — seguro re-executar.

INSERT INTO acesso (acesso) VALUES
    ('entregar')
ON CONFLICT (acesso) DO NOTHING;

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('entrega_local'),
    ('entrega_correios'),
    ('entrega_retirada')
ON CONFLICT (funcionalidade) DO NOTHING;
