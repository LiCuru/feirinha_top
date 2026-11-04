-- 2026-11-03: atividade por sessão.
-- user_activity_log tinha sessao_detail_id, mas o middleware nunca o preencheu
-- (80 mil linhas, zero com sessão). Sem isso o painel não responde "o que esta
-- sessão fez?" quando o alerta de sessões simultâneas aponta uma invasão.
-- Agora cada atividade guarda o id da sessão que a fez. Histórico anterior fica
-- sem sessão (não há como recuperar com certeza). Aditivo e idempotente.
BEGIN;
ALTER TABLE user_activity_log ADD COLUMN IF NOT EXISTS sessao_id UUID;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_activity_log_sessao_id') THEN
    ALTER TABLE user_activity_log
      ADD CONSTRAINT fk_user_activity_log_sessao_id
      FOREIGN KEY (sessao_id) REFERENCES sessao(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_user_activity_log_sessao_timestamp ON user_activity_log(sessao_id, timestamp DESC) WHERE sessao_id IS NOT NULL;
COMMENT ON COLUMN user_activity_log.sessao_id IS 'Sessão que fez a requisição (desde 2026-11-03). Filtro "atividade por sessão" no painel de segurança. NULL no histórico anterior e quando a sessão expirada foi apagada.';
COMMIT;
