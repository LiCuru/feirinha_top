-- 2026-11-28: aparelho conhecido da conta (D109).
--
-- Depois de um login certo, o navegador recebe um código sorteado, guardado
-- num cookie que as páginas não leem. Aqui fica só o resumo (hash) desse
-- código, ligado à conta. Serve para UMA coisa: o bloqueio automático por
-- senhas erradas (5 em 15 minutos) passa a valer só para quem NÃO apresenta
-- um código conhecido daquela conta. Assim, quem sabe o e-mail de alguém não
-- consegue mais mantê-la trancada do lado de fora errando a senha de propósito.
--
-- O mesmo código pode estar ligado a mais de uma conta (duas pessoas que usam
-- o mesmo navegador): uma linha por par conta + código.
--
-- bloqueado_ate: 5 senhas erradas vindas DESTE código travam só ele, por 15
--                minutos — um código roubado não vira tentativa sem limite.
-- revoked_at:    trocar ou redefinir a senha revoga os códigos da conta.
--
-- login_attempt.aparelho_conhecido_id: de qual código conhecido veio a
-- tentativa (NULL = navegador desconhecido). É por ela que os dois
-- contadores, o dos desconhecidos e o de cada código, ficam separados.
--
-- Aditiva. Reverter: DROP da coluna de login_attempt e DROP TABLE.

CREATE TABLE usuario_aparelho_conhecido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    device_detail_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP(3),
    expires_at TIMESTAMP(3) NOT NULL,
    bloqueado_ate TIMESTAMP(3),
    revoked_at TIMESTAMP(3),
    revoked_reason VARCHAR(60)
);

ALTER TABLE usuario_aparelho_conhecido
ADD CONSTRAINT fk_usuario_aparelho_conhecido_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_aparelho_conhecido
ADD CONSTRAINT fk_usuario_aparelho_conhecido_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE SET NULL;

CREATE UNIQUE INDEX uq_usuario_aparelho_conhecido ON usuario_aparelho_conhecido (usuario_id, token_hash);
CREATE INDEX idx_usuario_aparelho_conhecido_token ON usuario_aparelho_conhecido (token_hash);

ALTER TABLE login_attempt
    ADD COLUMN aparelho_conhecido_id UUID;

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_aparelho_conhecido_id
    FOREIGN KEY (aparelho_conhecido_id)
    REFERENCES usuario_aparelho_conhecido(id)
    ON DELETE SET NULL;

CREATE INDEX idx_login_attempt_aparelho_conhecido_time
    ON login_attempt (aparelho_conhecido_id, attempt_time DESC)
    WHERE aparelho_conhecido_id IS NOT NULL;
