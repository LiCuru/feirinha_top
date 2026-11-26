-- 2026-11-25: conhecer quem vende antes de aprovar (D102).
--
-- A moderação registra a conversa por WhatsApp, a chamada de vídeo ou a
-- visita que fez com a pessoa ou o grupo que pede para vender. É a prova da
-- diligência e o que mostra, na fila, quem ainda não foi contatada. Não trava
-- a aprovação. Só a moderação vê; a nota pode ter dado pessoal.
-- Tirar um registro não apaga a linha (removido_em).
--
-- Aditiva. Reverter: DROP TABLE vendedor_contato.

CREATE TABLE vendedor_contato (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- De quem é o contato: uma pessoa OU um grupo (nunca os dois).
    usuario_id UUID,
    grupo_id UUID,
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('conversa', 'video', 'visita')),
    -- O dia em que a conversa/visita aconteceu (não o dia do registro).
    feito_em DATE NOT NULL,
    nota TEXT,
    registrado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removido_em TIMESTAMP(3),
    removido_por UUID,
    CONSTRAINT vendedor_contato_alvo_check CHECK (
        (usuario_id IS NOT NULL AND grupo_id IS NULL)
        OR (usuario_id IS NULL AND grupo_id IS NOT NULL)
    )
);

CREATE INDEX idx_vendedor_contato_usuario ON vendedor_contato (usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_vendedor_contato_grupo ON vendedor_contato (grupo_id) WHERE grupo_id IS NOT NULL;

COMMENT ON TABLE vendedor_contato IS 'Conhecer quem vende antes de aprovar (D102): conversa por WhatsApp, chamada de vídeo ou visita que a moderação fez com a pessoa ou o grupo. Só a moderação vê. removido_em NULL = registro valendo.';

ALTER TABLE vendedor_contato
ADD CONSTRAINT fk_vendedor_contato_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE vendedor_contato
ADD CONSTRAINT fk_vendedor_contato_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE vendedor_contato
ADD CONSTRAINT fk_vendedor_contato_registrado_por
    FOREIGN KEY (registrado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE vendedor_contato
ADD CONSTRAINT fk_vendedor_contato_removido_por
    FOREIGN KEY (removido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;
