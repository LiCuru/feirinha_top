-- =============================================================================
-- SEED: funcionalidade & acesso
-- =============================================================================
-- These rows must exist before any grant can be issued.
-- INSERT ... ON CONFLICT DO NOTHING makes this script safe to re-run.

INSERT INTO acesso (acesso) VALUES
    ('read'),
    ('write'),
    ('edit'),
    ('delete'),
    ('manage')
ON CONFLICT (acesso) DO NOTHING;

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('admin'),
    ('usuarios'),
    ('grupos'),
    ('posts'),
    ('produtos'),
    ('compras'),
    ('imagens'),
    ('tags'),
    ('enderecos'),
    ('moderacao'),
    ('sessoes'),
    ('seguranca')
ON CONFLICT (funcionalidade) DO NOTHING;

