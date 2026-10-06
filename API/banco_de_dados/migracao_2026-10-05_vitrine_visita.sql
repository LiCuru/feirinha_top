-- 2026-10-05 — origem das visitas às vitrines públicas (/u/:slug, /g/:slug).
-- Para bancos JÁ criados. Ambiente novo não precisa: criacao_das_tabelas.sql
-- já traz tudo. Idempotente (pode rodar duas vezes). Só cria; não mexe em
-- nada existente.
--
-- Pendência do POSICIONAMENTO_NO_MERCADO §11: o sistema não sabia de onde a
-- visita à vitrine vinha (Instagram × WhatsApp × boca a boca). Agora o app
-- registra uma linha por carregamento de vitrine com a origem classificada
-- no servidor (utm > referrer interno > navegador embutido > referrer > direto).
-- Sem IP, sem visitante — só canal e hora.

BEGIN;

-- ── vitrine_visita ─────────────────────────────────────────────────────────────
-- Origem das visitas às vitrines públicas (/u/:slug e /g/:slug): Instagram,
-- WhatsApp, Facebook, busca, link direto… É o número que, em um ano, diz se o
-- Instagram vale o esforço (docs/POSICIONAMENTO_NO_MERCADO.md §11). Uma linha
-- por carregamento de vitrine, registrada pelo app (robôs não executam JS).
-- Append-only. Sem IP, sem identificação do visitante: só a origem e a hora.
-- Também em banco_de_dados/migracao_2026-10-05_vitrine_visita.sql.
CREATE TABLE IF NOT EXISTS vitrine_visita (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vitrine_tipo       VARCHAR(10) NOT NULL CHECK (vitrine_tipo IN ('usuario', 'grupo')),
    vitrine_slug       VARCHAR(100) NOT NULL,
    produto_id         UUID,
    origem             VARCHAR(20) NOT NULL,
    origem_detalhe     VARCHAR(200),
    navegador_embutido VARCHAR(20),
    utm_source         VARCHAR(100),
    utm_medium         VARCHAR(100),
    utm_campaign       VARCHAR(100),
    visitante_logado   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS vitrine_visita_vitrine_created_idx ON vitrine_visita (vitrine_tipo, vitrine_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS vitrine_visita_origem_created_idx ON vitrine_visita (origem, created_at DESC);
COMMENT ON TABLE vitrine_visita IS 'Origem de cada visita a uma vitrine pública (/u, /g): instagram, whatsapp, facebook, telegram, tiktok, google, interno, direto, outro. Sem IP nem visitante; só para medir canal.';
COMMENT ON COLUMN vitrine_visita.origem_detalhe IS 'Host do referrer ou utm_source bruto quando a origem é "outro"; ajuda a descobrir canais novos.';
COMMENT ON COLUMN vitrine_visita.navegador_embutido IS 'App cujo navegador interno abriu a página (instagram, facebook, whatsapp, tiktok, telegram), pelo User-Agent.';
COMMENT ON COLUMN vitrine_visita.produto_id IS 'Anúncio marcado no link (?produto=) quando a visita veio do "Compartilhar" de um card.';

COMMIT;
