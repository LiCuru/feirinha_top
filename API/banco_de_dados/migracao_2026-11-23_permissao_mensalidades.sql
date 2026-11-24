-- 2026-11-23: permissão de plataforma `mensalidades / gerenciar`.
--
-- A operadora das mensalidades (D93) era quem tinha `financeiro / gerenciar`
-- no grupo da plataforma, e o painel dela ficava dentro das Finanças desse
-- grupo. Separou-se: a conferência dos comprovantes, a tabela de preços e as
-- cortesias passam a ser uma aba de administração própria (/mensalidades),
-- com permissão de PLATAFORMA própria — pessoal, como seguranca, compliance e
-- moderacao (tabela usuario_funcionalidade_acesso), e não mais um grant de
-- grupo. O grupo da plataforma continua sendo só o recebedor do Pix.
--
-- Aditiva e idempotente: só acrescenta uma linha ao catálogo. Reverter =
-- DELETE FROM funcionalidade WHERE funcionalidade = 'mensalidades' (os grants
-- caem junto, por ON DELETE CASCADE).
--
-- ATENÇÃO — ninguém ganha a permissão por esta migração. Quem operava pelo
-- grant do grupo precisa recebê-la: Segurança → Permissões (root concede), ou
-- o bloco abaixo, trocando o e-mail.

INSERT INTO funcionalidade (funcionalidade) VALUES ('mensalidades')
ON CONFLICT (funcionalidade) DO NOTHING;

-- Conceder a alguém (rodar à mão, trocando o e-mail; idempotente):
--
-- INSERT INTO usuario_funcionalidade_acesso (usuario_id, funcionalidade_id, acesso_id, granted_by)
-- SELECT u.id, f.id, a.id, u.id
--   FROM usuario u, funcionalidade f, acesso a
--  WHERE u.email = 'operadora@example.com'
--    AND f.funcionalidade = 'mensalidades' AND a.acesso = 'gerenciar'
--    AND NOT EXISTS (
--        SELECT 1 FROM usuario_funcionalidade_acesso x
--         WHERE x.usuario_id = u.id AND x.funcionalidade_id = f.id
--           AND x.acesso_id = a.id AND x.deleted_at IS NULL);
