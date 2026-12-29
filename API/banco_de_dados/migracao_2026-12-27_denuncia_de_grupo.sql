-- 2026-12-27 (D180): denúncia contra um GRUPO, além de anúncio, pessoa e
-- atividade. E a trava "uma denúncia por pessoa denunciada" passa a valer só
-- enquanto a anterior espera a moderação: depois de julgada, um problema novo
-- pode ser denunciado. Vale para conta e para grupo; anúncio não muda.
--
-- Aditiva. Reverter: apagar as denúncias de grupo, DROP COLUMN grupo_id,
-- recriar denuncia_alvo_unico sem grupo_id e uq_denuncia_usuario_user sem o
-- filtro de status.
BEGIN;
ALTER TABLE denuncia ADD COLUMN grupo_id UUID;
ALTER TABLE denuncia ADD CONSTRAINT fk_denuncia_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE;
ALTER TABLE denuncia DROP CONSTRAINT denuncia_alvo_unico;
ALTER TABLE denuncia ADD CONSTRAINT denuncia_alvo_unico CHECK (
    (produto_id IS NOT NULL)::int
  + (usuario_id IS NOT NULL)::int
  + (atividade_id IS NOT NULL)::int
  + (grupo_id IS NOT NULL)::int = 1
);
CREATE INDEX idx_denuncia_grupo ON denuncia (grupo_id, status) WHERE grupo_id IS NOT NULL;
DROP INDEX uq_denuncia_usuario_user;
CREATE UNIQUE INDEX uq_denuncia_usuario_user ON denuncia (usuario_id, denunciante_id) WHERE usuario_id IS NOT NULL AND status = 'pendente';
CREATE UNIQUE INDEX uq_denuncia_grupo_user   ON denuncia (grupo_id, denunciante_id)   WHERE grupo_id IS NOT NULL AND status = 'pendente';
COMMIT;
