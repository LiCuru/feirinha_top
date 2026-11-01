-- D81 (2026-11-01): trilha de moderação (linha do tempo por anúncio e por conta).
BEGIN;
-- D81 (2026-11-01): trilha de MODERAÇÃO, append-only. Uma linha por decisão
-- sobre anúncio, conta ou documento: o que, quem, quando, por quê e de que
-- denúncia veio. usuario_id/produto_id ligam ao atingido (SET NULL: a linha
-- sobrevive à exclusão). A linha do tempo junta com produto_evento, denuncia,
-- eventos de autorização e a suspensão (admin_action_log).
CREATE TABLE IF NOT EXISTS moderacao_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alvo_tipo VARCHAR(20) NOT NULL,
    alvo_id UUID NOT NULL,
    acao VARCHAR(40) NOT NULL,
    motivo TEXT,
    denuncia_id UUID,
    usuario_id UUID,
    produto_id UUID,
    registrado_por UUID,
    registrado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_moderacao_evento_denuncia FOREIGN KEY (denuncia_id) REFERENCES denuncia(id) ON DELETE SET NULL,
    CONSTRAINT fk_moderacao_evento_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT fk_moderacao_evento_produto FOREIGN KEY (produto_id) REFERENCES produto_venda(id) ON DELETE SET NULL,
    CONSTRAINT fk_moderacao_evento_registrador FOREIGN KEY (registrado_por) REFERENCES usuario(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_moderacao_evento_alvo ON moderacao_evento (alvo_tipo, alvo_id, registrado_em DESC);
CREATE INDEX IF NOT EXISTS idx_moderacao_evento_usuario ON moderacao_evento (usuario_id, registrado_em DESC);
CREATE INDEX IF NOT EXISTS idx_moderacao_evento_produto ON moderacao_evento (produto_id, registrado_em DESC);
COMMENT ON TABLE moderacao_evento IS 'D81: trilha de moderação append-only (decisões sobre anúncios, contas e documentos) — base da linha do tempo por alvo.';
COMMIT;
