-- 2026-12-11: corrida aceita por quem está logado (complemento da D114).
--
-- Quem abre o link da corrida com a conta aberta na plataforma encontra o
-- nome e o WhatsApp já preenchidos, e o aceite fica ligado à conta. Com
-- isso a página da corrida abre em qualquer aparelho em que a pessoa
-- estiver logada (sem a conta, só abre no aparelho que aceitou).
--
-- compra.frete_motoboy_usuario_id: a conta de quem aceitou (NULL = aceitou
-- sem conta). Apagado junto com o resto da chamada quando quem vende
-- cancela ou troca de motoboy. Conta apagada: vira NULL e o nome informado
-- continua no pedido.
--
-- Reverter: ALTER TABLE compra DROP COLUMN frete_motoboy_usuario_id;

ALTER TABLE compra ADD COLUMN frete_motoboy_usuario_id UUID;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_frete_motoboy_usuario_id
FOREIGN KEY (frete_motoboy_usuario_id) REFERENCES usuario(id) ON DELETE SET NULL;
