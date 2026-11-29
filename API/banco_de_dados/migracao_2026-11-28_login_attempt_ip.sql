-- 2026-11-28: a tentativa de login passa a guardar de que rede ela veio (D108).
--
-- O identificador do aparelho descreve o TIPO de aparelho (navegador, sistema,
-- tela), não o exemplar: várias contas podem ter o mesmo. Para um
-- identificador assim, contar as falhas de login "por aparelho" somava gente
-- que não tem nada uma com a outra. Com a rede guardada, as regras por
-- aparelho (sondagem de contas, teste de senhas vazadas, mesma senha em
-- várias contas, espera de 15 minutos) passam a contar por aparelho E rede.
--
-- ip_address: o IP de onde veio a tentativa.
-- ip_faixa:   a faixa ESTREITA desse IP, calculada na gravação
--             (utils/faixaDeRede.ts, faixaEstreita: 'local' para rede
--             privada, /24 do IPv4, /48 do IPv6). É por ela que se conta.
--
-- NULL nas tentativas anteriores a esta data. A linha segue o prazo de guarda
-- das demais tentativas de login (securityLogCleanupService).
--
-- Aditiva. Reverter: DROP INDEX idx_login_attempt_device_faixa_time e DROP das duas colunas.

ALTER TABLE login_attempt
    ADD COLUMN ip_address VARCHAR(45),
    ADD COLUMN ip_faixa VARCHAR(45);

CREATE INDEX idx_login_attempt_device_faixa_time
    ON login_attempt (device_detail_id, ip_faixa, attempt_time DESC)
    WHERE device_detail_id IS NOT NULL;
