-- 2026-11-28: porta de origem do IPv4 nos registros de acesso.
--
-- Muitas operadoras põem centenas de clientes atrás do mesmo IPv4 público
-- (CGNAT). O IP sozinho, nesse caso, não aponta para ninguém; o que distingue
-- um cliente do outro, naquele instante, é a porta de origem. Guardada junto
-- do IP e da hora, ela é o que permite à operadora dizer de quem era a conexão.
--
-- Só é preenchida para IPv4 (no IPv6 cada cliente tem endereço próprio) e só
-- quando a porta do cliente é conhecida: conexão direta, ou proxy configurado
-- para entregá-la (utils/getClientIP.ts, getClientPort). NULL no histórico
-- anterior e quando o proxy não informa.
--
-- Aditiva. Reverter: DROP das duas colunas.

ALTER TABLE user_activity_log ADD COLUMN porta_origem INTEGER;
ALTER TABLE login_attempt ADD COLUMN porta_origem INTEGER;
