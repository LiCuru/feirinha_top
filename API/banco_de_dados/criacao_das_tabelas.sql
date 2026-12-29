-- =============================================================================
-- GENERATED FROM DIAGRAM - FULL UUID SCHEMA
-- =============================================================================
-- Generated: 2026-01-05
-- All primary keys and foreign keys use UUID
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- usuario
CREATE TABLE usuario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username_slug VARCHAR(100) UNIQUE 
        CHECK (username_slug IS NULL OR (username_slug ~ '^[a-z0-9-]+$' AND LENGTH(username_slug) >= 2)),
    cpf VARCHAR(14),
    genero VARCHAR(20),
    data_de_nascimento DATE,
    email VARCHAR(100) NOT NULL UNIQUE,
    email_validado BOOLEAN NOT NULL DEFAULT FALSE,
    website VARCHAR(255),
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    -- Cadastro fiscal do vendedor ("qual destes você tem?"): CNPJ (+ razão
    -- social, + mei=true se for MEI) ou Inscrição Estadual de produtor rural
    -- (+ UF). perfil_fiscal é DERIVADO pelo FiscalService (nunca editado à
    -- mão): nao_contribuinte | mei_dispensado_pf | produtor_ie |
    -- obrigado_sempre. perfil_fiscal_em NULL = ainda não respondeu (grace
    -- para vendedores aprovados antes do cadastro existir). A plataforma não
    -- emite nota nem pede credencial fiscal — só sabe quem é obrigado.
    cnpj VARCHAR(18),
    razao_social VARCHAR(120),
    mei BOOLEAN,
    inscricao_estadual VARCHAR(20),
    inscricao_estadual_uf CHAR(2),
    perfil_fiscal VARCHAR(24) NOT NULL DEFAULT 'nao_contribuinte'
        CHECK (perfil_fiscal IN ('nao_contribuinte', 'mei_dispensado_pf', 'produtor_ie', 'obrigado_sempre')),
    perfil_fiscal_em TIMESTAMP(3),
    -- Configuração de entrega do vendedor: taxa fixa da entrega local feita
    -- por ele mesmo (0 = grátis; NULL = não oferece entrega local) e opt-in
    -- de despacho pelos Correios (só vale para produtos enviavel_correios).
    -- Sem DEFAULT: nasce NULL, isto é, não oferece — os três métodos de
    -- entrega são igualmente opt-in.
    entrega_local_valor DECIMAL(14,2),
    -- Delivery por distância (migracao_2026-11-30_motoboy.sql): R$ por km de
    -- rota, somado à taxa acima. NULL = só a taxa fixa.
    entrega_local_km_valor DECIMAL(10,2),
    envio_correios BOOLEAN NOT NULL DEFAULT FALSE,
    -- Despacho com seguro no valor dos produtos (migracao_2026-12-07_despacho_seguro.sql).
    -- Só decide para quem vende SEM nota: quem emite nota despacha sempre com
    -- seguro (o Melhor Envio exige valor segurado igual ao da nota).
    despacho_com_seguro BOOLEAN NOT NULL DEFAULT TRUE,
    -- Retirada no local: o comprador busca no endereço do vendedor (frete 0).
    -- Vale na MESMA área da entrega local — o município de origem mais as
    -- cidades de entrega_local_cidade. Quem está fora dela não vê a retirada.
    retirada_local BOOLEAN NOT NULL DEFAULT FALSE,
    -- Suspensão pela moderação (denúncia procedente): banned=TRUE derruba a
    -- sessão e bloqueia login (sessionServiceSecure); os anúncios somem da
    -- vitrine enquanto durar. Reversível (UsuarioSuspensaoService.reativar);
    -- cada ida e volta fica em admin_action_log com o motivo.
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    banned_motivo TEXT,
    -- Quarentena de COMPRA (D56): a conta continua entrando e vendendo, mas
    -- não fecha pedido novo. Automática quando dois ou mais vendedores
    -- distintos recusam comprovantes da pessoa em 30 dias (comprovante
    -- reciclado/falso), ou manual pela moderação. compra_bloqueada_por NULL =
    -- sistema. Reversível (/moderacao/usuarios/:id/quarentena/liberar), com
    -- ida e volta em admin_action_log.
    compra_bloqueada_em TIMESTAMP(3),
    compra_bloqueada_por UUID,
    compra_bloqueada_motivo TEXT,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    -- Pedido de exclusão pendente (carência de 30 dias, D57). NULL = nenhum.
    exclusao_solicitada_em TIMESTAMP(3),
    -- Conta apagada cujo histórico retido (fiscal, pedidos) foi recuperado para
    -- esta conta, por ato da moderação após documento de identidade (D57).
    conta_anterior_id UUID,
    conta_anterior_vinculada_em TIMESTAMP(3),
    conta_anterior_vinculada_por UUID,
    -- Semente do TOTP cifrada (`v1:` + AES-256-GCM, chave TWO_FACTOR_SECRET_KEY
    -- do env) e último passo de 30 s aceito (o mesmo código não vale duas
    -- vezes). Ver migracao_2026-12-21_semente_2fa_cifrada.sql.
    two_factor_secret VARCHAR(255),
    two_factor_ultimo_passo INTEGER,
    two_factor_backup_codes TEXT,
    two_factor_used_backup_codes TEXT,
    two_factor_recovery_token VARCHAR(64),
    two_factor_recovery_expires TIMESTAMP(3),
    -- Opt-in public storefront profile. When TRUE, /u/<slug> is viewable by
    -- logged-out visitors (their listings storefront). Default private.
    perfil_publico BOOLEAN NOT NULL DEFAULT FALSE,
    -- 2026-10-31: autorização para o perfil público mostrar os anúncios que a
    -- pessoa faz pelo grupo e os grupos de que participa. Sem ela, /u/<slug>
    -- lista só anúncios pessoais e nenhum grupo (a associação é dado pessoal).
    perfil_mostra_grupos BOOLEAN NOT NULL DEFAULT FALSE,
    -- 2026-12-05 (D116): os anúncios desta pessoa entram no catálogo público
    -- que outras feirinhas leem. Nasce TRUE (o anúncio já é público); a pessoa
    -- desliga em Configurações.
    anuncios_viajam BOOLEAN NOT NULL DEFAULT TRUE,
    -- Seller working hours ('HH:MM', América/São Paulo). 'horário dos pedidos'
    -- gates the feirinha: listings only show while the current time is inside
    -- [inicio, fim] (inicio > fim = window crosses midnight) on an allowed day.
    -- The *_dias columns are a CSV of weekday numbers 0-6 (0 = domingo),
    -- normalized ascending; NULL = every day. Hours NULL + dias NULL = no
    -- window, listings show permanently; hours NULL with dias set = the whole
    -- selected days. 'horário das entregas' is informational (shown on the
    -- profile header). Hour pairs are set/cleared together (enforced by the
    -- API and the CHECKs below).
    horario_pedidos_inicio VARCHAR(5)
        CHECK (horario_pedidos_inicio IS NULL OR horario_pedidos_inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_pedidos_fim VARCHAR(5)
        CHECK (horario_pedidos_fim IS NULL OR horario_pedidos_fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_pedidos_dias VARCHAR(13)
        CHECK (horario_pedidos_dias IS NULL OR horario_pedidos_dias ~ '^[0-6](,[0-6]){0,6}$'),
    horario_entregas_inicio VARCHAR(5)
        CHECK (horario_entregas_inicio IS NULL OR horario_entregas_inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_entregas_fim VARCHAR(5)
        CHECK (horario_entregas_fim IS NULL OR horario_entregas_fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_entregas_dias VARCHAR(13)
        CHECK (horario_entregas_dias IS NULL OR horario_entregas_dias ~ '^[0-6](,[0-6]){0,6}$'),
    CHECK ((horario_pedidos_inicio IS NULL) = (horario_pedidos_fim IS NULL)),
    CHECK ((horario_entregas_inicio IS NULL) = (horario_entregas_fim IS NULL)),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON COLUMN usuario.username_slug IS 'URL-safe username slug: lowercase letters, numbers, and hyphens only. Min length 2 characters.';
COMMENT ON COLUMN usuario.compra_bloqueada_em IS 'D56: quarentena de compra (não fecha pedido novo). NULL = livre. compra_bloqueada_por NULL = sistema.';

-- =============================================================================
-- SYSTEM USER
-- =============================================================================
-- Sentinel user referenced as `created_by` for all seeded reference-data rows.
-- Has a fixed, recognizable UUID so seed inserts are deterministic across
-- environments. Application code MUST refuse login/auth for this account.
-- =============================================================================
INSERT INTO usuario (id, email, email_validado) VALUES
    ('00000000-0000-0000-0000-000000000001', 'system@feirinha.local', TRUE)
ON CONFLICT (id) DO NOTHING;

-- usuario_social_profile
-- `on_display` defaults TRUE so freshly-added profiles are visible by default
-- (the perfil page can toggle it off without deleting the row).
CREATE TABLE usuario_social_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    social_profile VARCHAR(255) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    -- Visible on the person's public profile when TRUE (private by default).
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- usuario_whatsapp
CREATE TABLE usuario_whatsapp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    whatsapp_number VARCHAR(30) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    -- Visible on the grupo's public profile when TRUE (private by default).
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- usuario_bio
-- History-style append-only: latest row per usuario_id (by created_at) is the
-- current bio. No "modified_by" column — the bio is always self-authored by the
-- usuario themselves (no group/admin can edit another user's bio).
CREATE TABLE usuario_bio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    bio TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- sessao
CREATE TABLE sessao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token VARCHAR(255) NOT NULL UNIQUE,
    -- `token` guarda o HMAC-SHA-256 do token ('hmac256$' + hex) desde
    -- 2026-11-22; antes era Argon2id, refeito a cada requisição. Sessões
    -- antigas são regravadas em HMAC no primeiro uso.
    -- `token_lookup`: chave de BUSCA, SHA-256 (hex) do token apimentado — acha
    -- a única linha candidata pelo índice.
    token_lookup CHAR(64),
    expires_at TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP(3),
    ip_address VARCHAR(45),
    ip_change_count INTEGER NOT NULL DEFAULT 0,
    trusted_device BOOLEAN NOT NULL DEFAULT FALSE,
    device_detail_id UUID,
    device_type VARCHAR(20),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    revoked_reason VARCHAR(100)
);

-- grupo
CREATE TABLE grupo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username_slug VARCHAR(100) UNIQUE,
    cnpj VARCHAR(18),
    -- Cadastro fiscal do grupo — mesma semântica das colunas do usuario. O
    -- grupo é o veículo de CNPJ: venda grupo-branded usa o perfil do grupo;
    -- compra em nome do grupo exige cnpj.
    razao_social VARCHAR(120),
    mei BOOLEAN,
    inscricao_estadual VARCHAR(20),
    inscricao_estadual_uf CHAR(2),
    perfil_fiscal VARCHAR(24) NOT NULL DEFAULT 'nao_contribuinte'
        CHECK (perfil_fiscal IN ('nao_contribuinte', 'mei_dispensado_pf', 'produtor_ie', 'obrigado_sempre')),
    perfil_fiscal_em TIMESTAMP(3),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    -- Configuração de entrega — mesma semântica das colunas do usuario
    -- (sem DEFAULT: nasce NULL = não oferece).
    entrega_local_valor DECIMAL(14,2),
    -- Delivery por distância (migracao_2026-11-30_motoboy.sql): R$ por km de
    -- rota, somado à taxa acima. NULL = só a taxa fixa.
    entrega_local_km_valor DECIMAL(10,2),
    envio_correios BOOLEAN NOT NULL DEFAULT FALSE,
    -- Despacho com seguro — mesma semântica da coluna do usuario.
    despacho_com_seguro BOOLEAN NOT NULL DEFAULT TRUE,
    -- Retirada no local — mesma semântica da coluna do usuario.
    retirada_local BOOLEAN NOT NULL DEFAULT FALSE,
    is_vendedor BOOLEAN NOT NULL DEFAULT FALSE,
    -- Vitrine pública em /g/<slug>. TRUE por padrão (ao contrário do
    -- usuario.perfil_publico, que nasce FALSE): a página do grupo sempre foi
    -- pública, e um grupo é uma entidade coletiva que se anuncia.
    perfil_publico BOOLEAN NOT NULL DEFAULT TRUE,
    -- 2026-12-05 (D116): idem usuario.anuncios_viajam, para os anúncios do grupo.
    anuncios_viajam BOOLEAN NOT NULL DEFAULT TRUE,
    -- Seller working hours — same semantics as usuario's columns: 'horário
    -- dos pedidos' (hours + weekday CSV) gates the grupo's listings in the
    -- feirinha (all NULL = always visible), 'horário das entregas' is
    -- informational. *_dias: CSV of 0-6 (0 = domingo), NULL = every day.
    horario_pedidos_inicio VARCHAR(5)
        CHECK (horario_pedidos_inicio IS NULL OR horario_pedidos_inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_pedidos_fim VARCHAR(5)
        CHECK (horario_pedidos_fim IS NULL OR horario_pedidos_fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_pedidos_dias VARCHAR(13)
        CHECK (horario_pedidos_dias IS NULL OR horario_pedidos_dias ~ '^[0-6](,[0-6]){0,6}$'),
    horario_entregas_inicio VARCHAR(5)
        CHECK (horario_entregas_inicio IS NULL OR horario_entregas_inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_entregas_fim VARCHAR(5)
        CHECK (horario_entregas_fim IS NULL OR horario_entregas_fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    horario_entregas_dias VARCHAR(13)
        CHECK (horario_entregas_dias IS NULL OR horario_entregas_dias ~ '^[0-6](,[0-6]){0,6}$'),
    CHECK ((horario_pedidos_inicio IS NULL) = (horario_pedidos_fim IS NULL)),
    CHECK ((horario_entregas_inicio IS NULL) = (horario_entregas_fim IS NULL)),
    -- Suspensão pela moderação (D103, 2026-11-26): suspenso_em NULL = grupo
    -- normal. Suspenso, a página pública e os anúncios saem do ar e ninguém
    -- faz pedido novo; as integrantes continuam com as próprias contas e com
    -- o caixa do grupo. Ida e volta em admin_action_log.
    suspenso_em TIMESTAMP(3),
    suspenso_por UUID,
    suspenso_motivo TEXT,
    -- Dia do repasse (D53, 2026-10-03): o ciclo em que o grupo paga o quinhão
    -- a quem produziu. 'semanal' + dia da semana (0 = domingo) ou 'mensal' +
    -- dia do mês (1-28, para existir em todo mês). Cada venda liberada VENCE
    -- na primeira data do ciclo a partir da liberação; o atraso (bloqueio do
    -- grupo como vendedor) conta do vencimento. Obrigatório para anunciar.
    repasse_ciclo VARCHAR(10) CHECK (repasse_ciclo IN ('semanal', 'mensal', 'nenhum')),
    repasse_dia SMALLINT,
    CONSTRAINT ck_grupo_repasse_ciclo_dia CHECK (
        (repasse_ciclo IS NULL AND repasse_dia IS NULL)
        -- 'nenhum' (2026-10-26): sem repasse: o grupo não paga parte a ninguém (qualquer cadastro fiscal).
        OR (repasse_ciclo = 'nenhum' AND repasse_dia IS NULL)
        OR (repasse_ciclo = 'semanal' AND repasse_dia BETWEEN 0 AND 6)
        OR (repasse_ciclo = 'mensal' AND repasse_dia BETWEEN 1 AND 28)
    )
);

-- grupo_commission
-- Histórico append-only do percentual de comissão do grupo — a última linha
-- por created_at vale. `commission_percent` = % de uma venda com marca do
-- grupo (produto_venda.grupo_vendedor_id set) que fica com o GRUPO; o
-- restante (100 − x) vai ao produtor (usuario_vendedor_id). Editável no
-- perfil do grupo por quem pode gerenciá-lo; o split de cada pagamento é
-- congelado em pagamento_pix.splits no momento da compra.
CREATE TABLE grupo_commission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    commission_percent DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL
);

COMMENT ON TABLE grupo_commission IS 'Histórico append-only do percentual de comissão do grupo: a última linha por created_at vale. commission_percent = parte do GRUPO numa venda grupo-branded; 100 − x = parte do produtor.';

-- grupo_nome
-- Append-only history (no soft-delete columns) — the latest row by
-- `created_at` is the current name. Changing the name appends a new row;
-- the old row stays as history. Mirrors usuario_nome's pattern.
CREATE TABLE grupo_nome (
    grupo_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (grupo_id, created_by, created_at)
);

-- grupo_username_slug — histórico append-only do @ do grupo (2026-09-08), o
-- par de usuario_username_slug: vitrine, recibos e denúncias apontam para o @,
-- e um @ liberado pode ser assumido por outro grupo. `origem`: 'criacao' (veio
-- com o grupo) | 'alteracao' (trocado depois) | 'backfill' (linha inicial
-- quando a tabela nasceu — instante real desconhecido).
CREATE TABLE grupo_username_slug (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    username_slug VARCHAR(100) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    origem VARCHAR(20) NOT NULL DEFAULT 'alteracao'
        CHECK (origem IN ('criacao', 'alteracao', 'backfill')),
    registrado_por UUID
);

COMMENT ON TABLE grupo_username_slug IS 'Histórico append-only do @ do grupo (auditoria: quem era @x em tal data; por quais @ o grupo passou).';

CREATE INDEX idx_grupo_username_slug_grupo ON grupo_username_slug (grupo_id, timestamp DESC);
CREATE INDEX idx_grupo_username_slug_slug ON grupo_username_slug (username_slug, timestamp DESC);

-- grupo_bio
-- Renamed from `grupo_descricao` + reshaped. Column `descricao` → `bio`.
-- Also append-only (no soft-delete columns): replacing the bio appends a new
-- row; the previous row stays as history. Has an explicit `id` PK so a bio
-- history row can be referenced individually (the old grupo_descricao had no PK).
CREATE TABLE grupo_bio (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    bio TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- grupo_endereco
CREATE TABLE grupo_endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    endereco_id UUID NOT NULL,
    -- Visible on the grupo's public profile when TRUE (private by default).
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    -- The ONE address shown on the identity header; at most one active row
    -- per grupo should be TRUE (enforced by the service, not a constraint).
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

-- entrega_local_cidade
-- Cidades onde um vendedor faz entrega LOCAL, além do próprio município.
-- Exatamente um de (usuario_id, grupo_id) preenchido — a config pertence ao
-- dono da venda: o grupo num anúncio grupo-branded, senão o usuário. Sem
-- linhas = entrega local só no município do endereço do vendedor. O
-- FreteService casa o destino por ibge_code quando ambos têm, senão por
-- (cidade, uf) normalizados.
CREATE TABLE entrega_local_cidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    grupo_id UUID,
    cidade VARCHAR(120) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    ibge_code VARCHAR(10),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
);
CREATE INDEX idx_entrega_local_cidade_usuario ON entrega_local_cidade (usuario_id);
CREATE INDEX idx_entrega_local_cidade_grupo ON entrega_local_cidade (grupo_id);

-- grupo_imagem
CREATE TABLE grupo_imagem (
    grupo_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP(3),
    deleted_by UUID,
    PRIMARY KEY (grupo_id, imagem_id, created_at)
);

-- grupo_usuario_funcionalidade_acesso
CREATE TABLE grupo_usuario_funcionalidade_acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    funcionalidade_id UUID NOT NULL,
    acesso_id UUID NOT NULL,
    granted_by UUID NOT NULL,
    granted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- NULL = pending invitation (first grant for a non-member; the invitee
    -- accepts/declines it in /grupos). Set = active membership grant. The
    -- default keeps code paths that don't manage invites auto-accepted.
    accepted_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON COLUMN grupo_usuario_funcionalidade_acesso.accepted_at IS 'NULL = pending invitation awaiting the invitee; set = active grant.';

-- One ACTIVE row per (grupo, usuário, funcionalidade, acesso). Revoked rows
-- (deleted_at set) stay as history, so a re-grant after a revoke is a new row.
-- Concurrent double-grants hit this instead of the app-level findFirst check.
CREATE UNIQUE INDEX uq_grupo_grant_ativo
    ON grupo_usuario_funcionalidade_acesso (grupo_id, usuario_id, funcionalidade_id, acesso_id)
    WHERE deleted_at IS NULL;

-- Pessoa do grupo (D42, modelo gestora-cêntrico, 2026-09-03): quem produz ou
-- vende pelo grupo. A gestora cadastra pelo nome; a conta (usuario_id) é
-- opcional e pode ser vinculada depois. NÃO confere permissão nenhuma — grants
-- continuam sendo de usuario. Serve de alvo para `responsavel_pessoa_id`
-- (planta, produto, anúncio, lançamento) e de favorecido de repasse.
-- Membros com conta ganham uma linha vinculada automaticamente ao serem
-- listados (idempotente), para que "responsável" seja sempre uma pessoa daqui.
CREATE TABLE grupo_pessoa (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    -- Conta vinculada (opcional). Uma conta só pode ser uma pessoa por grupo.
    usuario_id UUID,
    nome VARCHAR(120) NOT NULL,
    -- Chave Pix para o repasse de quem não tem conta (dado mínimo, LGPD).
    pix_key VARCHAR(255),
    -- 2026-10-26: pode ser vinculada como produtora de um ANÚNCIO (quem gerencia marca).
    produtora_autorizada BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);
CREATE UNIQUE INDEX uq_grupo_pessoa_usuario
    ON grupo_pessoa (grupo_id, usuario_id)
    WHERE usuario_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_grupo_pessoa_grupo ON grupo_pessoa (grupo_id) WHERE deleted_at IS NULL;
COMMENT ON COLUMN grupo_pessoa.usuario_id IS 'Conta vinculada à pessoa (opcional). NULL = pessoa sem conta, gerida pela gestora.';
COMMENT ON COLUMN grupo_pessoa.produtora_autorizada IS 'Pode ser vinculada como produtora de um anúncio (marcado por quem gerencia). Sem isso, não entra como responsável de produto à venda.';

-- grupo_pessoa_pix_historico — histórico da chave Pix de uma pessoa do grupo
-- (2026-09-06). Cada troca da chave (inclusive a primeira e a remoção,
-- pix_key NULL) vira uma linha: quem registrou e quando. A chave vigente
-- continua em grupo_pessoa.pix_key; aqui é só trilha de auditoria — o
-- repasse pago para uma chave antiga precisa de prova de quem a cadastrou.
CREATE TABLE grupo_pessoa_pix_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pessoa_id UUID NOT NULL,
    -- NULL = a chave foi removida nesta troca.
    pix_key VARCHAR(255),
    registrado_por UUID,
    registrado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_grupo_pessoa_pix_historico_pessoa ON grupo_pessoa_pix_historico (pessoa_id, registrado_em DESC);
COMMENT ON TABLE grupo_pessoa_pix_historico IS 'Trilha de auditoria da chave Pix de uma pessoa do grupo: cada troca, quem registrou e quando.';

-- grupo_ou_usuario_fornece — quem fornece um anúncio (grupo ou usuário).
-- Reformada (2026-08-30) para casar com o modelo Prisma: produto_id no lugar
-- do antigo grupo_vendedor_id, PK própria e modified_at livre.
CREATE TABLE grupo_ou_usuario_fornece (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_fornecedor_id UUID,
    usuario_fornecedor_id UUID,
    produto_id UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    modified_by UUID,
    modified_at TIMESTAMP(3)
);

-- grupo_whatsapp
CREATE TABLE grupo_whatsapp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    whatsapp_number VARCHAR(30) NOT NULL,
    on_display BOOLEAN NOT NULL DEFAULT TRUE,
    -- Visible on the grupo's public profile when TRUE (private by default).
    -- Mirrors grupo_social_profile / grupo_endereco; Prisma has carried this
    -- column for a while, but it was missing here, so every database built from
    -- this file rejected the write.
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- grupo_social_profile
CREATE TABLE grupo_social_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    social_profile VARCHAR(255) NOT NULL,
    -- Visible on the grupo's public profile when TRUE (private by default).
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    added_by UUID NOT NULL,
    added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- funcionalidade
CREATE TABLE funcionalidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    funcionalidade VARCHAR(100) NOT NULL UNIQUE
);

-- Seed: application functionalities that access grants are scoped to. Idempotent.
--   Group-scoped (grantable to members of a grupo):
--     producao, pessoas, produtos, financeiro, perfil
--     (perfil / gerenciar is what allows editing the grupo's own profile)
--   Platform-scoped (granted only via admin/legal tooling, never group-level):
--     seguranca     → root admin
--     compliance    → legal/terms management
--     moderacao     → moderation queue (seed-seller authorization reviews,
--                     produto denúncias). Granted to trusted users — required
--                     to access /moderacao in the frontend. Gated by the
--                     `requireGrant('moderacao', 'gerenciar')` middleware on
--                     every moderation endpoint.
--     mensalidades  → operadora das mensalidades (D93): confere os
--                     comprovantes, define a tabela de preços e concede
--                     cortesia na aba de administração /mensalidades. Gated
--                     by `requireGrant('mensalidades', 'gerenciar')` on every
--                     /auth/plataforma/mensalidades* endpoint. Added
--                     2026-11-23 (migracao_2026-11-23_permissao_mensalidades.sql);
--                     before that the operadora was `financeiro / gerenciar`
--                     in the platform grupo.
--   Group-scoped delivery surfaces (one per frete_metodo of a compra):
--     entrega_local     → entrega na cidade (frete_metodo 'local')
--     entrega_correios  → postagem nos Correios (frete_metodo 'correios')
--     entrega_retirada  → retirada no local (frete_metodo 'retirada')
--                     Paired with the `entregar` acesso these let a member
--                     check out (marcar entregue) the grupo's orders of that
--                     delivery type without holding `produtos / gerenciar`;
--                     `gerenciar` on any of them unlocks the delivery history
--                     (who delivered what + payout totals).
INSERT INTO funcionalidade (funcionalidade) VALUES
    ('producao'),
    ('pessoas'),
    ('produtos'),
    ('financeiro'),
    ('perfil'),
    ('seguranca'),
    ('compliance'),
    ('moderacao'),
    ('mensalidades'),
    ('entrega_local'),
    ('entrega_correios'),
    ('entrega_retirada'),
    ('compras')
ON CONFLICT (funcionalidade) DO NOTHING;

-- acesso
CREATE TABLE acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    acesso VARCHAR(50) NOT NULL UNIQUE
);

-- Seed: access levels a grant can confer. Idempotent.
--   visualizar → read-only
--   gerenciar  → full management
--   aprovar    → lens approval flow: grupo-level `produtos / aprovar` lets a
--                member approve group-branded listings before they reach the
--                storefront
--   entregar   → delivery hand-off: grupo-level `entrega_* / entregar` lets a
--                member mark the grupo's orders of that delivery type as
--                entregue (gerenciar implies it)
INSERT INTO acesso (acesso) VALUES
    ('visualizar'),
    ('gerenciar'),
    ('aprovar'),
    ('entregar')
ON CONFLICT (acesso) DO NOTHING;

-- usuario_commission
CREATE TABLE usuario_commission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    commission_percent DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL
);

-- imagem
CREATE TABLE imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- 500: os placeholders do seed são SVGs data-URI percent-encodados por
    -- inteiro (exigência do Firefox) e passam de 255.
    imagem_url VARCHAR(500) NOT NULL,
    -- Optional YouTube link. When set, this row is a video: imagem_url holds the
    -- YouTube thumbnail (so existing carousels render it) and the UI overlays a
    -- play button linking to video_url. NULL for ordinary uploaded photos.
    video_url TEXT,
    uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    file_size BIGINT,
    mime_type VARCHAR(100),
    auto_description TEXT,
    ai_confidence DECIMAL(3,2),
    approved BOOLEAN NOT NULL DEFAULT FALSE,
    deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- endereco
CREATE TABLE endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cep VARCHAR(10) NOT NULL,
    logradouro VARCHAR(255),
    complemento VARCHAR(255),
    bairro VARCHAR(255),
    localidade VARCHAR(255),
    uf VARCHAR(2),
    estado VARCHAR(255),
    regiao VARCHAR(255),
    ibge_code VARCHAR(10),
    nome VARCHAR(255),
    -- Free-text schedule for the spot ("Sáb, 6h às 12h") — feira schedules are
    -- irregular, so no structured per-day table.
    horario VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    created_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- GEOGRAPHIC CONTEXT REFERENCE TABLES
-- =============================================================================
-- These tables normalize the per-observation `clima` and `solo` columns that
-- previously lived as free-text VARCHAR(100) on every observation table.
--
-- clima: Köppen-Geiger classification, deterministically derived from
--        (latitude, longitude) at insert time via an in-process raster lookup
--        (a Köppen-Geiger climate-normals raster). A stable, long-term attribute.
-- solo:  SiBCS classification, derived from coordinates via a PronaSolos point
--        query against the EMBRAPA GeoServer WFS (memoized in solo_lookup_cache;
--        every lookup logged in solo_deteccao); the user can override the
--        suggestion with on-site observation.
--
-- Short-range weather forecast (EMBRAPA ClimAPI) is a SEPARATE concern: it is
-- ephemeral GFS data refreshed every ~6h, so it lives in clima_previsao_cache
-- as a time-bounded cache, NOT as a classification on observacao_localizacao.
-- =============================================================================

-- clima
CREATE TABLE clima (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    koppen_code VARCHAR(5) NOT NULL UNIQUE,
    koppen_label VARCHAR(100) NOT NULL,
    descricao_pt TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE clima IS 'Köppen-Geiger climate classifications. Seeded reference table; not user-editable.';
COMMENT ON COLUMN clima.koppen_code IS 'Standard Köppen-Geiger code: Af, Am, Aw, BWh, BSh, Cfa, Cwa, Dfa, ET, EF, etc.';

-- solo
CREATE TABLE solo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sibcs_code VARCHAR(20) UNIQUE,
    sibcs_label VARCHAR(255) NOT NULL,
    descricao_pt TEXT,
    zarc_solo_tipo SMALLINT,
    banned BOOLEAN NOT NULL DEFAULT FALSE,
    banned_by UUID,
    banned_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE solo IS 'SiBCS (EMBRAPA) soil classifications. Seeded with the 13 main orders; admins may extend with sub-orders.';
COMMENT ON COLUMN solo.sibcs_code IS 'EMBRAPA SiBCS code (1-letter for orders, 2 letters for sub-orders).';
COMMENT ON COLUMN solo.zarc_solo_tipo IS 'ZARC textural class this soil maps to: 1=arenoso, 2=médio, 3=argiloso. NULL when unmapped — ZARC groups by texture, not SiBCS order.';

-- clima_lookup_cache
-- Memoizes (lat, lon) -> clima_id at ~1km resolution. The Köppen-Geiger source
-- raster is ~1km; rounding to 2 decimal places (~1.1km at equator) matches.
CREATE TABLE clima_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    clima_id UUID NOT NULL,
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE clima_lookup_cache IS 'Optional cache of (lat, lon) -> clima_id at ~1km grid. The in-process raster lookup is fast; this just lets queries join without recomputing.';

-- solo_lookup_cache
-- Memoizes PronaSolos point-query responses to avoid repeat HTTP calls for the
-- same coordinate cell. Required when PronaSolos is the data source.
CREATE TABLE solo_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    solo_id UUID NOT NULL,
    source VARCHAR(20) NOT NULL DEFAULT 'pronasolos',
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE solo_lookup_cache IS 'Cache of (lat, lon) -> solo_id from PronaSolos. Avoids redundant HTTP calls for the same coordinate cell.';
COMMENT ON COLUMN solo_lookup_cache.source IS 'Origin of the cached classification: pronasolos, manual, etc.';

-- solo_deteccao
-- Append-only audit log of every PronaSolos soil-detection lookup. The service
-- queries the EMBRAPA GeoServer WFS layer geonode:brasil_solos_5m_20201104 with
-- a point-in-polygon filter at (latitude, longitude); one row is written here
-- per lookup -- success, no-coverage, no-match or HTTP error alike -- capturing
-- the raw SiBCS attributes returned so any detection can be audited later.
-- solo_lookup_cache holds the fast (cell -> solo_id) memo; this is the full
-- history behind it.
CREATE TABLE solo_deteccao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    -- Raw PronaSolos (SiBCS) attributes from the matched soil-map polygon.
    pronasolos_simbolos VARCHAR(50),
    pronasolos_ordem VARCHAR(100),
    pronasolos_subordem VARCHAR(100),
    pronasolos_grande_grupo VARCHAR(100),
    pronasolos_classe_dom VARCHAR(255),
    pronasolos_leg_desc TEXT,
    resposta_bruta JSONB,
    solo_id UUID,
    status VARCHAR(20) NOT NULL,
    erro_mensagem TEXT,
    http_status INTEGER,
    wfs_layer VARCHAR(120) NOT NULL DEFAULT 'geonode:brasil_solos_5m_20201104',
    source VARCHAR(20) NOT NULL DEFAULT 'pronasolos',
    detected_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE solo_deteccao IS 'Audit log of PronaSolos soil-detection lookups (EMBRAPA GeoServer WFS point queries).';
COMMENT ON COLUMN solo_deteccao.resposta_bruta IS 'Full raw "properties" object of the matched PronaSolos feature (all components: comp1..3, ordem2..3, etc.).';
COMMENT ON COLUMN solo_deteccao.status IS 'sucesso | sem_dados (point outside coverage) | sem_correspondencia (polygon found but ordem maps to no solo row) | erro (WFS/network failure)';
COMMENT ON COLUMN solo_deteccao.solo_id IS 'Resolved `solo` reference row; NULL unless status = sucesso.';

-- clima_previsao_cache
-- Caches EMBRAPA ClimAPI weather-forecast responses. Unlike `clima` (a stable
-- Köppen classification), this is short-range GFS forecast data: ClimAPI
-- refreshes it every ~6h and it only spans ±10 days. Rows therefore carry an
-- expires_at and are re-fetched on demand. This is NOT a classification and is
-- intentionally not referenced by observacao_localizacao.
CREATE TABLE clima_previsao_cache (
    lat_rounded DECIMAL(4, 1) NOT NULL,
    lon_rounded DECIMAL(5, 1) NOT NULL,
    data_execucao DATE NOT NULL,
    previsao JSONB NOT NULL,
    source VARCHAR(20) NOT NULL DEFAULT 'climapi',
    fetched_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP(3) NOT NULL,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE clima_previsao_cache IS 'Cache of EMBRAPA ClimAPI weather forecast (short-range GFS, +/-10 days). Ephemeral; refreshed once expired. Grid rounded to ~0.1 deg (ClimAPI native grid is ~25 km).';
COMMENT ON COLUMN clima_previsao_cache.data_execucao IS 'GFS model run date the cached forecast was generated from.';
COMMENT ON COLUMN clima_previsao_cache.previsao IS 'Assembled ClimAPI forecast payload: per-variable time series.';

-- municipio_lookup_cache
-- Memoizes (lat, lon) -> IBGE município. ZARC zoning is published per município
-- (not per coordinate), so a planting's coordinate must first be reverse-geocoded
-- to a 7-digit IBGE code. This caches that resolution at ~1km grid to avoid
-- repeat HTTP against the reverse-geocode service.
CREATE TABLE municipio_lookup_cache (
    lat_rounded DECIMAL(6, 2) NOT NULL,
    lon_rounded DECIMAL(7, 2) NOT NULL,
    municipio_ibge VARCHAR(7) NOT NULL,
    municipio_nome VARCHAR(120),
    uf VARCHAR(2) NOT NULL,
    looked_up_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (lat_rounded, lon_rounded)
);

COMMENT ON TABLE municipio_lookup_cache IS 'Cache of (lat, lon) -> IBGE município. Avoids repeat reverse-geocode HTTP for the same coordinate cell; required because ZARC keys on município, not coordinates.';

-- zarc_recomendacao
-- Official ZARC (Zoneamento Agrícola de Risco Climático, MAPA/Embrapa) planting
-- window. One row per (crop, município, soil class, cultivar cycle group, safra,
-- risk level): `decendios` lists the 10-day periods (1..36) in which planting
-- that crop keeps climate-frustration risk at or below `risco_pct`. Populated
-- from MAPA portarias or refreshed from the ZARC API via ZarcService.refreshSafra.
CREATE TABLE zarc_recomendacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zarc_crop_code VARCHAR(60) NOT NULL,
    cultura_nome VARCHAR(120),
    municipio_ibge VARCHAR(7) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    solo_tipo SMALLINT NOT NULL,
    ciclo_grupo VARCHAR(40) NOT NULL DEFAULT 'todos',
    manejo VARCHAR(40) NOT NULL DEFAULT 'sequeiro',
    safra VARCHAR(9) NOT NULL,
    risco_pct SMALLINT NOT NULL,
    decendios JSONB NOT NULL,
    fonte_portaria VARCHAR(255),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT zarc_recomendacao_chave
        UNIQUE (zarc_crop_code, municipio_ibge, solo_tipo, ciclo_grupo, manejo, safra, risco_pct)
);

COMMENT ON TABLE zarc_recomendacao IS 'Official ZARC planting windows (MAPA/Embrapa). Reference data; populated by the open-data importer. One row per crop/município/soil/cycle/manejo/safra/risk level.';
COMMENT ON COLUMN zarc_recomendacao.solo_tipo IS 'Raw ZARC Cod_Solo. Crop-dependent: a 3-class scheme (1=arenoso,2=médio,3=argiloso) or a finer 6-class scheme (11..16). solo.zarc_solo_tipo (1/2/3) is expanded to the matching codes at query time.';
COMMENT ON COLUMN zarc_recomendacao.manejo IS 'Management system: sequeiro (rainfed) or irrigado.';
COMMENT ON COLUMN zarc_recomendacao.risco_pct IS 'Climate-frustration risk threshold this window holds to: 20, 30 or 40 (%).';
COMMENT ON COLUMN zarc_recomendacao.decendios IS 'JSON array of safe 10-day periods, numbered 1..36 across the year (3 per month).';

-- municipio
-- IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name
-- to a 7-digit município code for ZARC lookups. Seeded by the ZARC importer.
CREATE TABLE municipio (
    geocodigo VARCHAR(7) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    nome_normalizado VARCHAR(120) NOT NULL,
    uf VARCHAR(2) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE municipio IS 'IBGE município reference (geocódigo, name, UF). Resolves a geocoded place name to a município code for ZARC lookups.';
COMMENT ON COLUMN municipio.nome_normalizado IS 'Lowercased, accent-stripped name for tolerant matching against geocoder output.';

-- Seed: standard Köppen-Geiger codes (30 classes).
INSERT INTO clima (koppen_code, koppen_label, descricao_pt) VALUES
    ('Af',  'Tropical rainforest',          'Tropical úmido (chuvas o ano todo)'),
    ('Am',  'Tropical monsoon',             'Tropical de monção'),
    ('Aw',  'Tropical savanna, dry winter', 'Tropical de savana com inverno seco'),
    ('As',  'Tropical savanna, dry summer', 'Tropical de savana com verão seco'),
    ('BWh', 'Hot desert',                   'Desértico quente'),
    ('BWk', 'Cold desert',                  'Desértico frio'),
    ('BSh', 'Hot semi-arid',                'Semiárido quente'),
    ('BSk', 'Cold semi-arid',               'Semiárido frio'),
    ('Csa', 'Hot-summer Mediterranean',     'Mediterrâneo de verão quente'),
    ('Csb', 'Warm-summer Mediterranean',    'Mediterrâneo de verão ameno'),
    ('Csc', 'Cool-summer Mediterranean',    'Mediterrâneo de verão fresco'),
    ('Cwa', 'Monsoon humid subtropical',    'Subtropical úmido com inverno seco'),
    ('Cwb', 'Subtropical highland, dry winter', 'Subtropical de altitude com inverno seco'),
    ('Cwc', 'Cold subtropical highland',    'Subtropical de altitude frio'),
    ('Cfa', 'Humid subtropical',            'Subtropical úmido'),
    ('Cfb', 'Oceanic',                      'Oceânico temperado'),
    ('Cfc', 'Subpolar oceanic',             'Oceânico subpolar'),
    ('Dsa', 'Hot, dry-summer continental',  'Continental de verão quente e seco'),
    ('Dsb', 'Warm, dry-summer continental', 'Continental de verão ameno e seco'),
    ('Dsc', 'Dry-summer subarctic',         'Subártico de verão seco'),
    ('Dsd', 'Dry-summer extreme subarctic', 'Subártico extremo de verão seco'),
    ('Dwa', 'Hot, dry-winter continental',  'Continental de verão quente e inverno seco'),
    ('Dwb', 'Warm, dry-winter continental', 'Continental de verão ameno e inverno seco'),
    ('Dwc', 'Dry-winter subarctic',         'Subártico de inverno seco'),
    ('Dwd', 'Dry-winter extreme subarctic', 'Subártico extremo de inverno seco'),
    ('Dfa', 'Hot summer humid continental', 'Continental úmido de verão quente'),
    ('Dfb', 'Warm summer humid continental','Continental úmido de verão ameno'),
    ('Dfc', 'Subarctic',                    'Subártico'),
    ('Dfd', 'Extreme subarctic',            'Subártico extremo'),
    ('ET',  'Tundra',                       'Tundra'),
    ('EF',  'Ice cap',                      'Calota polar');

-- Seed: SiBCS main orders (13 classes). Admins may add sub-orders later.
INSERT INTO solo (sibcs_code, sibcs_label, descricao_pt, created_by) VALUES
    ('L', 'Latossolos',    'Solos profundos, bem drenados, intemperizados; comuns no Cerrado.',  '00000000-0000-0000-0000-000000000001'),
    ('P', 'Argissolos',    'Solos com horizonte B textural; gradiente textural marcante.',       '00000000-0000-0000-0000-000000000001'),
    ('N', 'Nitossolos',    'Solos profundos, argilosos, derivados de rochas básicas.',           '00000000-0000-0000-0000-000000000001'),
    ('C', 'Cambissolos',   'Solos pouco desenvolvidos com horizonte B incipiente.',              '00000000-0000-0000-0000-000000000001'),
    ('R', 'Neossolos',     'Solos jovens, pouco desenvolvidos (rasos ou arenosos).',             '00000000-0000-0000-0000-000000000001'),
    ('F', 'Plintossolos',  'Solos com plintita (concreções de ferro); frequentes em planícies.', '00000000-0000-0000-0000-000000000001'),
    ('V', 'Vertissolos',   'Solos argilosos expansivos; rachaduras profundas em estações secas.','00000000-0000-0000-0000-000000000001'),
    ('G', 'Gleissolos',    'Solos hidromórficos, encharcados; comuns em várzeas.',               '00000000-0000-0000-0000-000000000001'),
    ('O', 'Organossolos',  'Solos com alto teor de matéria orgânica; turfas.',                   '00000000-0000-0000-0000-000000000001'),
    ('E', 'Espodossolos',  'Solos arenosos com horizonte B espódico; comuns em restingas.',      '00000000-0000-0000-0000-000000000001'),
    ('S', 'Planossolos',   'Solos com horizonte B planossólico; má drenagem.',                   '00000000-0000-0000-0000-000000000001'),
    ('M', 'Chernossolos',  'Solos férteis com horizonte A chernozêmico (escuro, rico).',         '00000000-0000-0000-0000-000000000001'),
    ('T', 'Luvissolos',    'Solos com horizonte B textural e alta saturação por bases.',         '00000000-0000-0000-0000-000000000001');

-- Seed: solo.zarc_solo_tipo — approximate order-level mapping of the 13 seeded
-- SiBCS orders onto ZARC's three textural classes (by typical/dominant texture
-- of each order). SiBCS order does NOT strictly determine texture, so this is a
-- starting default — refine per soil survey where finer data exists.
-- Organossolos ('O') is left NULL: ZARC's mineral-texture scheme does not cover
-- organic soils.
UPDATE solo SET zarc_solo_tipo = 1 WHERE sibcs_code IN ('R', 'E');                      -- arenoso
UPDATE solo SET zarc_solo_tipo = 2 WHERE sibcs_code IN ('P', 'C', 'F', 'G', 'S', 'T');  -- médio
UPDATE solo SET zarc_solo_tipo = 3 WHERE sibcs_code IN ('L', 'N', 'V', 'M');            -- argiloso

-- =============================================================================
-- OBSERVATION LOCATION (shared geographic context)
-- =============================================================================
-- Replaces the 8-column geographic block (city/state/country/lat/lon/clima_id/
-- solo_id/solo_source) that previously appeared on every observation
-- table. Each observation row references one location via localizacao_id.
--
-- The application's ObservacaoLocalizacaoService creates a row here at
-- observation insert time:
--   1. derives clima_id from (lat, lon) via in-process Köppen lookup
--   2. derives solo_id from (lat, lon) via a PronaSolos point query (cached) or
--      accepts the user's manual override; solo_source records the origin.
-- =============================================================================
CREATE TABLE observacao_localizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(100) DEFAULT 'Brasil',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    clima_id UUID,
    solo_id UUID,
    solo_source VARCHAR(20),
    solo_deteccao_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE observacao_localizacao IS 'Geographic context of a produção (atividade.localizacao_id). One row per observation; clima/solo are derived from coords.';
COMMENT ON COLUMN observacao_localizacao.solo_source IS 'Origin of solo_id: pronasolos | user | expert | unknown';
COMMENT ON COLUMN observacao_localizacao.solo_deteccao_id IS 'The PronaSolos detection (solo_deteccao) that produced solo_id; NULL for manual/expert overrides.';

-- =============================================================================
-- MARKETPLACE SYSTEM (MVP)
-- =============================================================================

-- unidade (units of measurement)
CREATE TABLE unidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unidade VARCHAR(50) NOT NULL UNIQUE
);

COMMENT ON TABLE unidade IS 'Units of measurement for products (kg, unidade, muda, pacote, etc.)';

-- Seed common Brazilian units used by Colheita / Post. Idempotent.
INSERT INTO unidade (unidade) VALUES
    ('kg'),
    ('g'),
    ('unidade'),
    ('dúzia'),
    ('maço'),
    ('mão'),
    ('l'),
    ('ml'),
    ('cabeça'),
    ('pé'),
    ('caixa'),
    ('pacote')
ON CONFLICT (unidade) DO NOTHING;

-- produto_titulo (product titles)
CREATE TABLE produto_titulo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    titulo VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_titulo IS 'Product title history';

-- produto_descricao (product descriptions)
CREATE TABLE produto_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_descricao IS 'Product description history';

-- produto_preco_unitario (price history per variant)
-- Each row is one price change on a specific produto_unidade_tipo. The price
-- is per pack of that tipo — not per base unit. So a tipo with
-- quantidade_por_unidade=0.2 (a 200 g pack) priced at R$ 1.20 means the buyer
-- pays R$ 1.20 for that pack, end of story; there is no per-kg derivation.
-- Latest row by (produto_unidade_tipo_id, created_at desc) is the active price.
CREATE TABLE produto_preco_unitario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_unidade_tipo_id UUID NOT NULL,
    preco_unitario DECIMAL(10,2) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_preco_unitario IS 'Per-variant price history. preco_unitario is per pack of the linked produto_unidade_tipo (not per base unit).';

-- produto_venda (product listings for sale)
-- The listing-level row. Stock + granularity + price all live one level down,
-- on produto_unidade_tipo (the variant the seller offers — "1 kg pack at R$ 5",
-- "200 g pack at R$ 1.20", etc.). Each tipo carries its own price history
-- (produto_preco_unitario.produto_unidade_tipo_id) and its own queue of
-- inventory rows (produto_unidade). SKIP LOCKED operates per-tipo so claims
-- are race-safe without serializing concurrent buyers of different variants.
CREATE TABLE produto_venda (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_vendedor_id UUID,
    usuario_vendedor_id UUID,
    grupo_origem_id UUID,
    usuario_origem_id UUID,
    -- Proveniência mora em produto_venda_atividade (N:N, 2026-09-06): um
    -- anúncio pode apontar plantio + colheita + fabricação ao mesmo tempo.
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    destaque BOOLEAN NOT NULL DEFAULT FALSE,
    -- Seed-listing flags. `semente_crioula` is the buyer-facing tick from
    -- Mercado.vue's create-produto modal — it narrows the listing to the
    -- legally exempt category (sementes crioulas / locais / tradicionais
    -- under Lei 11.326/2006 + Decreto 10.586/2020 for family farmers), as
    -- opposed to commercial seed sales which require RENASEM registration
    -- under Lei 10.711/2003. `is_doacao` further marks the listing as a
    -- free donation (skips the PIX flow client-side); the troca/doação of
    -- sementes crioulas between farmers is the canonical use case but the
    -- flag may be set on any produto.
    -- A listing with `semente_crioula = true` is only visible publicly once
    -- the seller has an approved row in `usuario_sementes_autorizacao` (the
    -- moderation queue verifies the seller's DAP/CAF or equivalent proof of
    -- family-farmer status).
    semente_crioula BOOLEAN NOT NULL DEFAULT FALSE,
    is_doacao BOOLEAN NOT NULL DEFAULT FALSE,
    -- Frete: FALSE (default) = perecível/só entrega local; TRUE = pode ser
    -- despachado pelos Correios. Peso e dimensões POR UNIDADE alimentam a
    -- cotação de frete (NULL → defaults na cotação: 500 g e caixa mínima).
    enviavel_correios BOOLEAN NOT NULL DEFAULT FALSE,
    -- Perecível: decide a janela de arrependimento (CDC art. 49) — perecível
    -- não tem janela; qualquer outro item dá 7 dias corridos do recebimento.
    -- Antes era inferido de enviavel_correios (errado: artesanato vendido só
    -- localmente perdia o direito). Pergunta obrigatória ao publicar.
    perecivel BOOLEAN NOT NULL DEFAULT TRUE,
    peso_gramas INTEGER,
    altura_cm INTEGER,
    largura_cm INTEGER,
    comprimento_cm INTEGER,
    -- Self-attestation that this listing complies with Lei 10.711/2003 (Sementes
    -- e Mudas). Only required when `semente_crioula = true`; the create-produto modal
    -- shows the checkbox conditionally. Recorded as a timestamp (NULL = never
    -- attested) so the row also captures *when* the seller declared compliance —
    -- gives a paper trail if the listing is later disputed. The column is
    -- additive to the per-seller usuario_sementes_autorizacao gate; the gate
    -- proves "this user may sell sementes", the attestation proves "the seller
    -- declared that this specific listing complies".
    compliance_attested_at TIMESTAMP(3),
    -- Lens approval flow: group-branded listings (grupo_vendedor_id set) start
    -- unapproved and only reach the storefront after a member with the grupo
    -- `produtos / aprovar` grant (or a manager) stamps them. NULL on personal
    -- listings — they need no approval.
    aprovado_por UUID,
    aprovado_em TIMESTAMP(3),
    -- The other outcome of that same queue: turned down, by whom, when, and
    -- optionally why (the motivo becomes the body of the notificacao sent to
    -- whoever submitted it). Editing the listing clears BOTH stamps, so a fixed
    -- anúncio returns to the queue for a fresh decision.
    reprovado_por UUID,
    reprovado_em TIMESTAMP(3),
    reprovado_motivo VARCHAR(500),
    -- De quem é o anúncio (pessoa do grupo); NULL = do grupo. Distinto de
    -- usuario_vendedor_id (quem publicou, vendedor de registro). Decide o
    -- quinhão no split da venda (D42).
    responsavel_pessoa_id UUID,
    -- Exclusão do anúncio (2026-09-06). Diferente de ativo=FALSE (pausa,
    -- reversível pelo vendedor): excluído some das prateleiras e das filas,
    -- mas a linha fica para auditoria — quem excluiu, quando e por quê
    -- (ex.: 'pessoa_removida' quando a pessoa responsável sai do grupo).
    excluido_em TIMESTAMP(3),
    excluido_por UUID,
    excluido_motivo VARCHAR(200),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Anúncio DO GRUPO (2026-10-20): sem produtor — a venda inteira fica com
    -- o grupo, não gera quinhão nem repasse. responsavel_pessoa_id NULL sem
    -- esta flag é dado antigo e vale como "de quem publicou". (Última coluna:
    -- entrou por ALTER TABLE; a ordem importa para o check-schema-sql.)
    do_grupo BOOLEAN NOT NULL DEFAULT FALSE,
    -- D80 (2026-11-01): produto de ORIGEM ANIMAL exige o registro da inspeção
    -- sanitária (SIM/SIE/SIF ou selo ARTE, Lei 13.680/2018), declarado pela
    -- vendedora e visível no anúncio. (Últimas colunas: entraram por ALTER TABLE.)
    origem_animal BOOLEAN NOT NULL DEFAULT FALSE,
    registro_sanitario VARCHAR(80),
    CONSTRAINT chk_produto_venda_registro_sanitario CHECK (NOT origem_animal OR registro_sanitario IS NOT NULL)
);

COMMENT ON TABLE produto_venda IS 'Product listings from sellers';
COMMENT ON COLUMN produto_venda.origem_animal IS 'D80: produto de origem animal (queijo, leite, carne, ovos, mel, embutidos) — exige registro_sanitario.';
COMMENT ON COLUMN produto_venda.registro_sanitario IS 'D80: registro da inspeção sanitária declarado pela vendedora (SIM/SIE/SIF/ARTE + número). A plataforma não inspeciona; mostra no anúncio.';
COMMENT ON COLUMN produto_venda.excluido_em IS 'Anúncio excluído (some das prateleiras; linha fica para auditoria). NULL = não excluído. Distinto de ativo=FALSE (pausa).';
COMMENT ON COLUMN produto_venda.destaque IS 'Featured/highlighted product';
COMMENT ON COLUMN produto_venda.semente_crioula IS 'Seller declared this listing is a semente crioula (traditional/landrace seed — Lei 11.326/2006 + Decreto 10.586/2020 family-farmer exemption from RENASEM). Gated by usuario_sementes_autorizacao.';
COMMENT ON COLUMN produto_venda.is_doacao IS 'Listing is a donation (no PIX); typically combined with semente_crioula for seed exchanges between farmers.';
COMMENT ON COLUMN produto_venda.compliance_attested_at IS 'When the seller declared this listing complies with Lei 10.711/2003 and related regulations. Required when semente_crioula=true.';

-- produto_unidade_tipo (variant offered for a listing)
-- A seller's listing can offer multiple variants — "1 kg pack at R$ 5",
-- "200 g pack at R$ 1.20", "cesto de 5 kg at R$ 22" — each modeled as one
-- produto_unidade_tipo row. Each tipo has its own unit (kg / maço / unidade
-- / …), its own granularity (quantidade_por_unidade) and its own price
-- history (produto_preco_unitario.produto_unidade_tipo_id) and its own
-- inventory queue (produto_unidade rows, each FK back to the tipo).
--
-- The buyer transacts on a tipo, not on the listing — when they add to cart,
-- carrinho_item.produto_unidade_tipo_id identifies the variant. The SKIP
-- LOCKED stock claim is also scoped per tipo, so concurrent buyers of
-- different variants on the same listing never block each other.
CREATE TABLE produto_unidade_tipo (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    unidade_id UUID NOT NULL,
    -- The granularity in the base unit's terms: 1.0 for a 1 kg pack;
    -- 0.2 for a 200 g pack; 1.0 for a single muda (when unidade=unidade).
    -- Must be > 0; precision matches produto_preco_unitario.preco_unitario.
    quantidade_por_unidade DECIMAL(14,4) NOT NULL
        CHECK (quantidade_por_unidade > 0),
    -- Optional human label for the variant ("Cesto duplo", "Pack pequeno").
    -- The frontend falls back to "<quantidade> <unidade>" when this is NULL.
    rotulo VARCHAR(120),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_unidade_tipo IS 'Variant offered for a listing (granularity + unidade + price). The buyer transacts on this, not on produto_venda directly.';
COMMENT ON COLUMN produto_unidade_tipo.quantidade_por_unidade IS 'Granularity in base-unit terms: 1.0 for a 1 kg pack, 0.2 for a 200 g pack, etc.';

CREATE INDEX idx_produto_unidade_tipo_produto_ativo
    ON produto_unidade_tipo (produto_id)
    WHERE ativo = TRUE AND deleted_at IS NULL;

-- produto_unidade (inventory queue — one row per pack)
-- Each row is one physical pack of stock for a specific variant. The status
-- column drives the SKIP LOCKED claim flow:
--
--    disponivel ──claim──► reservado ──confirm──► vendido
--                              │                     │
--                              │                     ├──refund──► devolvido
--                              ├──ttl-expire──► disponivel
--                              │
--                              └──cancel──► disponivel
--
--    retirado is for the seller pulling stock back off the market (e.g.
--    spoilage); not entered through the normal purchase flow.
--
-- The claim query (CompraService.claimUnits):
--   WITH picked AS (
--       SELECT id FROM produto_unidade
--        WHERE produto_unidade_tipo_id = $1 AND status = 'disponivel'
--        LIMIT $2
--        FOR UPDATE SKIP LOCKED
--   )
--   UPDATE produto_unidade SET status='reservado', reservado_por=$3,
--          reservado_em=NOW(), compra_produto_id=$4
--    WHERE id IN (SELECT id FROM picked)
--   RETURNING id;
--
-- Returning fewer rows than requested means stock ran out mid-claim; the
-- caller rolls back the transaction and throws Quantidade indisponível.
--
-- The lote + notas columns are per-pack provenance hooks — useful for
-- sementes crioulas later (which colheita, mãe-planta, etc.) but always
-- nullable.
CREATE TABLE produto_unidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_unidade_tipo_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'disponivel'
        CHECK (status IN ('disponivel', 'reservado', 'vendido', 'devolvido', 'retirado')),
    reservado_por UUID,
    reservado_em TIMESTAMP(3),
    compra_produto_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retirado_em TIMESTAMP(3),
    devolvido_em TIMESTAMP(3),
    lote VARCHAR(120),
    notas TEXT
);

COMMENT ON TABLE produto_unidade IS 'Per-pack inventory queue. SKIP LOCKED is scoped per produto_unidade_tipo_id so concurrent buyers of different variants never block each other.';
COMMENT ON COLUMN produto_unidade.status IS 'disponivel | reservado | vendido | devolvido | retirado';

-- The partial index is what makes SKIP LOCKED fast: the scan reads only
-- disponivel rows for the tipo we're claiming against, not the full table.
CREATE INDEX idx_produto_unidade_claim
    ON produto_unidade (produto_unidade_tipo_id)
    WHERE status = 'disponivel';
-- For TTL cleanup (expire stale reservations whose PIX never confirmed).
CREATE INDEX idx_produto_unidade_reservado_ttl
    ON produto_unidade (reservado_em)
    WHERE status = 'reservado';
-- For "what units fulfill this purchase line?" lookups.
CREATE INDEX idx_produto_unidade_compra_produto
    ON produto_unidade (compra_produto_id)
    WHERE compra_produto_id IS NOT NULL;

-- produto_imagem (product images)
CREATE TABLE produto_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_imagem IS 'Images associated with products';
COMMENT ON COLUMN produto_imagem.principal IS 'Main/primary product image';

-- produto_evento (append-only audit trail for a listing)
-- The history modal used to be reconstructed from current state, so edits
-- patched in place (ativo/destaque, variant fields, unlinking a produção,
-- changing the cover photo) left no trace, and clearing aprovado_em on
-- re-approval erased that it had ever been approved. Events are recorded here
-- instead. `detalhe` is display text, not a parseable payload.
CREATE TABLE produto_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    tipo VARCHAR(60) NOT NULL,
    detalhe TEXT,
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_evento IS 'Append-only audit trail of listing edits';

-- produto_venda_responsavel_historico — histórico do "de quem é" de um anúncio
-- do grupo (2026-09-06). Cada definição do responsável (na criação —
-- explícita ou herdada da produção vinculada — e cada troca na edição,
-- inclusive voltar a "do grupo", responsavel_pessoa_id NULL) vira uma linha:
-- pessoa, nome na época, quem registrou e quando. O vigente segue em
-- produto_venda.responsavel_pessoa_id; aqui é trilha de auditoria — o quinhão
-- do split de uma venda antiga precisa de prova de quem era a dona do anúncio.
CREATE TABLE produto_venda_responsavel_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    -- NULL = o anúncio passou a ser do grupo (sem responsável).
    responsavel_pessoa_id UUID,
    -- Nome da pessoa na hora do registro: legível mesmo se a pessoa for
    -- renomeada ou a linha dela sumir.
    pessoa_nome VARCHAR(120),
    -- 'criacao' (informado no anúncio novo) | 'herdado' (da produção
    -- vinculada, no anúncio novo) | 'edicao' (troca depois de publicado).
    origem VARCHAR(20) NOT NULL,
    registrado_por UUID,
    registrado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_produto_venda_responsavel_historico_produto ON produto_venda_responsavel_historico (produto_id, registrado_em DESC);
CREATE INDEX idx_produto_venda_responsavel_historico_pessoa ON produto_venda_responsavel_historico (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
COMMENT ON TABLE produto_venda_responsavel_historico IS 'Trilha de auditoria do responsável ("de quem é") de um anúncio do grupo: cada definição/troca, nome na época, quem registrou e quando.';

-- Etiquetas de produto (2026-10-26): categorias livres nos anúncios, por dono
-- da venda; Finanças mostra um card por etiqueta.

CREATE TABLE produto_tag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Dono: pessoa (fora de grupo) OU grupo. Exatamente um dos dois.
    usuario_id UUID,
    grupo_id UUID,
    nome VARCHAR(40) NOT NULL,
    nome_chave VARCHAR(40) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_produto_tag_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_tag_grupo FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT ck_produto_tag_dono CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
);
CREATE UNIQUE INDEX produto_tag_usuario_id_nome_chave_key ON produto_tag (usuario_id, nome_chave);
CREATE UNIQUE INDEX produto_tag_grupo_id_nome_chave_key ON produto_tag (grupo_id, nome_chave);
COMMENT ON TABLE produto_tag IS 'Etiquetas (categorias livres) de anúncios, por dono da venda (pessoa ou grupo).';

CREATE TABLE produto_venda_tag (
    produto_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (produto_id, tag_id),
    CONSTRAINT fk_produto_venda_tag_produto FOREIGN KEY (produto_id) REFERENCES produto_venda(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_venda_tag_tag FOREIGN KEY (tag_id) REFERENCES produto_tag(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_venda_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE
);
CREATE INDEX produto_venda_tag_tag_id_idx ON produto_venda_tag (tag_id);

-- produto_venda_atividade — proveniência do anúncio (N:N, 2026-09-06). Antes
-- era `produto_venda.atividade_id` (um vínculo só); agora o anúncio pode
-- apontar mais de uma atividade (o plantio, a colheita e a fabricação de onde
-- o produto veio). Vincular promove a atividade a public (compradores abrem).
-- Guarda quem vinculou e quando — alimenta o evento producao_vinculada.
CREATE TABLE produto_venda_atividade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    atividade_id UUID NOT NULL,
    vinculado_por UUID,
    vinculado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_produto_venda_atividade UNIQUE (produto_id, atividade_id)
);
CREATE INDEX idx_produto_venda_atividade_atividade ON produto_venda_atividade (atividade_id);
COMMENT ON TABLE produto_venda_atividade IS 'Proveniência N:N do anúncio: cada atividade (plantio/colheita/fabricação) vinculada, quem vinculou e quando.';

-- atividade_financeira_imagem (photos on manual finance entries)
-- Mirrors produto_artesanal_imagem: lets an atividade avulsa carry photos, which the
-- Minhas Finanças category cards aggregate into their carousel.
CREATE TABLE atividade_financeira_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atividade_financeira_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);
COMMENT ON COLUMN produto_evento.tipo IS 'Event kind, e.g. titulo_alterado / aprovado / enviado_para_aprovacao';
COMMENT ON COLUMN produto_evento.detalhe IS 'Human-readable detail for display; not parsed';

-- usuario_sementes_autorizacao
-- Authorization queue for users who want to list `produto_venda.semente_crioula = true`
-- rows. Brazil's Lei 10.711/2003 (Lei de Sementes e Mudas) and Decreto 10.586/2020
-- regulate who can commercialize seeds; commercial sales generally require RENASEM
-- registration with MAPA, while family farmers / sementes crioulas have separate
-- (more permissive) rules. The seller submits a request + documents
-- (`documento_imagem` rows), another user with moderation privileges reviews them
-- and approves/rejects. On approval the API inserts a `notificacao` row of type
-- 'sementes_autorizado' pointing at this row (ref_tipo='usuario_sementes_autorizacao').
-- A user may have multiple requests over time (e.g. after a rejection) — the
-- "is the user currently authorized?" query looks for the most recent row with
-- status='aprovada'.
CREATE TABLE usuario_sementes_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- Lei 11.326/2006 + Decreto 10.586/2020 recognize three traditional
    -- categories of family farmers entitled to commercialize sementes crioulas
    -- without RENASEM registration:
    --   assentado  → beneficiary of agrarian-reform settlement (INCRA)
    --   indigena   → indigenous person living in a recognized territory
    --   quilombola → member of a recognized quilombola community
    --   outro      → other family-farmer category (DAP/CAF general)
    -- The reviewer cross-checks the attached documents against the claimed
    -- categoria when deciding whether to approve.
    categoria VARCHAR(20)
        CHECK (categoria IN ('assentado', 'indigena', 'quilombola', 'outro')),
    -- pendente   : awaiting moderator review
    -- aprovada   : reviewer accepted the documents; user may now list sementes
    -- rejeitada  : reviewer found the documents insufficient (rejection_reason filled)
    -- revogada   : a moderator later revoked a previously-approved authorization
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT
);

-- Exclusão de conta com carência (D57, 2026-10-10): a varredura diária busca
-- os pedidos pendentes por aqui.
CREATE INDEX idx_usuario_exclusao_pendente
    ON usuario (exclusao_solicitada_em)
    WHERE exclusao_solicitada_em IS NOT NULL AND deleted = FALSE;

CREATE INDEX idx_usuario_sementes_autorizacao_user_status
    ON usuario_sementes_autorizacao (usuario_id, status);
CREATE INDEX idx_usuario_sementes_autorizacao_pending
    ON usuario_sementes_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE usuario_sementes_autorizacao IS 'Requests + reviews for the right to list semente_crioula. Backs the seed-seller moderation queue.';
COMMENT ON COLUMN usuario_sementes_autorizacao.status IS 'pendente → aprovada/rejeitada/revogada (revogada → aprovada ao reativar). Latest aprovada row = active authorization.';
COMMENT ON COLUMN usuario_sementes_autorizacao.observacao IS 'Free-text note the requester attached (e.g. species being sold, source of seeds).';

-- documento_imagem
-- Image-backed documents attached to a seed-seller authorization request: CPF,
-- RENASEM certificate, DAP (Declaração de Aptidão ao Pronaf), photos of the
-- lavoura, etc. The reviewer examines these before approving. `imagem_id`
-- points at the existing `imagem` table (same upload pipeline the rest of the
-- app uses); `descricao` lets the requester label each document
-- ("RENASEM_2026.pdf-photo", "DAP", "Foto do plantio").
CREATE TABLE documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_documento_imagem_autorizacao ON documento_imagem (autorizacao_id);

COMMENT ON TABLE documento_imagem IS 'Image-backed verification documents attached to a usuario_sementes_autorizacao request.';

-- usuario_sementes_autorizacao_evento
-- Trilha de decisões da fila de sementes, append-only — o mesmo desenho de
-- usuario_vendedor_autorizacao_evento. A linha da autorização guarda só o
-- estado ATUAL (status/reviewed_by/reviewed_at/rejection_reason são
-- sobrescritos a cada decisão); aqui fica cada aprovação, rejeição,
-- revogação e reativação (moderador reverte uma revogação) com quem decidiu
-- e por quê — o card da moderação mostra essa lista. `por` é SET NULL se o
-- moderador sair.
CREATE TABLE usuario_sementes_autorizacao_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    acao VARCHAR(20) NOT NULL
        CHECK (acao IN ('aprovada', 'rejeitada', 'revogada', 'reativada')),
    motivo TEXT,
    por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_usuario_sementes_autorizacao_evento_aut
    ON usuario_sementes_autorizacao_evento (autorizacao_id, created_at);

COMMENT ON TABLE usuario_sementes_autorizacao_evento IS 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada usuario_sementes_autorizacao.';

-- usuario_vendedor_autorizacao
-- Fila de aprovação manual de VENDEDORES (Tier 0 do onboarding do marketplace).
-- Todo usuário que quer anunciar qualquer produto passa por aqui uma vez: envia
-- a solicitação com documentos (CPF etc. — `vendedor_documento_imagem`), um
-- moderador (grant moderacao/gerenciar) revisa e aprova/rejeita/revoga. Mesmo
-- shape da usuario_sementes_autorizacao, que continua sendo a fila ESPECÍFICA
-- para sementes crioulas (Tier 2 — categoria restrita); esta aqui é a fila
-- GERAL de quem pode vender. "Está aprovado?" = última linha por submitted_at
-- com status='aprovada'. Tiers seguintes: Tier 1 (receber) = pix_key
-- configurada; Tier 2 = autorizações por categoria restrita.
CREATE TABLE usuario_vendedor_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- pendente   : aguardando revisão do moderador
    -- aguardando_documento : a moderação pediu um documento; espera a pessoa (D95)
    -- aprovada   : revisor aceitou; o usuário pode publicar anúncios
    -- rejeitada  : documentos insuficientes (rejection_reason preenchido)
    -- revogada   : moderador revogou uma aprovação anterior
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT,
    -- D95 (2026-11-18, migracao_2026-11-18_vendedor_documento_pedido.sql): o
    -- documento que a moderação pediu, a mensagem dela, quando e por quem.
    -- Só preenchidos em aguardando_documento; limpos quando a pessoa envia.
    documento_pedido VARCHAR(120),
    documento_pedido_mensagem TEXT,
    documento_pedido_em TIMESTAMP(3),
    documento_pedido_por UUID
);
COMMENT ON COLUMN usuario_vendedor_autorizacao.documento_pedido IS 'Documento que a moderação pediu (status aguardando_documento). NULL fora desse estado.';

CREATE INDEX idx_usuario_vendedor_autorizacao_user_status
    ON usuario_vendedor_autorizacao (usuario_id, status);
CREATE INDEX idx_usuario_vendedor_autorizacao_pending
    ON usuario_vendedor_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE usuario_vendedor_autorizacao IS 'Fila de aprovação manual de vendedores (Tier 0). Última linha aprovada = vendedor autorizado a anunciar.';
COMMENT ON COLUMN usuario_vendedor_autorizacao.status IS 'pendente → aprovada/rejeitada/revogada (revogada → aprovada ao reativar). Última linha aprovada = autorização ativa.';

-- usuario_vendedor_autorizacao_evento
-- Trilha de decisões da fila acima, append-only. A linha da autorização guarda
-- só o estado ATUAL (status/reviewed_by/reviewed_at/rejection_reason são
-- sobrescritos a cada decisão); aqui fica cada aprovação, rejeição, revogação
-- e reativação (moderador reverte uma revogação) com quem decidiu e por quê —
-- o card da moderação mostra essa lista. `por` é SET NULL se o moderador sair.
CREATE TABLE usuario_vendedor_autorizacao_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    acao VARCHAR(20) NOT NULL
        CHECK (acao IN ('aprovada', 'rejeitada', 'revogada', 'reativada', 'documento_pedido', 'documento_enviado')),
    motivo TEXT,
    por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_usuario_vendedor_autorizacao_evento_aut
    ON usuario_vendedor_autorizacao_evento (autorizacao_id, created_at);

COMMENT ON TABLE usuario_vendedor_autorizacao_evento IS 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada usuario_vendedor_autorizacao.';

-- usuario_identidade
-- Documento de IDENTIDADE do usuário (RG/CNH — foto ou PDF), exigido para
-- agir sob a lente de um grupo (qualquer grant) e revisado por quem modera a
-- entrada de vendedores (grant moderacao/gerenciar). UMA linha por usuário:
-- reenvio substitui a imagem e volta o status a 'pendente'. O arquivo vive no
-- BUCKET PRIVADO (pasta documentos/) e só sai pelo proxy autenticado (dono ou
-- moderador). Diferente dos documentos da fila de autorização (que a LGPD
-- manda apagar após a decisão), ESTE fica: identificar o vendedor depois é o
-- propósito (CDC art. 13 III por analogia; Decreto 7.962; Marco Civil).
CREATE TABLE usuario_identidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL UNIQUE,
    imagem_id UUID NOT NULL,
    -- pendente → aprovada | rejeitada (reenvio volta a pendente)
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aprovada', 'rejeitada')),
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason VARCHAR(500)
);

CREATE INDEX idx_usuario_identidade_pending
    ON usuario_identidade (status, enviado_em)
    WHERE status = 'pendente';

COMMENT ON TABLE usuario_identidade IS 'Documento de identidade do usuário (bucket privado) — exigido para a lente de grupo; aprovado pela moderação. Fica após a aprovação (é identificação, não papelada de revisão).';

-- cadastro_fiscal_historico
-- Histórico append-only do cadastro fiscal (usuário OU grupo): "o que declarou
-- e quando". É a defesa da plataforma quando um vendedor mente sobre o
-- próprio status (LC 214/2025 art. 22 — a plataforma responde junto só com
-- contribuinte que não emite; saber quem é contribuinte é o que a protege).
-- snapshot = documentos como foram gravados (crus — é registro interno,
-- nunca sai em DTO público).
CREATE TABLE cadastro_fiscal_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    grupo_id UUID,
    de_perfil VARCHAR(24),
    para_perfil VARCHAR(24) NOT NULL,
    snapshot JSONB NOT NULL,
    alterado_por UUID NOT NULL,
    ip VARCHAR(45),
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_cadastro_fiscal_alvo CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
);

CREATE INDEX idx_cadastro_fiscal_historico_usuario
    ON cadastro_fiscal_historico (usuario_id, criado_em DESC)
    WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_cadastro_fiscal_historico_grupo
    ON cadastro_fiscal_historico (grupo_id, criado_em DESC)
    WHERE grupo_id IS NOT NULL;

-- Unicidade dos documentos fiscais (parciais: NULL é "não informou").
CREATE UNIQUE INDEX uq_usuario_cpf ON usuario (cpf) WHERE cpf IS NOT NULL;
CREATE UNIQUE INDEX uq_usuario_cnpj ON usuario (cnpj) WHERE cnpj IS NOT NULL;
CREATE UNIQUE INDEX uq_usuario_ie ON usuario (inscricao_estadual_uf, inscricao_estadual) WHERE inscricao_estadual IS NOT NULL;
CREATE UNIQUE INDEX uq_grupo_cnpj ON grupo (cnpj) WHERE cnpj IS NOT NULL;
CREATE UNIQUE INDEX uq_grupo_ie ON grupo (inscricao_estadual_uf, inscricao_estadual) WHERE inscricao_estadual IS NOT NULL;

-- grupo_vendedor_autorizacao
-- Autorização de venda do GRUPO — o análogo grupo-level da fila acima: o DONO
-- do grupo solicita, um admin da plataforma (grant moderacao/gerenciar)
-- aprova/rejeita/revoga, e só então anúncios grupo-branded podem ser criados.
-- Quem anuncia continua precisando da própria aprovação pessoal: as duas
-- filas se compõem, não se substituem.
CREATE TABLE grupo_vendedor_autorizacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    requested_by UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada')),
    observacao TEXT,
    submitted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    rejection_reason TEXT,
    -- D136 (2026-12-13): documento que a moderação pediu ao grupo (status
    -- aguardando_documento). NULL fora desse estado.
    -- Ver migracao_2026-12-13_grupo_documento_pedido.sql.
    documento_pedido VARCHAR(120),
    documento_pedido_mensagem TEXT,
    documento_pedido_em TIMESTAMP(3),
    documento_pedido_por UUID
);

CREATE INDEX idx_grupo_vendedor_autorizacao_grupo_status
    ON grupo_vendedor_autorizacao (grupo_id, status);
CREATE INDEX idx_grupo_vendedor_autorizacao_pending
    ON grupo_vendedor_autorizacao (status, submitted_at)
    WHERE status = 'pendente';

COMMENT ON TABLE grupo_vendedor_autorizacao IS 'Fila de aprovação de venda dos GRUPOS: o dono solicita, admin da plataforma aprova. Última linha aprovada = grupo autorizado a anunciar.';

-- grupo_vendedor_autorizacao_evento
-- Trilha de decisões da fila de grupo, append-only — o análogo de
-- usuario_vendedor_autorizacao_evento: aprovada / rejeitada / revogada /
-- reativada (revogação revertida), com quem e por quê. A linha da autorização
-- só guarda o estado atual; o card da moderação mostra esta lista.
CREATE TABLE grupo_vendedor_autorizacao_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    acao VARCHAR(20) NOT NULL
        CHECK (acao IN ('aprovada', 'rejeitada', 'revogada', 'reativada', 'documento_pedido', 'documento_enviado')),
    motivo TEXT,
    por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Documentos que a moderação pediu ao grupo antes de aprovar a venda (D136).
CREATE TABLE grupo_vendedor_documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    enviado_por UUID,
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_grupo_vendedor_documento_imagem_autorizacao
    ON grupo_vendedor_documento_imagem (autorizacao_id);

COMMENT ON TABLE grupo_vendedor_documento_imagem IS 'Documentos que a moderação pediu ao grupo antes de aprovar a venda (D136). Arquivo no bucket privado.';

CREATE INDEX idx_grupo_vendedor_autorizacao_evento_aut
    ON grupo_vendedor_autorizacao_evento (autorizacao_id, created_at);

COMMENT ON TABLE grupo_vendedor_autorizacao_evento IS 'Histórico append-only das decisões (aprovada/rejeitada/revogada/reativada) de cada grupo_vendedor_autorizacao.';

-- vendedor_contato
-- Conhecer quem vende antes de aprovar (D102, 2026-11-25): a conversa, a
-- chamada de vídeo ou a visita que a moderação fez com quem pede para vender.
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

-- usuario_cpf_correcao
-- Correção de CPF de quem vende (D106, 2026-11-27): com pedido de venda em
-- análise ou aprovado, o CPF não muda direto; passa pela moderação.
CREATE TABLE usuario_cpf_correcao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    -- O CPF que estava na conta quando o pedido foi feito.
    cpf_anterior VARCHAR(11),
    cpf_novo VARCHAR(11) NOT NULL,
    -- O que a pessoa escreveu ao pedir ("digitei errado").
    motivo TEXT,
    status VARCHAR(12) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'recusada', 'cancelada')),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decidido_por UUID,
    decidido_em TIMESTAMP(3),
    motivo_recusa TEXT
);

CREATE UNIQUE INDEX uq_usuario_cpf_correcao_pendente ON usuario_cpf_correcao (usuario_id) WHERE status = 'pendente';
CREATE INDEX idx_usuario_cpf_correcao_status ON usuario_cpf_correcao (status, created_at);

COMMENT ON TABLE usuario_cpf_correcao IS 'Correção de CPF de quem vende (D106): com pedido de venda em análise ou aprovado, o CPF não muda direto; a pessoa pede e a moderação aprova ou recusa. Um pedido pendente por conta. Apagada junto com a conta.';

-- convite_teste
-- Teste fechado (D100, 2026-11-25): com MODO_TESTE_FECHADO=true na API, só
-- pede autorização para vender quem a moderação convidou — a pessoa pelo
-- e-mail da conta, o grupo pelo próprio grupo. removido_em guarda a retirada.
CREATE TABLE convite_teste (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('pessoa', 'grupo')),
    -- Pessoa: e-mail da conta, em minúsculas.
    email VARCHAR(100),
    -- Grupo: o grupo convidado.
    grupo_id UUID,
    convidado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removido_em TIMESTAMP(3),
    removido_por UUID,
    CONSTRAINT convite_teste_alvo_check CHECK (
        (tipo = 'pessoa' AND email IS NOT NULL AND grupo_id IS NULL)
        OR (tipo = 'grupo' AND grupo_id IS NOT NULL AND email IS NULL)
    )
);

CREATE UNIQUE INDEX uq_convite_teste_email_ativo ON convite_teste (email) WHERE removido_em IS NULL AND email IS NOT NULL;
CREATE UNIQUE INDEX uq_convite_teste_grupo_ativo ON convite_teste (grupo_id) WHERE removido_em IS NULL AND grupo_id IS NOT NULL;

COMMENT ON TABLE convite_teste IS 'Teste fechado (MODO_TESTE_FECHADO): quem a moderação convidou a pedir autorização de venda — pessoa por e-mail, grupo por id. removido_em NULL = convite valendo.';

-- feirinha_confiada
-- Federação (D116, 2026-12-05): a lista de confiança. Cada linha é outra
-- instalação da Feirinha cujo catálogo público esta feirinha BUSCA de tempos
-- em tempos. Cadastrada à mão por quem tem `moderacao / gerenciar`.
-- url_site é o endereço do app de lá: todo link para anúncio e vitrine é
-- montado a partir dele, nunca vem do catálogo. ativa = FALSE é a feirinha
-- "cortada": continua na lista, não é buscada e nada dela aparece.
CREATE TABLE feirinha_confiada (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(80) NOT NULL,
    url_site VARCHAR(200) NOT NULL,
    url_catalogo VARCHAR(300) NOT NULL,
    -- Teto de anúncios aceitos desta feirinha (o que passar é ignorado).
    teto_anuncios INTEGER NOT NULL DEFAULT 200 CHECK (teto_anuncios BETWEEN 1 AND 2000),
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    cortada_em TIMESTAMP(3),
    cortada_por UUID,
    cortada_motivo VARCHAR(300),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Última tentativa, último sucesso (é ele que dá validade aos anúncios),
    -- o erro da última tentativa e quantos anúncios vieram.
    ultima_busca_em TIMESTAMP(3),
    ultimo_sucesso_em TIMESTAMP(3),
    ultimo_erro VARCHAR(300),
    ultima_contagem INTEGER,
    CONSTRAINT feirinha_confiada_url_site_key UNIQUE (url_site)
);

COMMENT ON TABLE feirinha_confiada IS 'Federação (D116): outras instalações da Feirinha cujo catálogo público esta busca. Lista de confiança manual.';

-- anuncio_federado
-- Cópia local de um anúncio do catálogo de outra feirinha. Só o que o
-- catálogo traz: nada de estoque, destaque, avaliação ou contato. A venda
-- acontece na feirinha de origem.
-- data_ordenacao = a data da origem, limitada pela primeira vez que esta
-- feirinha viu o anúncio, e nunca mais muda (a origem não "renova" a data).
-- confirmado_em = a última busca bem-sucedida em que o anúncio veio; ele só
-- aparece se veio na última busca boa da feirinha dele.
-- imagens = [{origem, url, key}]: as fotos são copiadas para o nosso acervo.
CREATE TABLE anuncio_federado (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    feirinha_id UUID NOT NULL REFERENCES feirinha_confiada(id) ON DELETE CASCADE,
    id_origem UUID NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT,
    preco_min DECIMAL(12,2),
    preco_max DECIMAL(12,2),
    unidade VARCHAR(40),
    imagens JSONB NOT NULL DEFAULT '[]',
    etiquetas JSONB NOT NULL DEFAULT '[]',
    vendedor_tipo VARCHAR(10) NOT NULL CHECK (vendedor_tipo IN ('pessoa', 'grupo')),
    vendedor_nome VARCHAR(120) NOT NULL,
    vendedor_slug VARCHAR(80),
    entrega JSONB NOT NULL DEFAULT '{}',
    criado_em_origem TIMESTAMP(3) NOT NULL,
    visto_primeiro_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_ordenacao TIMESTAMP(3) NOT NULL,
    confirmado_em TIMESTAMP(3) NOT NULL,
    -- Moderação daqui: esconder este anúncio de fora.
    oculto_em TIMESTAMP(3),
    oculto_por UUID,
    oculto_motivo VARCHAR(300),
    CONSTRAINT anuncio_federado_origem_key UNIQUE (feirinha_id, id_origem)
);

CREATE INDEX idx_anuncio_federado_feirinha_confirmado ON anuncio_federado (feirinha_id, confirmado_em);

COMMENT ON TABLE anuncio_federado IS 'Federação (D116): cópia local dos anúncios do catálogo de uma feirinha da lista de confiança. A venda fica na origem.';

-- vendedor_documento_imagem
-- Documentos (imagens) anexados a uma solicitação de aprovação de vendedor —
-- mesmo pipeline de upload (`imagem`) e mesmo shape da documento_imagem da
-- fila de sementes, em tabela própria para não tocar o FK daquela fila.
-- LGPD (minimização): revisar e apagar os documentos após a decisão; o
-- veredito (status + reviewed_by + reviewed_at) é o que fica.
CREATE TABLE vendedor_documento_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    autorizacao_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    descricao VARCHAR(255),
    uploaded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_vendedor_documento_imagem_autorizacao
    ON vendedor_documento_imagem (autorizacao_id);

COMMENT ON TABLE vendedor_documento_imagem IS 'Documentos anexados a uma solicitação de aprovação de vendedor (CPF, comprovantes etc.).';

-- denuncia — generic moderation report against any moderatable target. Replaces
-- the old denuncia_produto + denuncia_usuario. Exactly one target FK is set
-- (exclusive arc): produto / usuario / atividade. There is NO inline denounced/allowed column on those
-- tables anymore — a target is "denounced" while it has a denúncia row with
-- status pendente|procedente (derived in the services).
CREATE TABLE denuncia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID,
    usuario_id UUID,
    atividade_id UUID,
    -- D180: denúncia contra um grupo que vende.
    grupo_id UUID,
    denunciante_id UUID NOT NULL,
    -- Pedido de onde a denúncia saiu (D56): o vendedor denuncia o comprador a
    -- partir de um comprovante que não confere, e a moderação abre o pedido
    -- e os comprovantes direto da fila. Não é alvo (o arco exclusivo acima
    -- continua valendo); é contexto. SET NULL se o pedido sumir.
    compra_id UUID,
    motivo VARCHAR(40) NOT NULL
        CHECK (motivo IN ('ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro')),
    detalhe TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'procedente', 'improcedente')),
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    -- O que a moderação fez ao decidir — e o service EXECUTA (não é só rótulo):
    --   remover_produto   → produto_venda.ativo = FALSE + aviso ao vendedor
    --   avisar_vendedor   → notificação ao vendedor
    --   suspender_usuario → usuario.banned = TRUE (UsuarioSuspensaoService)
    --   avisar_usuario    → notificação ao denunciado
    --   nenhuma           → improcedente
    action_taken VARCHAR(40),
    -- Motivo/observação da decisão (obrigatório ao revisar) — vira o corpo
    -- da notificação a quem foi afetado e fica no histórico da moderação.
    review_nota TEXT,
    -- Exactly one target FK must be set (exclusive arc).
    CONSTRAINT denuncia_alvo_unico CHECK (
        (produto_id IS NOT NULL)::int
      + (usuario_id IS NOT NULL)::int
      + (atividade_id IS NOT NULL)::int
      + (grupo_id IS NOT NULL)::int = 1
    )
);

CREATE INDEX idx_denuncia_status ON denuncia (status, created_at);
-- Per-target-type indexes back the "is this target denounced?" derivation.
CREATE INDEX idx_denuncia_produto       ON denuncia (produto_id, status)            WHERE produto_id IS NOT NULL;
CREATE INDEX idx_denuncia_usuario       ON denuncia (usuario_id, status)            WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_denuncia_atividade     ON denuncia (atividade_id, status)          WHERE atividade_id IS NOT NULL;
CREATE INDEX idx_denuncia_grupo         ON denuncia (grupo_id, status)              WHERE grupo_id IS NOT NULL;
CREATE INDEX idx_denuncia_compra        ON denuncia (compra_id)                     WHERE compra_id IS NOT NULL;
-- One denúncia per (target, denunciante) — re-reporting the same target hits these.
CREATE UNIQUE INDEX uq_denuncia_produto_user       ON denuncia (produto_id, denunciante_id)            WHERE produto_id IS NOT NULL;
-- Conta e grupo (D180): a trava vale só enquanto a anterior espera decisão.
CREATE UNIQUE INDEX uq_denuncia_usuario_user       ON denuncia (usuario_id, denunciante_id)            WHERE usuario_id IS NOT NULL AND status = 'pendente';
CREATE UNIQUE INDEX uq_denuncia_grupo_user         ON denuncia (grupo_id, denunciante_id)              WHERE grupo_id IS NOT NULL AND status = 'pendente';
CREATE UNIQUE INDEX uq_denuncia_atividade_user     ON denuncia (atividade_id, denunciante_id)          WHERE atividade_id IS NOT NULL;

COMMENT ON TABLE denuncia IS 'Generic moderation reports. Exactly one target FK set; per-entity denounced state derives from rows with status pendente|procedente.';

-- Visibility: 'private' (só o dono/grupo da lente) | 'public' (todos).
-- Moderation state ("denounced") is derived from the `denuncia` table.
--
-- atividade — UMA entidade para plantio, colheita e fabricação (ex-processamento).
-- As três tabelas antigas eram ~80 % iguais; aqui `tipo` diz qual é e os poucos
-- campos por tipo são nullable (quantidade/unidade na colheita, subtipo/lote/
-- taxa_germinacao na fabricação, localizacao_id no plantio). O encadeamento
-- origem → derivada (origem_id) saiu em 2026-10-16. Privacidade por padrão
-- (LGPD): visibility 'private', mudanças auditadas em atividade_public.
-- Horas trabalhadas NÃO ficam aqui — vivem em trabalho_registro.atividade_id.
CREATE TABLE atividade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Tipo ÚNICO desde 2026-10-11 (D60): 'producao'. Os antigos plantio /
    -- colheita / fabricacao foram migrados.
    tipo VARCHAR(20) NOT NULL
        CHECK (tipo IN ('producao')),
    -- Rótulo livre (secagem, extracao, fermentacao, …), opcional.
    subtipo VARCHAR(30),
    grupo_id UUID,
    produto_artesanal_id UUID,
    localizacao_id UUID,
    data DATE,
    quantidade DECIMAL(14,4),
    unidade_id UUID,
    lote VARCHAR(120),
    taxa_germinacao DECIMAL(5,2),
    realizado_por UUID,
    responsavel_pessoa_id UUID,
    descricao TEXT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public')),
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE atividade IS 'Produção (tipo único desde D60): uma entidade só; subtipo é rótulo livre.';
COMMENT ON COLUMN atividade.subtipo IS 'Rótulo livre da fabricação (ex-processamento.tipo): secagem, extracao, fermentacao…';

CREATE TABLE atividade_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atividade_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE atividade_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atividade_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    data_da_imagem DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

CREATE TABLE atividade_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atividade_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    data_do_comentario DATE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- One row per visibility change. Lets us reconstruct who set what visibility
-- and when. Same shape as produto_artesanal_public. Table name kept for continuity
-- but the column is now `visibility` (string), not `public` (boolean).

-- atividade_avulsa (categoria do ledger de Minhas finanças, com vida própria)
-- Antes a "atividade avulsa" era só uma string (`atividade_financeira.categoria`)
-- que nascia no primeiro lançamento — categoria sem lançamento não existia no
-- banco, renomear reescrevia todos os lançamentos e fotos ficavam pendentes no
-- cliente. Agora é entidade: nasce no "+ atividade econômica", pode estar vazia,
-- renomeia num UPDATE só e carrega as próprias fotos (atividade_avulsa_imagem).
-- Escopo segue a partição do ledger: pessoal (created_by, grupo_id NULL) ou o
-- ledger compartilhado do grupo (grupo_id).
CREATE TABLE atividade_avulsa (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(255) NOT NULL,
    grupo_id UUID,
    created_by UUID NOT NULL,
    responsavel_pessoa_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE atividade_avulsa IS 'Ledger category ("atividade avulsa") of Minhas finanças — owns its name and photos; lançamentos point at it via atividade_financeira.atividade_avulsa_id.';
COMMENT ON COLUMN atividade_avulsa.grupo_id IS 'Lens: set when the category belongs to a grupo''s shared ledger; NULL = personal ledger of created_by.';

-- Nome único (case-insensitive) por dono do ledger, só entre vivas — o
-- find-or-create do service não duplica categoria ao digitar de novo.
CREATE UNIQUE INDEX uq_atividade_avulsa_nome_pessoal ON atividade_avulsa (created_by, lower(nome)) WHERE grupo_id IS NULL AND NOT deleted;
CREATE UNIQUE INDEX uq_atividade_avulsa_nome_grupo   ON atividade_avulsa (grupo_id, lower(nome))   WHERE grupo_id IS NOT NULL AND NOT deleted;
CREATE INDEX idx_atividade_avulsa_created_by ON atividade_avulsa (created_by);
CREATE INDEX idx_atividade_avulsa_grupo_id   ON atividade_avulsa (grupo_id) WHERE grupo_id IS NOT NULL;

-- atividade_avulsa_imagem (fotos da categoria — espelha atividade_financeira_imagem)
CREATE TABLE atividade_avulsa_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atividade_avulsa_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);
CREATE INDEX idx_atividade_avulsa_imagem_avulsa_id ON atividade_avulsa_imagem (atividade_avulsa_id);

-- atividade_financeira (ledger unificado de lançamentos financeiros)
-- UMA tabela para todo movimento de dinheiro registrado à mão. Consolida a
-- antiga `gasto` (despesas de produção presas a uma atividade — ver
-- migracao_ledger_unificado.sql) com os lançamentos manuais da tela Minhas
-- finanças. O que distingue as formas (service-enforced):
--   gasto de produção : atividade_id set, e NENHUM de
--                       produto_artesanal_id / atividade_avulsa_id;
--   lançamento manual : produto_artesanal_id OU produto_venda_id (drawer do card) OU
--                       atividade_avulsa_id (categoria do ledger); atividade_id
--                       aqui é só o vínculo opcional "conta para este processo".
CREATE TABLE atividade_financeira (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(10) NOT NULL,
    nome VARCHAR(255) NOT NULL,
    processo_rotulo VARCHAR(255),
    valor DECIMAL(14,4) NOT NULL,
    quantidade DECIMAL(14,4),
    valor_unitario DECIMAL(14,4),
    descricao TEXT,
    data_atividade DATE,
    produto_artesanal_id UUID,
    atividade_avulsa_id UUID,
    atividade_id UUID,
    grupo_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    -- De quem é o lançamento (pessoa do grupo); NULL = do grupo. Distinto de
    -- created_by, que segue sendo o humano que digitou (D42).
    responsavel_pessoa_id UUID,
    deleted_by UUID,
    deleted_at TIMESTAMP(3),
    -- D67 (2026-10-16): lançamento manual feito no card do ANÚNCIO (o card
    -- padrão de Finanças). Exclusivo com produto_artesanal_id.
    produto_venda_id UUID,
    CONSTRAINT chk_atividade_financeira_tipo CHECK (tipo IN ('gasto', 'ganho'))
);

COMMENT ON TABLE atividade_financeira IS 'Unified ledger rows: manual finance entries (Minhas finanças) and production expenses (formerly the gasto table).';
COMMENT ON COLUMN atividade_financeira.tipo IS 'gasto (expense) or ganho (income). Production-expense rows are always gasto.';
COMMENT ON COLUMN atividade_financeira.processo_rotulo IS 'Free-text sub-group ("processamento") label inside an atividade avulsa — display-only.';
COMMENT ON COLUMN atividade_financeira.quantidade IS 'Venda manual: units sold. Set together with valor_unitario (valor = quantidade × valor_unitario); NULL on plain gasto/ganho entries.';
COMMENT ON COLUMN atividade_financeira.valor_unitario IS 'Venda manual: unit price. See quantidade.';
COMMENT ON COLUMN atividade_financeira.descricao IS 'Free-text detail (production-expense rows; formerly gasto.descricao).';
COMMENT ON COLUMN atividade_financeira.data_atividade IS 'Optional date the entry refers to (separate from when it was recorded). Formerly gasto.data_gasto on production rows.';
COMMENT ON COLUMN atividade_financeira.produto_artesanal_id IS 'Optional produto-artesanal attribution — set when the entry was added from a produto artesanal row; NULL otherwise. Exclusive with produto_venda_id.';
COMMENT ON COLUMN atividade_financeira.atividade_avulsa_id IS 'Ledger category (atividade avulsa) this manual entry belongs to; NULL on species/produto-attached and production rows.';
COMMENT ON COLUMN atividade_financeira.atividade_id IS 'Production rows: the atividade the expense hangs on. Manual rows: optional link "counts toward this processo".';
COMMENT ON COLUMN atividade_financeira.produto_venda_id IS 'Lançamento manual feito no card do anúncio (D67); exclusivo com produto_artesanal_id. SET NULL ao apagar o anúncio.';
COMMENT ON COLUMN atividade_financeira.grupo_id IS 'Lens: set when the lançamento was written while acting as a grupo — it belongs to the grupo''s shared ledger; created_by still names the human (audit trail).';

CREATE INDEX idx_atividade_financeira_created_by ON atividade_financeira (created_by);
CREATE INDEX idx_atividade_financeira_grupo_id ON atividade_financeira (grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_produto_artesanal_id ON atividade_financeira (produto_artesanal_id) WHERE produto_artesanal_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_atividade_avulsa_id ON atividade_financeira (atividade_avulsa_id) WHERE atividade_avulsa_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_atividade_id ON atividade_financeira (atividade_id) WHERE atividade_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_produto_venda_id ON atividade_financeira (produto_venda_id) WHERE produto_venda_id IS NOT NULL;

-- Horas trabalhadas num produto ("+ hr trabalhada" no card de Minhas finanças).
-- Só tempo, sem dinheiro: o painel deriva "quanto rende a hora" como
-- (ganhos − gastos do produto no período) ÷ horas registradas. Nunca entra
-- em total_geral/total_earned.
CREATE TABLE trabalho_registro (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    horas DECIMAL(10,2) NOT NULL,
    nota VARCHAR(255),
    data_trabalho DATE,
    produto_artesanal_id UUID,
    -- Opcional: a atividade (plantio/colheita/fabricação) em que as horas foram
    -- gastas. produto/anúncio continuam obrigatórios (arco) para o R$/h por produto.
    atividade_id UUID,
    grupo_id UUID,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- 2026-10-23: o anúncio é alvo também — o card de Finanças é o anúncio (D67),
    -- e as horas do membro na lente do grupo pendem dele. (Por último: a migração
    -- adicionou a coluna no fim; o check de schema compara a ordem.)
    produto_venda_id UUID,
    -- 2026-10-23: horário do trabalho (opcional, os dois juntos), em minutos
    -- desde a meia-noite — sem fuso. horas = (fim − início) ÷ 60.
    hora_inicio_min SMALLINT,
    hora_fim_min SMALLINT,
    CONSTRAINT chk_trabalho_registro_horas CHECK (horas > 0),
    CONSTRAINT chk_trabalho_registro_intervalo CHECK (
        (hora_inicio_min IS NULL AND hora_fim_min IS NULL)
        OR (hora_inicio_min BETWEEN 0 AND 1439 AND hora_fim_min BETWEEN 1 AND 1440 AND hora_fim_min > hora_inicio_min)
    ),
    -- Alvo: produto artesanal OU anúncio (um só); com atividade_id o registro
    -- pode vir sem nenhum dos dois (dado antigo).
    CONSTRAINT chk_trabalho_registro_alvo CHECK (
        (CASE WHEN produto_artesanal_id IS NOT NULL THEN 1 ELSE 0 END
         + CASE WHEN produto_venda_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
        AND (produto_artesanal_id IS NOT NULL OR produto_venda_id IS NOT NULL OR atividade_id IS NOT NULL)
    )
);

COMMENT ON TABLE trabalho_registro IS 'Hours of own work logged on a produto artesanal or anúncio from Minhas finanças ("+ hr trabalhada"). Time only, no money: the finance panel derives R$/h as (earned − spent) ÷ hours. Never part of the ledger totals.';
COMMENT ON COLUMN trabalho_registro.horas IS 'Hours worked (> 0, half-hour steps in the UI).';
COMMENT ON COLUMN trabalho_registro.nota IS 'Optional free-text note ("capina", "embalar").';
COMMENT ON COLUMN trabalho_registro.data_trabalho IS 'Optional date the work happened (period filter falls back to created_at).';
COMMENT ON COLUMN trabalho_registro.produto_artesanal_id IS 'Target produto artesanal (personal ledger only — produtos artesanais have no grupo axis).';
COMMENT ON COLUMN trabalho_registro.grupo_id IS 'Lens: set when logged while acting as a grupo — belongs to the grupo''s ledger; created_by still names the human.';
COMMENT ON COLUMN trabalho_registro.produto_venda_id IS 'Target anúncio (2026-10-23): the Finanças card is the anúncio (D67); under the grupo lens these are the MEMBER''s own hours (created_by) on the grupo''s anúncio — the "Minhas finanças" face derives R$/h from their quinhão.';

CREATE INDEX idx_trabalho_registro_created_by ON trabalho_registro (created_by);
CREATE INDEX idx_trabalho_registro_grupo_id ON trabalho_registro (grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX idx_trabalho_registro_produto_artesanal_id ON trabalho_registro (produto_artesanal_id) WHERE produto_artesanal_id IS NOT NULL;
CREATE INDEX idx_trabalho_registro_produto_venda_id ON trabalho_registro (produto_venda_id) WHERE produto_venda_id IS NOT NULL;
COMMENT ON COLUMN trabalho_registro.hora_inicio_min IS 'Start of the work, minutes since midnight (0..1439); NULL when only the duration was given. Paired with hora_fim_min.';
COMMENT ON COLUMN trabalho_registro.hora_fim_min IS 'End of the work, minutes since midnight (1..1440, > start); horas = (fim − início) ÷ 60.';

-- 2026-10-23: histórico do card — o "i" de cada card de produção e de Finanças.
-- Card = entidade (anúncio, produto artesanal, espécie num ledger, atividade
-- avulsa); particionado como o ledger (grupo XOR usuário); `area` esconde os
-- eventos com valores de quem não vê o financeiro do grupo.
CREATE TABLE card_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entidade_tipo VARCHAR(20) NOT NULL,
    entidade_id UUID NOT NULL,
    grupo_id UUID,
    usuario_id UUID,
    area VARCHAR(12) NOT NULL,
    acao VARCHAR(40) NOT NULL,
    descricao VARCHAR(500) NOT NULL,
    registrado_por UUID,
    registrado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_card_historico_tipo CHECK (entidade_tipo IN ('anuncio', 'produto_artesanal', 'atividade_avulsa')),
    CONSTRAINT chk_card_historico_area CHECK (area IN ('producao', 'financeiro')),
    CONSTRAINT chk_card_historico_ledger CHECK ((grupo_id IS NULL) <> (usuario_id IS NULL)),
    CONSTRAINT fk_card_historico_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_card_historico_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_card_historico_registrado_por FOREIGN KEY (registrado_por) REFERENCES usuario(id) ON DELETE SET NULL
);
CREATE INDEX idx_card_historico_entidade ON card_historico (entidade_tipo, entidade_id, registrado_em DESC);
COMMENT ON TABLE card_historico IS 'Edit history behind the "i" on each production / Finanças card: what changed, who, when. Partitioned like the ledger (grupo_id XOR usuario_id); area hides money events from members without financeiro access.';
COMMENT ON COLUMN card_historico.descricao IS 'Human-readable pt-BR line shown as is ("Gasto “Soda” editado: valor R$ 12,00 → R$ 15,00").';

-- =============================================================================
-- PRODUTO ARTESANAL — handmade/processed products. Same core+history+image
-- pattern the old planta_ou_semente had (removed 2026-11-05), NOT linked to a species and with no
-- plantio/colheita stages — only fabricações (atividade) hang off it.
-- =============================================================================
CREATE TABLE produto_artesanal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Lente: NULL = produto pessoal; preenchido = produto do grupo (gerido
    -- coletivamente por quem tem producao/gerenciar). Um produto pessoal pode
    -- ser compartilhado com um grupo depois de criado (move o ledger junto).
    grupo_id UUID,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public')),
    created_by UUID NOT NULL,
    -- De quem é (pessoa do grupo); NULL = do grupo. Distinto de created_by (D42).
    responsavel_pessoa_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP(3),
    deleted_by UUID
);

COMMENT ON TABLE produto_artesanal IS 'A produção: produtos (o que a pessoa cultiva ou fabrica) — as atividades (produções) penduram aqui. Desde 2026-11-05 é a única entidade de produção (planta_ou_semente saiu).';

-- Etiquetas no produto (2026-10-26): o card de Finanças etiqueta o produto; a
-- linha mostra a união com as etiquetas dos anúncios ligados a ele.

CREATE TABLE produto_artesanal_tag (
    produto_artesanal_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (produto_artesanal_id, tag_id),
    CONSTRAINT fk_produto_artesanal_tag_produto FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_artesanal_tag_tag FOREIGN KEY (tag_id) REFERENCES produto_tag(id) ON DELETE CASCADE,
    CONSTRAINT fk_produto_artesanal_tag_created_by FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE
);
CREATE INDEX produto_artesanal_tag_tag_id_idx ON produto_artesanal_tag (tag_id);
COMMENT ON COLUMN produto_artesanal.deleted_at IS 'Soft-delete marker — when set, the card is hidden but recoverable; NULL = active.';
COMMENT ON COLUMN produto_artesanal.grupo_id IS 'Lente: NULL = pessoal; grupo dono quando compartilhado/criado sob a lente.';

-- produto_artesanal_public (visibility-change history)
CREATE TABLE produto_artesanal_public (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    visibility VARCHAR(20) NOT NULL
        CHECK (visibility IN ('private', 'public')),
    public_by UUID NOT NULL,
    public_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_public IS 'History of visibility changes for artisanal products';

-- produto_artesanal_nome (names/titles, append-only history)
CREATE TABLE produto_artesanal_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    nome VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_nome IS 'Names/titles for artisanal products';

-- produto_artesanal_descricao (descriptions, append-only history)
CREATE TABLE produto_artesanal_descricao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    descricao TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE produto_artesanal_descricao IS 'Descriptions for artisanal products';

-- produto_artesanal_imagem (product images)
CREATE TABLE produto_artesanal_imagem (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_artesanal_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

COMMENT ON TABLE produto_artesanal_imagem IS 'Images associated with artisanal products';

-- compra (orders/purchases)
CREATE TABLE compra (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_comprador_id UUID NOT NULL,
    -- grupo_comprador_id: compra EM NOME do grupo (ver comprador_documento
    -- abaixo). NULL = compra pessoal.
    grupo_comprador_id UUID,
    usuario_vendedor_id UUID,
    grupo_vendedor_id UUID,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    endereco_id UUID,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    payment_method VARCHAR(50),
    total_amount DECIMAL(14,4),
    paid_at TIMESTAMP(3),
    -- Frete escolhido no checkout: 'local' (entrega pelo vendedor, taxa fixa
    -- dele) ou 'correios' (cotação PAC/SEDEX ou estimativa). O valor entra em
    -- total_amount mas fica FORA da base de comissão — 100% do produtor.
    frete_metodo VARCHAR(20),
    frete_valor DECIMAL(14,2),
    frete_servico VARCHAR(30),
    frete_prazo_dias INTEGER,
    -- Código de rastreio dos Correios, informado por quem posta ao dar baixa
    -- (método correios, onde 'entregar' = postado) — obrigatório na baixa,
    -- junto com o valor pago e o recibo. NULL nos outros métodos.
    frete_rastreio VARCHAR(30),
    -- Quanto o vendedor pagou nos Correios ao postar (método correios),
    -- informado na baixa da entrega. Card de Frete do Gastos — fora dos
    -- totais de produção/produto.
    frete_custo_real DECIMAL(14,2),
    -- Venda de GRUPO pelos Correios: quem pagou a postagem no balcão —
    -- 'membro' (do próprio bolso: pendência de reembolso em Repasses do
    -- grupo, papel 'entrega') ou 'grupo' (dinheiro do grupo). Perguntado na
    -- baixa; NULL em venda pessoal e nos outros métodos.
    frete_custo_pago_por VARCHAR(6) CHECK (frete_custo_pago_por IN ('grupo', 'membro')),
    -- Recibo da postagem nos Correios (imagem PRIVADA, pasta 'comprovantes'),
    -- anexado por quem postou junto com o valor pago — ou depois, pelo
    -- Histórico de entregas. Um por pedido (reenviar substitui). Servido só
    -- pelo proxy autenticado; FK abaixo (SET NULL), sem relação no Prisma.
    frete_comprovante_imagem_id UUID,
    frete_comprovante_em TIMESTAMP(3),
    -- Melhor Envio (migracao_2026-11-29_melhor_envio.sql). servico_id = o
    -- serviço cotado no checkout (NULL = estimativa/balcão); frete_coleta = o
    -- serviço busca no endereço de quem vende (dito pelo Melhor Envio na
    -- cotação); ordem/protocolo/status/etiqueta_em = a etiqueta comprada pelo
    -- pedido (NULL enquanto não houver etiqueta, e de novo após cancelar).
    frete_me_servico_id INTEGER,
    -- O frete foi COTADO com seguro (migracao_2026-12-07_despacho_seguro.sql)?
    -- A etiqueta sai igual à cotação. NULL = sem despacho ou pedido anterior.
    frete_seguro BOOLEAN,
    frete_coleta BOOLEAN,
    frete_me_ordem_id UUID,
    frete_me_protocolo VARCHAR(40),
    frete_me_status VARCHAR(20),
    frete_me_etiqueta_em TIMESTAMP(3),
    -- Delivery por distância e motoboy (migracao_2026-11-30_motoboy.sql).
    -- frete_distancia_km = km de rota medidos no checkout (NULL = taxa fixa ou
    -- mapa fora do ar). frete_motoboy_nonce = sorteado ao chamar o motoboy; o
    -- link da corrida é um HMAC dele (NULL = ninguém chamado). nome/whatsapp/
    -- aceito_em = o motoboy que aceitou (NULL = aguardando aceite).
    frete_distancia_km DECIMAL(7,2),
    frete_motoboy_nonce VARCHAR(32),
    frete_motoboy_chamado_em TIMESTAMP(3),
    -- Quanto quem vende ofereceu pela corrida (padrão: a taxa cobrada).
    frete_motoboy_valor DECIMAL(10,2),
    frete_motoboy_nome VARCHAR(80),
    frete_motoboy_whatsapp VARCHAR(20),
    frete_motoboy_aceito_em TIMESTAMP(3),
    -- Quando o motoboy que aceitou avisou que entregou
    -- (migracao_2026-12-11_motoboy_avisou_entrega.sql). O aviso não dá a
    -- baixa: quem vende confere e registra a entrega. NULL = não avisou.
    frete_motoboy_avisou_em TIMESTAMP(3),
    -- A conta do entregador que pediu a corrida
    -- (migracao_2026-12-11_motoboy_conta.sql). Desde a D125 só pede quem tem
    -- conta com identidade aprovada.
    frete_motoboy_usuario_id UUID,
    -- Quando o entregador pediu a corrida
    -- (migracao_2026-12-11_motoboy_identificado.sql, D125). aceito_em passa a
    -- ser o instante em que quem vende confirmou; só então os endereços abrem.
    frete_motoboy_pedido_em TIMESTAMP(3),
    -- Reembolso por fora (modo manual): comprovante do vendedor + confirmação
    -- do comprador (ver compraService.anexarComprovanteReembolso).
    reembolso_comprovante_imagem_id UUID,
    reembolso_comprovante_em TIMESTAMP(3),
    reembolso_confirmado_em TIMESTAMP(3),
    -- Contestação ("não recebi") — flag sobre 'reembolsado', não status novo.
    -- Reenviar o comprovante zera; confirmar encerra. E2E = identificador
    -- Pix informado pelo vendedor (único entre compras, índice abaixo).
    reembolso_contestado_em TIMESTAMP(3),
    reembolso_contestado_nota VARCHAR(500),
    reembolso_e2e_id VARCHAR(32),
    reembolso_encerrado_auto BOOLEAN NOT NULL DEFAULT FALSE,
    -- Nota fiscal do pedido. Snapshot do EMITENTE esperado no checkout
    -- (perfil fiscal, documento e UF do grupo em venda grupo-branded, senão
    -- do produtor) — o que vale é o perfil DA VENDA, não o de hoje. A nota é
    -- emitida fora do site; aqui fica a chave de acesso (44 dígitos) e/ou o
    -- PDF/foto no bucket PRIVADO (proxy /auth/compras/:id/nota-fiscal/arquivo).
    -- nota_fiscal_solicitada_em = o comprador pediu (direito dele; torna a
    -- nota obrigatória para MEI/produtor antes de 'entregue').
    vendedor_perfil_fiscal VARCHAR(24),
    vendedor_documento VARCHAR(18),
    vendedor_uf CHAR(2),
    nota_fiscal_chave CHAR(44),
    nota_fiscal_modelo CHAR(2),
    nota_fiscal_imagem_id UUID,
    nota_fiscal_anexada_em TIMESTAMP(3),
    nota_fiscal_anexada_por UUID,
    nota_fiscal_solicitada_em TIMESTAMP(3),
    -- Compra em nome do GRUPO (comprador CNPJ): usuario_comprador_id continua
    -- sendo a PESSOA que clicou; grupo_comprador_id é o CNPJ em nome de quem.
    -- Exige grant compras/gerenciar no grupo e CNPJ cadastrado; snapshot do
    -- destinatário da nota aqui. Compras do grupo só aparecem sob a lente.
    comprador_documento VARCHAR(18),
    comprador_razao_social VARCHAR(120),
    -- Quando o repasse ao vendedor/grupo é liberado. Estampada na CONFIRMAÇÃO
    -- DE ENTREGA: pedido só de perecíveis → imediato (CDC art. 49 não alcança
    -- perecíveis); qualquer item não perecível → entrega + 7 dias corridos
    -- (janela de arrependimento — o prazo conta do RECEBIMENTO).
    -- NULL = ainda não entregue, o relógio nem começou.
    liberacao_prevista TIMESTAMP(3),
    -- Soma reembolsada em devoluções PARCIAIS (2026-11-24): o pedido segue
    -- 'entregue' e só os itens de compra_devolucao_item voltaram. NULL =
    -- nenhuma. Pedido devolvido inteiro fecha em 'reembolsado', como antes.
    devolvido_valor DECIMAL(14,2)
);

COMMENT ON COLUMN compra.devolvido_valor IS 'Soma reembolsada em devoluções parciais (pedido segue entregue). NULL = nenhuma.';

COMMENT ON TABLE compra IS 'Customer orders. Current state is `status` (denormalized cache); the full who/when transition history — including reverts — lives in compra_status_evento.';
COMMENT ON COLUMN compra.status IS 'Current order status (cache of the latest compra_status_evento): pending, pago, separado, conferido, entregue, devolucao_solicitada (arrependimento CDC art. 49 em análise), cancelado, reembolsado.';
COMMENT ON COLUMN compra.reembolso_contestado_em IS 'Comprador contestou ("não recebi o reembolso"). Zerado se o comprovante for reenviado ou ao confirmar.';
COMMENT ON COLUMN compra.reembolso_contestado_nota IS 'Nota do comprador na contestação.';
COMMENT ON COLUMN compra.reembolso_e2e_id IS 'Identificador Pix (E2E) da transferência do reembolso, informado pelo vendedor. Único entre compras.';
COMMENT ON COLUMN compra.reembolso_encerrado_auto IS 'Confirmação estampada pela varredura: comprador não contestou no prazo.';

-- compra_status_evento (append-only audit log of every status transition).
-- Source of truth for the order workflow history: each forward step, payment,
-- cancellation, refund AND revert appends one immutable row, so undoing a step
-- is recorded rather than erasing it. `compra.status` mirrors the latest row.
CREATE TABLE compra_status_evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    de_status VARCHAR(50),                 -- NULL on the 'criar' (creation) event
    para_status VARCHAR(50) NOT NULL,
    acao VARCHAR(20) NOT NULL,             -- criar|pagar|separar|conferir|entregar|tentativa_entrega|reverter|cancelar|reembolsar|solicitar_devolucao|aceitar_devolucao|recusar_devolucao
    ator_id UUID,                          -- usuario who triggered it; NULL = PIX webhook/system
    ator_grupo_id UUID,                    -- "por Fulano, pelo grupo X": grupo comprador quando a ação é do lado comprador de uma compra em nome do grupo; FK SET NULL abaixo
    nota TEXT,
    imagem_id UUID,                        -- optional photo evidence (e.g. acao='conferir'); FK added below
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_compra_status_evento_compra ON compra_status_evento (compra_id, criado_em);

COMMENT ON TABLE compra_status_evento IS 'Append-only history of compra status transitions (forward, revert, cancel, refund). Source of truth for the order audit timeline; compra.status is the cache.';

-- compra_produto (order line items — one row per cart line, per variant)
-- post_id is the produto_venda (listing) snapshot at purchase time;
-- produto_unidade_tipo_id is the variant the buyer actually purchased.
-- quantidade is the number of packs in this line. The N specific
-- produto_unidade rows that fulfill the line link back via
-- produto_unidade.compra_produto_id (so the per-pack identity is recoverable
-- — useful for refund-individual-pack flows or sementes-crioulas lot tracing).
-- preco_unitario_snapshot is now per pack (not per base unit), matching
-- the new pricing model on produto_preco_unitario.
-- quantidade_por_unidade_snapshot preserves the granularity at purchase
-- time even if the seller later changes the tipo (e.g. reshapes 200 g packs
-- to 250 g packs).
CREATE TABLE compra_produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    post_id UUID NOT NULL,                 -- produto_venda.id (the listing)
    produto_unidade_tipo_id UUID NOT NULL, -- the variant transacted on
    quantidade INTEGER NOT NULL,           -- packs of this variant
    preco_unitario_snapshot DECIMAL(14,4) NOT NULL,
    quantidade_por_unidade_snapshot DECIMAL(14,4) NOT NULL,
    titulo_snapshot VARCHAR(255),
    descricao_snapshot TEXT,
    unidade_snapshot VARCHAR(50),
    rotulo_snapshot VARCHAR(120),
    nao_entregue BOOLEAN NOT NULL DEFAULT FALSE,
    nao_entregue_informado_por UUID,
    nao_entregue_informado_at TIMESTAMP(3),
    nao_entregue_note TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE compra_produto IS 'Order line item — one row per (compra, variant) tuple. The specific packs fulfilling the line are produto_unidade rows with compra_produto_id=this.id.';
COMMENT ON COLUMN compra_produto.preco_unitario_snapshot IS 'Price per pack at time of purchase (NOT per base unit).';
COMMENT ON COLUMN compra_produto.quantidade_por_unidade_snapshot IS 'Granularity of the variant at purchase time (e.g. 0.2 for a 200 g pack).';
COMMENT ON COLUMN compra_produto.titulo_snapshot IS 'Listing title at time of purchase';
COMMENT ON COLUMN compra_produto.descricao_snapshot IS 'Listing description at time of purchase';
COMMENT ON COLUMN compra_produto.unidade_snapshot IS 'Base unit at time of purchase (kg, unidade, maço, etc.)';
COMMENT ON COLUMN compra_produto.rotulo_snapshot IS 'Variant label at time of purchase (e.g. "Cesto duplo"); NULL when the variant had no label.';
COMMENT ON COLUMN compra_produto.nao_entregue IS 'Flag indicating item was not delivered';
COMMENT ON COLUMN compra_produto.nao_entregue_informado_por IS 'User who reported the item as not delivered';
COMMENT ON COLUMN compra_produto.nao_entregue_informado_at IS 'When the non-delivery was reported';
COMMENT ON COLUMN compra_produto.nao_entregue_note IS 'Notes or reason why the item was not delivered';

-- compra_produto_imagem_snapshot (product images at time of purchase)
CREATE TABLE compra_produto_imagem_snapshot (
    compra_produto_id UUID NOT NULL,
    produto_imagem_id UUID NOT NULL,
    PRIMARY KEY (compra_produto_id, produto_imagem_id)
);

COMMENT ON TABLE compra_produto_imagem_snapshot IS 'Snapshot of product images at time of purchase';

-- pagamento_pix (PIX payments with webhook support)
CREATE TABLE pagamento_pix (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL UNIQUE,
    pix_key VARCHAR(255),
    pix_key_type VARCHAR(20),
    qr_code_text TEXT,
    qr_code_image_url VARCHAR(500),
    txid VARCHAR(100) UNIQUE,
    end_to_end_id VARCHAR(100),
    pix_amount DECIMAL(14,4) NOT NULL,
    pix_status VARCHAR(50) DEFAULT 'pending',
    expires_at TIMESTAMP(3),
    paid_at TIMESTAMP(3),
    seller_amount DECIMAL(14,4),
    splits JSONB,
    -- Sempre 'manual' (2026-10-12: a integração com PSP saiu — a plataforma
    -- não intermedeia o dinheiro): a divisão em `splits` é informativa.
    split_mode VARCHAR(10),
    last_webhook_type VARCHAR(50),
    last_webhook_payload JSONB,
    last_webhook_at TIMESTAMP(3),
    webhook_count INTEGER DEFAULT 0,
    -- Comprovante do Pix anexado pelo comprador (modo PAGAMENTO_MANUAL).
    -- FK para imagem sem relação Prisma (padrão repasse.*), SET NULL abaixo.
    comprovante_imagem_id UUID,
    comprovante_enviado_em TIMESTAMP(3),
    -- D123 (2026-12-09): cobrança criada na API Pix do banco do grupo
    -- (PIX_BANCO_*). NULL = Pix estático.
    cobranca_banco VARCHAR(20),
    cobranca_banco_encerrada_em TIMESTAMP(3),
    -- 2026-12-22 (migracao_2026-12-22_tarifa_do_banco.sql): tarifa ESTIMADA que o
    -- banco cobrou por este Pix (valor × PIX_BANCO_<n>_TARIFA_PERCENTUAL do dia).
    tarifa_banco NUMERIC(14,4),
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_pagamento_pix_cobranca_banco_aberta
    ON pagamento_pix (created_at)
    WHERE cobranca_banco IS NOT NULL AND cobranca_banco_encerrada_em IS NULL;

COMMENT ON TABLE pagamento_pix IS 'PIX payment details with webhook integration and payment splits';
COMMENT ON COLUMN pagamento_pix.comprovante_imagem_id IS 'Comprovante do Pix anexado pelo comprador (modo manual). FK para imagem, sem relação Prisma — resolvida no service.';
COMMENT ON COLUMN pagamento_pix.comprovante_enviado_em IS 'Quando o comprador anexou (ou substituiu) o comprovante.';
COMMENT ON COLUMN pagamento_pix.qr_code_text IS 'Copia-e-cola (BR Code) da cobrança — artefato canônico, imutável após a criação.';
COMMENT ON COLUMN pagamento_pix.qr_code_image_url IS 'KEY (não URL) do PNG do QR no bucket PRIVADO (qrcodes/pagamentos/), arquivado na criação da cobrança para auditoria; leitura só via proxy autenticado. NULL se o bucket não estava configurado ou o upload falhou.';
COMMENT ON COLUMN pagamento_pix.txid IS 'PIX transaction ID from payment provider';
COMMENT ON COLUMN pagamento_pix.end_to_end_id IS 'PIX end-to-end transaction identifier';
COMMENT ON COLUMN pagamento_pix.splits IS 'JSON object containing payment split details for marketplace commission';
COMMENT ON COLUMN pagamento_pix.split_mode IS 'Sempre manual: o comprador paga direto na chave do vendedor/grupo; a divisão em `splits` é informativa.';

-- pagamento_pix_comprovante
-- Histórico APPEND-ONLY dos comprovantes do Pix manual: cada anexo do
-- comprador vira uma linha nova, nunca sobrescreve. O que existia na hora da
-- baixa (enviado_em <= paid_at) é o que o vendedor conferiu — imutável por
-- construção; anexos posteriores (ex.: o comprovante "oficial" depois de uma
-- confirmação via WhatsApp) entram como linhas novas, claramente datadas.
-- pagamento_pix.comprovante_imagem_id segue como ponteiro para o MAIS RECENTE.
CREATE TABLE pagamento_pix_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pagamento_pix_id UUID NOT NULL,
    -- FK para imagem sem relação Prisma (padrão comprovante_imagem_id):
    -- apagar a imagem anula a referência, a linha do histórico permanece.
    imagem_id UUID,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Recusa pelo vendedor ("não confere", D37): o comprovante fica no
    -- histórico, marcado; o pedido continua pending e o comprador reenvia.
    -- Espelho de grupo_repasse_comprovante.rejeitado_*.
    rejeitado_em TIMESTAMP(3),
    rejeitado_por UUID,
    motivo VARCHAR(20),
    nota VARCHAR(500),
    -- Identificador Pix (E2E) informado pelo comprador — opcional; único entre
    -- comprovantes e entre compra.reembolso_e2e_id. Vira lookup no extrato.
    e2e_id VARCHAR(32)
);

CREATE INDEX idx_pagamento_pix_comprovante_pagamento
    ON pagamento_pix_comprovante (pagamento_pix_id, enviado_em DESC);
-- Único de verdade (2026-11-13): a regra "E2E inédito" era só busca + insert no código.
CREATE UNIQUE INDEX uq_pagamento_pix_comprovante_e2e ON pagamento_pix_comprovante (e2e_id) WHERE e2e_id IS NOT NULL;

COMMENT ON TABLE pagamento_pix_comprovante IS 'Histórico append-only dos comprovantes Pix anexados pelo comprador (modo manual). A linha vigente na baixa é a conferida pelo vendedor.';
COMMENT ON COLUMN pagamento_pix_comprovante.rejeitado_em IS 'Vendedor marcou "não confere" (não achou no extrato). Pedido segue pending; comprador reenvia (linha nova).';
COMMENT ON COLUMN pagamento_pix_comprovante.motivo IS 'valor_diferente | favorecido_errado | nao_esta_no_extrato | ilegivel | outro (outro exige nota).';
COMMENT ON COLUMN pagamento_pix_comprovante.e2e_id IS 'Identificador Pix (E2E) do pagamento, informado pelo comprador. Único entre comprovantes e reembolsos.';

-- compra_reembolso_comprovante
-- Histórico APPEND-ONLY dos comprovantes do REEMBOLSO (Pix devolvido por
-- fora, modo manual): cada anexo do vendedor vira uma linha nova, nunca
-- sobrescreve — se o primeiro saiu errado, o certo entra ao lado e comprador e
-- vendedor veem a história inteira. compra.reembolso_comprovante_imagem_id
-- segue como ponteiro para o MAIS RECENTE.
CREATE TABLE compra_reembolso_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    -- FK para imagem sem relação Prisma: apagar a imagem anula a referência,
    -- a linha do histórico permanece.
    imagem_id UUID,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Quem anexou (vendedor ou membro do grupo vendedor).
    enviado_por UUID,
    -- Identificador Pix (E2E) da devolução, informado junto — opcional.
    e2e_id VARCHAR(32)
);

CREATE INDEX idx_compra_reembolso_comprovante_compra
    ON compra_reembolso_comprovante (compra_id, enviado_em DESC);

COMMENT ON TABLE compra_reembolso_comprovante IS 'Histórico append-only dos comprovantes do reembolso anexados pelo vendedor (Pix devolvido por fora). A linha mais recente é a vigente.';

-- compra_devolucao_item
-- Devolução por item (2026-11-24): quem compra escolhe quais itens, e quantas
-- unidades de cada, devolver. Uma linha por item em cada pedido de devolução;
-- reembolsada_em NULL = aguardando o aceite de quem vende.
CREATE TABLE compra_devolucao_item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    compra_produto_id UUID NOT NULL,
    -- Quantas unidades (pacotes) deste item voltam.
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    -- preço pago × quantidade, congelado no pedido de devolução.
    valor DECIMAL(14,2) NOT NULL,
    solicitada_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- NULL = aguardando o aceite; preenchido quando o reembolso é registrado.
    reembolsada_em TIMESTAMP(3)
);

CREATE INDEX idx_compra_devolucao_item_compra ON compra_devolucao_item (compra_id);
CREATE INDEX idx_compra_devolucao_item_compra_produto ON compra_devolucao_item (compra_produto_id);

COMMENT ON TABLE compra_devolucao_item IS 'Itens (e quantidades) escolhidos por quem compra em cada pedido de devolução. reembolsada_em NULL = pendente.';

-- repasse
-- Ledger append-only dos repasses EXECUTADOS ao produtor/grupo — um por
-- (compra × favorecido). A fila de pendências do painel /financeiro é
-- DERIVADA: compras pagas + entregues + liberacao_prevista vencida, menos as
-- linhas desta tabela — sem estado duplicado para dessincronizar.
CREATE TABLE repasse (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id UUID NOT NULL,
    -- Favorecido: o grupo sozinho, OU uma pessoa (usuario_id = conta, e/ou
    -- pessoa_id = pessoa do grupo, com ou sem conta — D42).
    usuario_id UUID,
    grupo_id UUID,
    pessoa_id UUID,
    valor DECIMAL(14,2) NOT NULL,
    -- Snapshot da chave no momento do repasse (a do perfil pode mudar depois).
    pix_key VARCHAR(255),
    -- pix_manual (repasse grupo→pessoa pago por fora, com comprovante)
    metodo VARCHAR(20) NOT NULL,
    e2e_id VARCHAR(100),
    observacao TEXT,
    pago_por UUID NOT NULL,
    pago_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- A que título a pessoa recebe: o quinhão do que produziu, ou o frete da
    -- entrega que fez. Entra na UNIQUE porque numa associação pequena é a
    -- mesma pessoa que planta e que leva — e as duas coisas se pagam.
    papel VARCHAR(20) NOT NULL DEFAULT 'produtor'
        CHECK (papel IN ('produtor', 'entrega')),
    -- NULLS NOT DISTINCT porque o favorecido é usuario XOR grupo: uma das duas
    -- colunas é sempre NULL, e sem isso o Postgres trata cada NULL como único
    -- e a restrição nunca dispara (era o caso antes desta linha existir).
    CONSTRAINT uq_repasse_compra_favorecido_papel
        UNIQUE NULLS NOT DISTINCT (compra_id, usuario_id, grupo_id, pessoa_id, papel),
    CONSTRAINT ck_repasse_favorecido CHECK (
        (grupo_id IS NOT NULL AND usuario_id IS NULL AND pessoa_id IS NULL) OR
        (grupo_id IS NULL AND (usuario_id IS NOT NULL OR pessoa_id IS NOT NULL))
    )
);

CREATE INDEX idx_repasse_compra ON repasse (compra_id);
CREATE INDEX idx_repasse_pago_em ON repasse (pago_em DESC);

COMMENT ON TABLE repasse IS 'Ledger append-only dos repasses executados (um por compra × favorecido). Fila de pendências é derivada, não armazenada.';
COMMENT ON COLUMN pagamento_pix.last_webhook_payload IS 'Last webhook payload received from payment provider';
COMMENT ON COLUMN pagamento_pix.webhook_count IS 'Total number of webhooks received for this payment';

-- avaliacao_produto (product reviews)
CREATE TABLE avaliacao_produto (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    produto_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(produto_id, usuario_id)
);

COMMENT ON TABLE avaliacao_produto IS 'Product reviews and ratings';
COMMENT ON COLUMN avaliacao_produto.nota IS 'Rating from 1 to 5 stars';

-- avaliacao_produto_comentario (product review comments)
CREATE TABLE avaliacao_produto_comentario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    avaliacao_produto_id UUID NOT NULL,
    comentario TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE avaliacao_produto_comentario IS 'Comments on product reviews';

-- avaliacao_vendedor (seller reviews)
CREATE TABLE avaliacao_vendedor (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_vendedor_id UUID,
    grupo_vendedor_id UUID,
    comprador_id UUID NOT NULL,
    nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(usuario_vendedor_id, grupo_vendedor_id, comprador_id)
);

COMMENT ON TABLE avaliacao_vendedor IS 'Seller reviews and ratings';
COMMENT ON COLUMN avaliacao_vendedor.nota IS 'Rating from 1 to 5 stars';

-- carrinho_item — persistent shopping cart, one row per (usuario, variant).
-- The frontend Pinia store hydrates from /auth/carrinho on login so the cart
-- survives reloads and re-logins. quantidade is the desired pack count for
-- the variant; actual stock availability is re-checked by
-- CompraService.createFromCart at checkout (which runs the SKIP LOCKED
-- claim per variant). produto_unidade_tipo_id cascades on tipo delete so a
-- cart can never reference a removed variant.
CREATE TABLE carrinho_item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    produto_unidade_tipo_id UUID NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(usuario_id, produto_unidade_tipo_id),
    FOREIGN KEY (produto_unidade_tipo_id) REFERENCES produto_unidade_tipo(id) ON DELETE CASCADE
);

CREATE INDEX carrinho_item_usuario_id_idx ON carrinho_item(usuario_id);

COMMENT ON TABLE carrinho_item IS 'Persistent shopping cart — one row per (usuario, variant)';

-- notificacao (Phase 11a) — one row per notification delivered to one user.
-- ref_tipo/ref_id are a soft link (no FK) to the originating entity, which
-- varies by tipo: compra | produto_venda | avaliacao.
CREATE TABLE notificacao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    tipo VARCHAR(40) NOT NULL,
    titulo VARCHAR(160) NOT NULL,
    corpo TEXT,
    ref_tipo VARCHAR(40),
    ref_id UUID,
    dados JSONB,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    lida_at TIMESTAMP(3),
    created_by UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE notificacao IS 'Per-user notifications (order events, reviews, chat). ref_tipo/ref_id soft-link the source entity.';

CREATE INDEX idx_notificacao_usuario_unread ON notificacao (usuario_id, lida, created_at DESC);

-- usuario_email_opt_out (D53) — quem pediu para NÃO receber e-mail de uma
-- categoria de aviso ('repasses', 'identidade', 'postagem'). Os avisos vão por e-mail por
-- padrão (execução dos termos); cada e-mail traz o link de descadastro, que
-- grava uma linha aqui. Apagar a linha religa.
CREATE TABLE usuario_email_opt_out (
    usuario_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    categoria VARCHAR(40) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, categoria)
);

COMMENT ON TABLE usuario_email_opt_out IS 'Descadastro de e-mail por categoria de aviso (linha presente = não enviar).';

-- (User reports now live in the generic `denuncia` table via usuario_id.)

-- device_detail
CREATE TABLE device_detail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint_hash VARCHAR(128),
    MAC_address VARCHAR(17),
    user_agent TEXT,
    device_type VARCHAR(50),
    screen_resolution VARCHAR(20),
    screen_color_depth INTEGER,
    pixel_ratio DECIMAL(3,2),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- sessao_detail
CREATE TABLE sessao_detail (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    sessao_id UUID,
    device_detail_id UUID,
    logout_time TIMESTAMP(3),
    two_factor_attempt_id UUID,
    login_attempt_id UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    revoked_reason VARCHAR(100),
    suspicious_device_id UUID
);

-- sessao_ip_log — one row per IP change observed on a session
CREATE TABLE sessao_ip_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sessao_id UUID NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    recorded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- termos_de_uso (master table for terms of use documents)
CREATE TABLE termos_de_uso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_limite TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE termos_de_uso IS 'Master table for terms of use document versions';

-- usuario_termos_de_uso (user acceptance records)
CREATE TABLE usuario_termos_de_uso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    termos_de_uso_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    signed BOOLEAN NOT NULL DEFAULT FALSE,
    signed_at TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMP(3),
    -- Evidência do aceite (LGPD art. 8º §1º: ônus da prova é do controlador):
    -- de onde veio, com que navegador e o hash do texto exato que a pessoa
    -- viu. Só preenchidos no evento de assinatura (signed=TRUE).
    signed_ip VARCHAR(45),
    signed_user_agent VARCHAR(255),
    signed_text_sha256 CHAR(64)
);

COMMENT ON TABLE usuario_termos_de_uso IS 'Terms of use acceptance records by users';

-- politica_de_privacidade (master table for privacy policy documents)
CREATE TABLE politica_de_privacidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_limite TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3)
);

COMMENT ON TABLE politica_de_privacidade IS 'Master table for privacy policy document versions';

-- usuario_politica_de_privacidade (user acceptance records)
CREATE TABLE usuario_politica_de_privacidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    politica_de_privacidade_id UUID NOT NULL,
    usuario_id UUID NOT NULL,
    signed BOOLEAN NOT NULL DEFAULT FALSE,
    signed_at TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMP(3),
    -- Evidência do aceite (LGPD art. 8º §1º: ônus da prova é do controlador):
    -- de onde veio, com que navegador e o hash do texto exato que a pessoa
    -- viu. Só preenchidos no evento de assinatura (signed=TRUE).
    signed_ip VARCHAR(45),
    signed_user_agent VARCHAR(255),
    signed_text_sha256 CHAR(64)
);

COMMENT ON TABLE usuario_politica_de_privacidade IS 'Privacy policy acceptance records by users';

-- suspicious_activity_log
CREATE TABLE suspicious_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_detail_id UUID, -- Made optional to log IP spoofing from unknown devices
    sessao_id UUID,
    login_attempt_id UUID,
    two_factor_attempt_id UUID,
    password_reset_attempt_id UUID,
    forbidden_user_activity_log_id UUID,
    risk_score INTEGER,
    reason VARCHAR(255),
    auto_action_taken VARCHAR(100),
    -- Snapshot do que o detector viu na hora (JSON): em
    -- concurrent_session_anomaly, as sessões simultâneas (IP, localidade,
    -- dispositivo, criada em, último uso). Sem isso o alerta dizia só "3
    -- faixas de IP" e o operador não tinha como julgar.
    details JSONB,
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    review_note TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- auto_action_log: Dedicated audit log for automated security actions
CREATE TABLE auto_action_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Link to suspicious activity that triggered this action
    suspicious_activity_log_id UUID NOT NULL,
    
    -- Action details
    action_type VARCHAR(50) NOT NULL,
    action_status VARCHAR(20) NOT NULL DEFAULT 'executed',
    
    -- Context
    device_detail_id UUID, -- Made optional for IP spoofing from unknown devices
    usuario_id UUID,
    ip_address VARCHAR(45),
    
    -- Security details
    risk_score INTEGER NOT NULL,
    threat_reason VARCHAR(255) NOT NULL,
    
    -- Action results (JSONB for flexibility)
    action_result JSONB NOT NULL DEFAULT '{}',
    
    -- Linked security events (for traceability)
    sessao_id UUID,
    login_attempt_id UUID,
    two_factor_attempt_id UUID,
    password_reset_attempt_id UUID,
    
    -- Review information
    reviewed_by UUID,
    reviewed_at TIMESTAMP(3),
    review_note TEXT,
    
    -- Execution details
    executed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    execution_time_ms INTEGER,
    error_message TEXT,
    
    -- Timestamps
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ip_block
CREATE TABLE ip_block (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- IP address to block (supports IPv4 and IPv6)
    ip_address VARCHAR(45) NOT NULL,
    
    -- Block timing
    blocked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP(3) NOT NULL,
    
    -- Block reason and severity
    reason TEXT NOT NULL,
    risk_score INTEGER,
    
    -- Who/what blocked this IP
    blocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    auto_action_log_id UUID REFERENCES auto_action_log(id) ON DELETE CASCADE,
    
    -- Unblock information
    unblocked_at TIMESTAMP(3),
    unblocked_by UUID REFERENCES usuario(id) ON DELETE SET NULL,
    unblock_reason TEXT,
    
    -- Timestamps
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for fast IP block lookups
CREATE INDEX idx_ip_block_active ON ip_block(ip_address, expires_at) 
    WHERE unblocked_at IS NULL;
CREATE INDEX idx_ip_block_lookup ON ip_block(ip_address, blocked_at);
CREATE INDEX idx_ip_block_auto_action ON ip_block(auto_action_log_id);

COMMENT ON TABLE ip_block IS 'Tracks blocked IP addresses with time-based expiry and manual unblock support';
COMMENT ON INDEX idx_ip_block_active IS 'Fast lookup for active (non-expired, non-unblocked) IP blocks';

-- tabela
CREATE TABLE tabela (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(100) NOT NULL UNIQUE
);

-- tabela_modificada
CREATE TABLE tabela_modificada (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tabela_id UUID NOT NULL,
    id_na_tabela_modificada UUID
);

-- user_activity_log
CREATE TABLE user_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sessao_detail_id UUID,
    sessao_id UUID,
    usuario_id UUID NOT NULL,
    device_detail_id UUID,
    ip_address VARCHAR(45),
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    http_method VARCHAR(10),
    endpoint VARCHAR(255),
    status_code INTEGER,
    tabela_modificada_id UUID,
    usuario_termos_de_uso_id UUID,
    usuario_politica_de_privacidade_id UUID,
    -- 2026-11-28: porta de origem do IPv4 (CGNAT: vários clientes no mesmo
    -- IP; a porta é o que os distingue). NULL em IPv6, no histórico anterior
    -- e quando o proxy não informa a porta.
    porta_origem INTEGER
);

-- usuario_nome
CREATE TABLE usuario_nome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nome VARCHAR(255) NOT NULL
);

-- usuario_username_slug — histórico append-only do @username (2026-09-08).
-- O slug é o que aparece em links, recibos, conversas e denúncias; quando a
-- pessoa troca, a auditoria precisa responder "quem era @fulano em tal data"
-- e "por quais @ esta conta já passou". Uma linha por valor assumido;
-- `usuario.username_slug` segue sendo o atual. `origem`: 'alteracao' (a
-- pessoa trocou) | 'backfill' (linha inicial gravada quando a tabela nasceu —
-- o instante real em que o slug foi definido é desconhecido).
CREATE TABLE usuario_username_slug (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    username_slug VARCHAR(100) NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    origem VARCHAR(20) NOT NULL DEFAULT 'alteracao'
        CHECK (origem IN ('alteracao', 'backfill')),
    registrado_por UUID
);

COMMENT ON TABLE usuario_username_slug IS 'Histórico append-only do @username do usuário (auditoria: quem era @x em tal data; por quais @ a conta passou).';

CREATE INDEX idx_usuario_username_slug_usuario ON usuario_username_slug (usuario_id, timestamp DESC);
CREATE INDEX idx_usuario_username_slug_slug ON usuario_username_slug (username_slug, timestamp DESC);

-- login_attempt
CREATE TABLE login_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    device_detail_id UUID,
    email VARCHAR(255),
    success BOOLEAN NOT NULL,
    attempt_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    failure_reason VARCHAR(255),
    -- 2026-11-28 (D108): de que rede veio a tentativa. O identificador do
    -- aparelho é do TIPO de aparelho; as regras por aparelho contam por
    -- aparelho E faixa de rede. NULL nas tentativas anteriores.
    ip_address VARCHAR(45),
    ip_faixa VARCHAR(45),
    -- 2026-11-28 (D109): de qual aparelho conhecido veio a tentativa
    -- (NULL = navegador desconhecido).
    aparelho_conhecido_id UUID,
    -- 2026-11-28: porta de origem do IPv4 (ver user_activity_log).
    porta_origem INTEGER
);

-- usuario_aparelho_conhecido (2026-11-28, D109): o navegador que já entrou
-- certo numa conta guarda um código sorteado; aqui fica só o resumo dele,
-- por conta. O bloqueio automático por senhas erradas vale só para quem não
-- apresenta um código conhecido da conta. bloqueado_ate trava UM código
-- depois de 5 erros vindos dele; trocar a senha revoga todos.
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
    revoked_reason VARCHAR(60),
    -- 2026-11-28 (D110): quando e por que este código foi travado pela última
    -- vez (mesmo JSON de motivoBloqueio.ts).
    bloqueado_em TIMESTAMP(3),
    bloqueado_motivo VARCHAR(255),
    bloqueado_detalhes JSONB
);

-- usuario_lockout
CREATE TABLE usuario_lockout (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    locked_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    locked_until TIMESTAMP(3) NOT NULL,
    reason VARCHAR(255),
    device_detail_id UUID,
    locked_by UUID,
    unlocked_at TIMESTAMP(3),
    unlocked_by UUID,
    -- 2026-11-28 (D110): por que o bloqueio aconteceu. `detalhes` é o JSON de
    -- services/security/motivoBloqueio.ts: regra, descricao, decidido_por,
    -- numeros e provas. NULL no histórico anterior.
    detalhes JSONB
);

-- usuario_trusted_device
CREATE TABLE usuario_trusted_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    trusted BOOLEAN NOT NULL DEFAULT TRUE,
    trusted_by UUID,
    untrusted_at TIMESTAMP(3),
    untrusted_by UUID
);

-- usuario_forbidden_device
CREATE TABLE usuario_forbidden_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forbidden_by UUID,
    unforbidden BOOLEAN NOT NULL DEFAULT FALSE,
    unforbidden_at TIMESTAMP(3),
    unforbidden_by UUID,
    -- 2026-11-28 (D110): por que o bloqueio aconteceu. `detalhes` é o JSON de
    -- services/security/motivoBloqueio.ts: regra, descricao, decidido_por,
    -- numeros e provas. NULL no histórico anterior.
    reason VARCHAR(255),
    detalhes JSONB
);

-- forbidden_device
CREATE TABLE forbidden_device (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_detail_id UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forbidden_by UUID,
    unforbidden BOOLEAN NOT NULL DEFAULT FALSE,
    unforbidden_at TIMESTAMP(3),
    unforbidden_by UUID,
    -- 2026-11-28 (D110): por que o bloqueio aconteceu. `detalhes` é o JSON de
    -- services/security/motivoBloqueio.ts: regra, descricao, decidido_por,
    -- numeros e provas. NULL no histórico anterior.
    reason VARCHAR(255),
    detalhes JSONB
);

-- two_factor_attempt
CREATE TABLE two_factor_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    device_detail_id UUID,
    attempt_type VARCHAR(30) NOT NULL,
    method VARCHAR(20),
    success BOOLEAN NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    failure_reason VARCHAR(255)
);

-- two_factor_email_otp
CREATE TABLE two_factor_email_otp (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- two_factor_recovery
CREATE TABLE two_factor_recovery (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMP(3) NOT NULL,
    completed_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_two_factor_mobile_enabled
CREATE TABLE usuario_two_factor_mobile_enabled (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    enabled BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- usuario_two_factor_mobile_required
CREATE TABLE usuario_two_factor_mobile_required (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    required BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- usuario_two_factor_email_enabled
CREATE TABLE usuario_two_factor_email_enabled (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    enabled BOOLEAN NOT NULL,
    activated_by UUID,
    activated_at TIMESTAMP(3),
    cancelled_by UUID,
    cancelled_at TIMESTAMP(3)
);

-- password_reset_token
CREATE TABLE password_reset_token (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    token VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP(3) NOT NULL,
    used_at TIMESTAMP(3),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_by UUID,
    revoked_at TIMESTAMP(3),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- password_reset_attempt
CREATE TABLE password_reset_attempt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    email VARCHAR(100) NOT NULL,
    success BOOLEAN NOT NULL,
    ip_address VARCHAR(45),
    failure_reason VARCHAR(255),
    attempted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    device_detail_asking_id UUID,
    device_detail_confirmation_id UUID
);

-- usuario_password
CREATE TABLE usuario_password (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    senha_hash VARCHAR(128) NOT NULL,
    device_detail_id UUID,
    created_by UUID NOT NULL,
    is_one_time BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_endereco
CREATE TABLE usuario_endereco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    endereco_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    modification_type VARCHAR(20) NOT NULL,
    -- Visible on the person's public profile when TRUE (private by default).
    -- Event-sourced like modification_type: the latest non-DELETE row for an
    -- endereco_id carries its current visibility.
    publico BOOLEAN NOT NULL DEFAULT FALSE,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- usuario_imagem
CREATE TABLE usuario_imagem (
    usuario_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    modified_by UUID NOT NULL,
    timestamp TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    on_display BOOLEAN DEFAULT FALSE,
    PRIMARY KEY (usuario_id, imagem_id, timestamp)
);

-- =============================================================================
-- SOCIAL GRAPH (follow + block)
-- =============================================================================
-- usuario_follow is asymmetric: A follows B is a one-way edge.
-- A "friend" for visibility purposes is a MUTUAL follow (A follows B AND
-- B follows A). The "public" visibility level on produções
-- maps to "visible to friends".
--
-- usuario_block is asymmetric: blocker_id has chosen to block blocked_id,
-- meaning the blocked user cannot view the blocker's content. Blocks override
-- friendships and public visibility — a blocked user sees nothing from the blocker.
-- =============================================================================

CREATE TABLE usuario_follow (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    follower_id UUID NOT NULL,
    followed_id UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (follower_id, followed_id),
    CHECK (follower_id <> followed_id)
);

COMMENT ON TABLE usuario_follow IS 'One-way follow relationships. Mutual = friendship for visibility purposes.';
COMMENT ON COLUMN usuario_follow.follower_id IS 'The user doing the following.';
COMMENT ON COLUMN usuario_follow.followed_id IS 'The user being followed.';

CREATE TABLE usuario_block (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    blocker_id UUID NOT NULL,
    blocked_id UUID NOT NULL,
    reason TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

COMMENT ON TABLE usuario_block IS 'User blocks. blocker_id has hidden their content from blocked_id.';
COMMENT ON COLUMN usuario_block.reason IS 'Optional free-text reason captured at block time (for the blockers own records).';

-- compra_bloqueio_comprador (D56) — o VENDEDOR (ou o grupo vendedor) não
-- aceita mais pedidos de um comprador. Nasce do "Comprovante não confere"
-- com a opção "bloquear este comprador": cancela os pedidos pendentes dele
-- com esse vendedor (unidades voltam), abre denúncia de golpe e, daí em
-- diante, o comprador não vê os anúncios, não põe no carrinho e o checkout
-- recusa. Escopo é a relação dos dois — tirar alguém da plataforma inteira
-- continua sendo da moderação. Reversível pelo vendedor (revogado_em).
-- Exatamente um lado vendedor: pessoa OU grupo.
CREATE TABLE compra_bloqueio_comprador (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comprador_id        UUID NOT NULL,
    usuario_vendedor_id UUID,
    grupo_vendedor_id   UUID,
    criado_por          UUID NOT NULL,
    compra_id           UUID,
    motivo              TEXT,
    created_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revogado_em         TIMESTAMP(3),
    revogado_por        UUID,
    CHECK ((usuario_vendedor_id IS NOT NULL)::int + (grupo_vendedor_id IS NOT NULL)::int = 1),
    CHECK (comprador_id <> usuario_vendedor_id)
);
-- Um bloqueio VIGENTE por par; revogar e bloquear de novo cria linha nova (histórico).
CREATE UNIQUE INDEX uq_compra_bloqueio_vendedor ON compra_bloqueio_comprador (comprador_id, usuario_vendedor_id) WHERE revogado_em IS NULL AND usuario_vendedor_id IS NOT NULL;
CREATE UNIQUE INDEX uq_compra_bloqueio_grupo    ON compra_bloqueio_comprador (comprador_id, grupo_vendedor_id)   WHERE revogado_em IS NULL AND grupo_vendedor_id IS NOT NULL;
CREATE INDEX idx_compra_bloqueio_comprador ON compra_bloqueio_comprador (comprador_id) WHERE revogado_em IS NULL;
CREATE INDEX idx_compra_bloqueio_vendedor  ON compra_bloqueio_comprador (usuario_vendedor_id) WHERE revogado_em IS NULL;
CREATE INDEX idx_compra_bloqueio_grupo     ON compra_bloqueio_comprador (grupo_vendedor_id) WHERE revogado_em IS NULL;
COMMENT ON TABLE compra_bloqueio_comprador IS 'D56: vendedor/grupo que não aceita mais pedidos de um comprador (nasce da recusa de comprovante). Escopo: a relação dos dois. Reversível.';

-- usuario_funcionalidade_acesso
CREATE TABLE usuario_funcionalidade_acesso (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    funcionalidade_id UUID NOT NULL,
    acesso_id UUID NOT NULL,
    granted_by UUID NOT NULL,
    granted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_by UUID,
    deleted_at TIMESTAMP(3)
);

-- =============================================================================
-- FOREIGN KEY CONSTRAINTS
-- =============================================================================

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_banned_by
    FOREIGN KEY (banned_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo
ADD CONSTRAINT fk_grupo_suspenso_por
    FOREIGN KEY (suspenso_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

CREATE INDEX idx_grupo_suspenso ON grupo (suspenso_em) WHERE suspenso_em IS NOT NULL;

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_conta_anterior
    FOREIGN KEY (conta_anterior_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario
ADD CONSTRAINT fk_usuario_conta_anterior_vinculada_por
    FOREIGN KEY (conta_anterior_vinculada_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

CREATE UNIQUE INDEX uq_usuario_conta_anterior ON usuario (conta_anterior_id) WHERE conta_anterior_id IS NOT NULL;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao
ADD CONSTRAINT fk_sessao_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_commission
ADD CONSTRAINT fk_usuario_commission_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_commission
ADD CONSTRAINT fk_usuario_commission_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo
ADD CONSTRAINT fk_grupo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_commission
ADD CONSTRAINT fk_grupo_commission_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_commission
ADD CONSTRAINT fk_grupo_commission_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

-- grupo_username_slug: some com o grupo; quem registrou vira NULL se a conta for apagada.
ALTER TABLE grupo_username_slug
ADD CONSTRAINT fk_grupo_username_slug_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;
ALTER TABLE grupo_username_slug
ADD CONSTRAINT fk_grupo_username_slug_registrado_por
    FOREIGN KEY (registrado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_nome
ADD CONSTRAINT fk_grupo_nome_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- grupo_bio (renamed from grupo_descricao). Append-only history; no soft-
-- delete columns, so only the grupo_id and created_by FKs.
ALTER TABLE grupo_bio
ADD CONSTRAINT fk_grupo_bio_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_bio
ADD CONSTRAINT fk_grupo_bio_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_endereco
ADD CONSTRAINT fk_grupo_endereco_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_imagem
ADD CONSTRAINT fk_grupo_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- usuario_bio
ALTER TABLE usuario_bio
ADD CONSTRAINT fk_usuario_bio_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_funcionalidade_id
    FOREIGN KEY (funcionalidade_id)
    REFERENCES funcionalidade(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_acesso_id
    FOREIGN KEY (acesso_id)
    REFERENCES acesso(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_granted_by
    FOREIGN KEY (granted_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_usuario_funcionalidade_acesso
ADD CONSTRAINT fk_grupo_usuario_funcionalidade_acesso_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_grupo_fornecedor_id
    FOREIGN KEY (grupo_fornecedor_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_usuario_fornecedor_id
    FOREIGN KEY (usuario_fornecedor_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_ou_usuario_fornece
ADD CONSTRAINT fk_grupo_ou_usuario_fornece_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_added_by
    FOREIGN KEY (added_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE grupo_whatsapp
ADD CONSTRAINT fk_grupo_whatsapp_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_added_by
    FOREIGN KEY (added_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE grupo_social_profile
ADD CONSTRAINT fk_grupo_social_profile_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE imagem
ADD CONSTRAINT fk_imagem_uploaded_by
    FOREIGN KEY (uploaded_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE endereco
ADD CONSTRAINT fk_endereco_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao_ip_log
ADD CONSTRAINT fk_sessao_ip_log_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE CASCADE;

ALTER TABLE termos_de_uso
ADD CONSTRAINT fk_termos_de_uso_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE termos_de_uso
ADD CONSTRAINT fk_termos_de_uso_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_termos_de_uso
ADD CONSTRAINT fk_usuario_termos_de_uso_termos_de_uso_id
    FOREIGN KEY (termos_de_uso_id)
    REFERENCES termos_de_uso(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_termos_de_uso
ADD CONSTRAINT fk_usuario_termos_de_uso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE politica_de_privacidade
ADD CONSTRAINT fk_politica_de_privacidade_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE politica_de_privacidade
ADD CONSTRAINT fk_politica_de_privacidade_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_politica_de_privacidade
ADD CONSTRAINT fk_usuario_politica_de_privacidade_politica_de_privacidade_id
    FOREIGN KEY (politica_de_privacidade_id)
    REFERENCES politica_de_privacidade(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_politica_de_privacidade
ADD CONSTRAINT fk_usuario_politica_de_privacidade_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_two_factor_attempt_id
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_login_attempt_id
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE sessao_detail
ADD CONSTRAINT fk_sessao_detail_suspicious_device_id
    FOREIGN KEY (suspicious_device_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_login_attempt_id
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_two_factor_attempt_id
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE RESTRICT;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_password_reset_attempt_id
    FOREIGN KEY (password_reset_attempt_id)
    REFERENCES password_reset_attempt(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_forbidden_user_activity_log_id
    FOREIGN KEY (forbidden_user_activity_log_id)
    REFERENCES user_activity_log(id)
    ON DELETE CASCADE;

ALTER TABLE suspicious_activity_log
ADD CONSTRAINT fk_suspicious_activity_log_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- auto_action_log foreign keys
ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_suspicious_activity
    FOREIGN KEY (suspicious_activity_log_id)
    REFERENCES suspicious_activity_log(id)
    ON DELETE CASCADE;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_device_detail
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_sessao
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_login_attempt
    FOREIGN KEY (login_attempt_id)
    REFERENCES login_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_two_factor_attempt
    FOREIGN KEY (two_factor_attempt_id)
    REFERENCES two_factor_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_password_reset_attempt
    FOREIGN KEY (password_reset_attempt_id)
    REFERENCES password_reset_attempt(id)
    ON DELETE SET NULL;

ALTER TABLE auto_action_log
ADD CONSTRAINT fk_auto_action_log_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE tabela_modificada
ADD CONSTRAINT fk_tabela_modificada_tabela_id
    FOREIGN KEY (tabela_id)
    REFERENCES tabela(id)
    ON DELETE RESTRICT;

-- Marketplace Foreign Keys
ALTER TABLE produto_titulo
ADD CONSTRAINT fk_produto_titulo_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_titulo
ADD CONSTRAINT fk_produto_titulo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_descricao
ADD CONSTRAINT fk_produto_descricao_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_descricao
ADD CONSTRAINT fk_produto_descricao_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_preco_unitario
ADD CONSTRAINT fk_produto_preco_unitario_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_preco_unitario
ADD CONSTRAINT fk_produto_preco_unitario_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- produto_unidade_tipo FKs (Phase A — multi-variant marketplace).
ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_unidade_id
    FOREIGN KEY (unidade_id)
    REFERENCES unidade(id)
    ON DELETE RESTRICT;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade_tipo
ADD CONSTRAINT fk_produto_unidade_tipo_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- produto_unidade FKs (the SKIP LOCKED inventory queue).
ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_reservado_por
    FOREIGN KEY (reservado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE SET NULL;

ALTER TABLE produto_unidade
ADD CONSTRAINT fk_produto_unidade_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_grupo_origem_id
    FOREIGN KEY (grupo_origem_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE produto_venda
ADD CONSTRAINT fk_produto_usuario_origem_id
    FOREIGN KEY (usuario_origem_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- Proveniência (N:N, 2026-09-06) — apagar a atividade só desvincula o anúncio.
ALTER TABLE produto_venda_atividade
    ADD CONSTRAINT fk_produto_venda_atividade_produto FOREIGN KEY (produto_id) REFERENCES produto_venda (id) ON DELETE CASCADE;
ALTER TABLE produto_venda_atividade
    ADD CONSTRAINT fk_produto_venda_atividade_atividade FOREIGN KEY (atividade_id) REFERENCES atividade (id) ON DELETE CASCADE;
ALTER TABLE produto_venda_atividade
    ADD CONSTRAINT fk_produto_venda_atividade_vinculado_por FOREIGN KEY (vinculado_por) REFERENCES usuario (id) ON DELETE SET NULL;

-- unidade_id moved to produto_unidade_tipo — no FK on produto_venda for it.

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE produto_imagem
ADD CONSTRAINT fk_produto_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE produto_evento
ADD CONSTRAINT fk_produto_evento_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE produto_evento
ADD CONSTRAINT fk_produto_evento_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira_imagem
ADD CONSTRAINT fk_atividade_financeira_imagem_atividade_id
    FOREIGN KEY (atividade_financeira_id)
    REFERENCES atividade_financeira(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira_imagem
ADD CONSTRAINT fk_atividade_financeira_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira_imagem
ADD CONSTRAINT fk_atividade_financeira_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira_imagem
ADD CONSTRAINT fk_atividade_financeira_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- usuario_sementes_autorizacao FKs
ALTER TABLE usuario_sementes_autorizacao
ADD CONSTRAINT fk_usuario_sementes_autorizacao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_sementes_autorizacao
ADD CONSTRAINT fk_usuario_sementes_autorizacao_reviewed_by
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- documento_imagem FKs
ALTER TABLE documento_imagem
ADD CONSTRAINT fk_documento_imagem_autorizacao_id
    FOREIGN KEY (autorizacao_id)
    REFERENCES usuario_sementes_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE documento_imagem
ADD CONSTRAINT fk_documento_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

-- usuario_vendedor_autorizacao FKs (fila de aprovação de vendedores, Tier 0)
ALTER TABLE usuario_vendedor_autorizacao
ADD CONSTRAINT fk_vendedor_autorizacao_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_vendedor_autorizacao
ADD CONSTRAINT fk_vendedor_autorizacao_reviewer
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- usuario_vendedor_autorizacao_evento FKs (histórico de decisões da fila)
ALTER TABLE usuario_vendedor_autorizacao_evento
ADD CONSTRAINT fk_vendedor_autorizacao_evento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES usuario_vendedor_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_vendedor_autorizacao_evento
ADD CONSTRAINT fk_vendedor_autorizacao_evento_por
    FOREIGN KEY (por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- cadastro_fiscal_historico FKs (histórico append-only do cadastro fiscal)
ALTER TABLE cadastro_fiscal_historico
ADD CONSTRAINT fk_cadastro_fiscal_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE cadastro_fiscal_historico
ADD CONSTRAINT fk_cadastro_fiscal_grupo
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE cadastro_fiscal_historico
ADD CONSTRAINT fk_cadastro_fiscal_ator
    FOREIGN KEY (alterado_por)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

-- usuario_sementes_autorizacao_evento FKs (histórico de decisões da fila de sementes)
ALTER TABLE usuario_sementes_autorizacao_evento
ADD CONSTRAINT fk_sementes_autorizacao_evento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES usuario_sementes_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_sementes_autorizacao_evento
ADD CONSTRAINT fk_sementes_autorizacao_evento_por
    FOREIGN KEY (por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- vendedor_documento_imagem FKs
ALTER TABLE vendedor_documento_imagem
ADD CONSTRAINT fk_vendedor_documento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES usuario_vendedor_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE vendedor_documento_imagem
ADD CONSTRAINT fk_vendedor_documento_imagem
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

-- grupo_vendedor_documento_imagem FKs (D136)
ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES grupo_vendedor_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_imagem
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_documento_imagem
ADD CONSTRAINT fk_grupo_vendedor_documento_enviado_por
    FOREIGN KEY (enviado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- grupo_vendedor_autorizacao FKs (autorização de venda do grupo)
ALTER TABLE grupo_vendedor_autorizacao
ADD CONSTRAINT fk_grupo_vendedor_autorizacao_grupo
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_autorizacao
ADD CONSTRAINT fk_grupo_vendedor_autorizacao_requester
    FOREIGN KEY (requested_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_autorizacao
ADD CONSTRAINT fk_grupo_vendedor_autorizacao_reviewer
    FOREIGN KEY (reviewed_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- grupo_vendedor_autorizacao_evento FKs (histórico de decisões da fila de grupo)
ALTER TABLE grupo_vendedor_autorizacao_evento
ADD CONSTRAINT fk_grupo_vendedor_autorizacao_evento_autorizacao
    FOREIGN KEY (autorizacao_id)
    REFERENCES grupo_vendedor_autorizacao(id)
    ON DELETE CASCADE;

ALTER TABLE grupo_vendedor_autorizacao_evento
ADD CONSTRAINT fk_grupo_vendedor_autorizacao_evento_por
    FOREIGN KEY (por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- vendedor_contato FKs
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

-- usuario_cpf_correcao FKs
ALTER TABLE usuario_cpf_correcao
ADD CONSTRAINT fk_usuario_cpf_correcao_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_cpf_correcao
ADD CONSTRAINT fk_usuario_cpf_correcao_decidido_por
    FOREIGN KEY (decidido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- convite_teste FKs (teste fechado)
ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_convidado_por
    FOREIGN KEY (convidado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE convite_teste
ADD CONSTRAINT fk_convite_teste_removido_por
    FOREIGN KEY (removido_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- ============================================
-- melhor_envio_conta
-- ============================================
-- Conta do Melhor Envio conectada por vendedor/grupo (OAuth), tokens
-- cifrados. Ver migracao_2026-11-29_melhor_envio.sql.
CREATE TABLE melhor_envio_conta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Dono da conta conectada: a pessoa OU o grupo (nunca os dois).
    usuario_id UUID,
    grupo_id UUID,
    access_token_cifrado TEXT NOT NULL,
    refresh_token_cifrado TEXT NOT NULL,
    access_expira_em TIMESTAMP(3) NOT NULL,
    -- Passado este momento a pessoa precisa autorizar de novo.
    refresh_expira_em TIMESTAMP(3) NOT NULL,
    conectado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- De quem é a conta do Melhor Envio (2026-12-13, GET /api/v2/me na
    -- conexão): para mostrar em Configurações e avisar quando a mesma conta
    -- está conectada em outro lugar. NULL = não identificada.
    -- Ver migracao_2026-12-13_melhor_envio_identidade.sql.
    me_conta_id VARCHAR(64),
    me_email VARCHAR(255),
    me_nome VARCHAR(255),
    CONSTRAINT melhor_envio_conta_dono_check CHECK (
        (usuario_id IS NOT NULL AND grupo_id IS NULL)
        OR (usuario_id IS NULL AND grupo_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_melhor_envio_conta_usuario ON melhor_envio_conta (usuario_id) WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_melhor_envio_conta_grupo ON melhor_envio_conta (grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX idx_melhor_envio_conta_me_conta ON melhor_envio_conta (me_conta_id) WHERE me_conta_id IS NOT NULL;

COMMENT ON TABLE melhor_envio_conta IS 'Conta do Melhor Envio conectada por um vendedor (pessoa) ou grupo, via OAuth. Tokens cifrados com MELHOR_ENVIO_TOKEN_KEY.';

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE melhor_envio_conta
ADD CONSTRAINT fk_melhor_envio_conta_conectado_por
    FOREIGN KEY (conectado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;



-- repasse FKs — a compra leva o repasse junto (CASCADE); favorecidos viram
-- NULL se a conta some (o ledger sobrevive); pago_por é RESTRICT porque a
-- linha é registro de auditoria de quem executou o pagamento.
ALTER TABLE repasse
ADD CONSTRAINT fk_repasse_compra
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE repasse
ADD CONSTRAINT fk_repasse_usuario
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE repasse
ADD CONSTRAINT fk_repasse_grupo
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE repasse
ADD CONSTRAINT fk_repasse_pago_por
    FOREIGN KEY (pago_por)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

-- denuncia FKs — one per possible target, all ON DELETE CASCADE so a denúncia
-- disappears with its target. Plus denunciante/reviewer (usuario).
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_produto_id
    FOREIGN KEY (produto_id) REFERENCES produto_venda(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_compra_id
    FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_atividade_id
    FOREIGN KEY (atividade_id) REFERENCES atividade(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_denunciante_id
    FOREIGN KEY (denunciante_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE denuncia
ADD CONSTRAINT fk_denuncia_reviewed_by
    FOREIGN KEY (reviewed_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- atividade FKs
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE SET NULL;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE SET NULL;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_localizacao_id
    FOREIGN KEY (localizacao_id) REFERENCES observacao_localizacao(id) ON DELETE SET NULL;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_unidade_id
    FOREIGN KEY (unidade_id) REFERENCES unidade(id) ON DELETE SET NULL;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_realizado_por
    FOREIGN KEY (realizado_por) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE atividade ADD CONSTRAINT fk_atividade_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE atividade_public ADD CONSTRAINT fk_atividade_public_atividade_id
    FOREIGN KEY (atividade_id) REFERENCES atividade(id) ON DELETE CASCADE;
ALTER TABLE atividade_public ADD CONSTRAINT fk_atividade_public_public_by
    FOREIGN KEY (public_by) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE atividade_imagem ADD CONSTRAINT fk_atividade_imagem_atividade_id
    FOREIGN KEY (atividade_id) REFERENCES atividade(id) ON DELETE CASCADE;
ALTER TABLE atividade_imagem ADD CONSTRAINT fk_atividade_imagem_imagem_id
    FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE CASCADE;
ALTER TABLE atividade_imagem ADD CONSTRAINT fk_atividade_imagem_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE atividade_imagem ADD CONSTRAINT fk_atividade_imagem_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE atividade_comentario ADD CONSTRAINT fk_atividade_comentario_atividade_id
    FOREIGN KEY (atividade_id) REFERENCES atividade(id) ON DELETE CASCADE;
ALTER TABLE atividade_comentario ADD CONSTRAINT fk_atividade_comentario_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE atividade_comentario ADD CONSTRAINT fk_atividade_comentario_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE trabalho_registro ADD CONSTRAINT fk_trabalho_registro_atividade_id
    FOREIGN KEY (atividade_id) REFERENCES atividade(id) ON DELETE SET NULL;
ALTER TABLE trabalho_registro ADD CONSTRAINT fk_trabalho_registro_produto_venda_id
    FOREIGN KEY (produto_venda_id) REFERENCES produto_venda(id) ON DELETE CASCADE;

ALTER TABLE trabalho_registro
ADD CONSTRAINT fk_trabalho_registro_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE trabalho_registro
ADD CONSTRAINT fk_trabalho_registro_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id)
    REFERENCES produto_artesanal(id)
    ON DELETE CASCADE;

ALTER TABLE trabalho_registro
ADD CONSTRAINT fk_trabalho_registro_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id)
    REFERENCES produto_artesanal(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_atividade_id
    FOREIGN KEY (atividade_id)
    REFERENCES atividade(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_produto_venda_id
    FOREIGN KEY (produto_venda_id)
    REFERENCES produto_venda(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_financeira
ADD CONSTRAINT fk_atividade_financeira_atividade_avulsa_id
    FOREIGN KEY (atividade_avulsa_id)
    REFERENCES atividade_avulsa(id)
    ON DELETE SET NULL;

-- atividade_avulsa FKs
ALTER TABLE atividade_avulsa
ADD CONSTRAINT fk_atividade_avulsa_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_avulsa
ADD CONSTRAINT fk_atividade_avulsa_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE atividade_avulsa
ADD CONSTRAINT fk_atividade_avulsa_grupo_id
    FOREIGN KEY (grupo_id)
    REFERENCES grupo(id)
    ON DELETE SET NULL;

-- atividade_avulsa_imagem FKs
ALTER TABLE atividade_avulsa_imagem
ADD CONSTRAINT fk_atividade_avulsa_imagem_avulsa_id
    FOREIGN KEY (atividade_avulsa_id)
    REFERENCES atividade_avulsa(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_avulsa_imagem
ADD CONSTRAINT fk_atividade_avulsa_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_avulsa_imagem
ADD CONSTRAINT fk_atividade_avulsa_imagem_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE atividade_avulsa_imagem
ADD CONSTRAINT fk_atividade_avulsa_imagem_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- produto_artesanal FKs
ALTER TABLE produto_artesanal
ADD CONSTRAINT fk_produto_artesanal_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal
ADD CONSTRAINT fk_produto_artesanal_grupo_id
    FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE SET NULL;
ALTER TABLE produto_artesanal
ADD CONSTRAINT fk_produto_artesanal_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- produto_artesanal_public FKs
ALTER TABLE produto_artesanal_public
ADD CONSTRAINT fk_produto_artesanal_public_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_public
ADD CONSTRAINT fk_produto_artesanal_public_public_by
    FOREIGN KEY (public_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_nome FKs
ALTER TABLE produto_artesanal_nome
ADD CONSTRAINT fk_produto_artesanal_nome_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_nome
ADD CONSTRAINT fk_produto_artesanal_nome_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_descricao FKs
ALTER TABLE produto_artesanal_descricao
ADD CONSTRAINT fk_produto_artesanal_descricao_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_descricao
ADD CONSTRAINT fk_produto_artesanal_descricao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;

-- produto_artesanal_imagem FKs
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_produto_artesanal_id
    FOREIGN KEY (produto_artesanal_id) REFERENCES produto_artesanal(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_imagem_id
    FOREIGN KEY (imagem_id) REFERENCES imagem(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE produto_artesanal_imagem
ADD CONSTRAINT fk_produto_artesanal_imagem_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_usuario_comprador_id
    FOREIGN KEY (usuario_comprador_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_grupo_comprador_id
    FOREIGN KEY (grupo_comprador_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE SET NULL;

ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_ator_id
    FOREIGN KEY (ator_id)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_frete_comprovante_imagem_id
FOREIGN KEY (frete_comprovante_imagem_id) REFERENCES imagem(id) ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_frete_motoboy_usuario_id
FOREIGN KEY (frete_motoboy_usuario_id) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT compra_reembolso_comprovante_imagem_fk
FOREIGN KEY (reembolso_comprovante_imagem_id) REFERENCES imagem(id) ON DELETE SET NULL;

-- Nota fiscal do pedido (arquivo privado; padrão do frete_comprovante).
ALTER TABLE compra
ADD CONSTRAINT fk_compra_nota_fiscal_imagem
FOREIGN KEY (nota_fiscal_imagem_id) REFERENCES imagem(id) ON DELETE SET NULL;
ALTER TABLE compra
ADD CONSTRAINT fk_compra_nota_fiscal_anexada_por
FOREIGN KEY (nota_fiscal_anexada_por) REFERENCES usuario(id) ON DELETE SET NULL;
-- Pedidos sem nota, por vendedor (lembrete da manhã + filtro "nota pendente").
CREATE INDEX idx_compra_nota_pendente
    ON compra (usuario_vendedor_id, grupo_vendedor_id, status)
    WHERE nota_fiscal_chave IS NULL AND nota_fiscal_imagem_id IS NULL;
-- Compras em nome do grupo (lista sob a lente).
CREATE INDEX idx_compra_grupo_comprador
    ON compra (grupo_comprador_id, timestamp DESC)
    WHERE grupo_comprador_id IS NOT NULL;
-- "por Fulano, pelo grupo X"
ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_ator_grupo_id
FOREIGN KEY (ator_grupo_id) REFERENCES grupo(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_compra_reembolso_e2e ON compra (reembolso_e2e_id) WHERE reembolso_e2e_id IS NOT NULL;

ALTER TABLE compra_status_evento
ADD CONSTRAINT fk_compra_status_evento_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE SET NULL;

ALTER TABLE compra
ADD CONSTRAINT fk_compra_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_post_id
    FOREIGN KEY (post_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_produto_unidade_tipo_id
    FOREIGN KEY (produto_unidade_tipo_id)
    REFERENCES produto_unidade_tipo(id)
    ON DELETE RESTRICT;

ALTER TABLE compra_produto
ADD CONSTRAINT fk_compra_produto_nao_entregue_informado_por
    FOREIGN KEY (nao_entregue_informado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra_produto_imagem_snapshot
ADD CONSTRAINT fk_compra_produto_imagem_snapshot_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE CASCADE;

ALTER TABLE compra_produto_imagem_snapshot
ADD CONSTRAINT fk_compra_produto_imagem_snapshot_produto_imagem_id
    FOREIGN KEY (produto_imagem_id)
    REFERENCES produto_imagem(id)
    ON DELETE CASCADE;

ALTER TABLE pagamento_pix
ADD CONSTRAINT fk_pagamento_pix_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

-- Apagar a imagem do comprovante não pode derrubar o registro do pagamento.
ALTER TABLE pagamento_pix
ADD CONSTRAINT fk_pagamento_pix_comprovante_imagem_id
    FOREIGN KEY (comprovante_imagem_id)
    REFERENCES imagem(id)
    ON DELETE SET NULL;

ALTER TABLE pagamento_pix_comprovante
ADD CONSTRAINT fk_ppc_pagamento_pix_id
    FOREIGN KEY (pagamento_pix_id)
    REFERENCES pagamento_pix(id)
    ON DELETE CASCADE;

-- Mesma regra do ponteiro em pagamento_pix: apagar a imagem não apaga a
-- linha do histórico, só anula a referência.
ALTER TABLE pagamento_pix_comprovante
ADD CONSTRAINT fk_ppc_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE SET NULL;

ALTER TABLE pagamento_pix_comprovante
ADD CONSTRAINT fk_ppc_rejeitado_por
    FOREIGN KEY (rejeitado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE compra_devolucao_item
ADD CONSTRAINT fk_cdi_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_devolucao_item
ADD CONSTRAINT fk_cdi_compra_produto_id
    FOREIGN KEY (compra_produto_id)
    REFERENCES compra_produto(id)
    ON DELETE CASCADE;

ALTER TABLE compra_reembolso_comprovante
ADD CONSTRAINT fk_crc_compra_id
    FOREIGN KEY (compra_id)
    REFERENCES compra(id)
    ON DELETE CASCADE;

ALTER TABLE compra_reembolso_comprovante
ADD CONSTRAINT fk_crc_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE SET NULL;

ALTER TABLE compra_reembolso_comprovante
ADD CONSTRAINT fk_crc_enviado_por
    FOREIGN KEY (enviado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_produto_id
    FOREIGN KEY (produto_id)
    REFERENCES produto_venda(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto
ADD CONSTRAINT fk_avaliacao_produto_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto_comentario
ADD CONSTRAINT fk_avaliacao_produto_comentario_avaliacao_produto_id
    FOREIGN KEY (avaliacao_produto_id)
    REFERENCES avaliacao_produto(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_produto_comentario
ADD CONSTRAINT fk_avaliacao_produto_comentario_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id)
    REFERENCES grupo(id)
    ON DELETE CASCADE;

ALTER TABLE avaliacao_vendedor
ADD CONSTRAINT fk_avaliacao_vendedor_comprador_id
    FOREIGN KEY (comprador_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- notificacao FKs (Phase 11a)
ALTER TABLE notificacao
ADD CONSTRAINT fk_notificacao_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE notificacao
ADD CONSTRAINT fk_notificacao_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_sessao_detail_id
    FOREIGN KEY (sessao_detail_id)
    REFERENCES sessao_detail(id)
    ON DELETE CASCADE;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_sessao_id
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_tabela_modificada_id
    FOREIGN KEY (tabela_modificada_id)
    REFERENCES tabela_modificada(id)
    ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_termos_de_uso_id
    FOREIGN KEY (usuario_termos_de_uso_id)
    REFERENCES usuario_termos_de_uso(id)
    ON DELETE SET NULL;

ALTER TABLE user_activity_log
ADD CONSTRAINT fk_user_activity_log_usuario_politica_de_privacidade_id
    FOREIGN KEY (usuario_politica_de_privacidade_id)
    REFERENCES usuario_politica_de_privacidade(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_nome
ADD CONSTRAINT fk_usuario_nome_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- usuario_username_slug: some com a conta (apagamento LGPD leva o histórico);
-- quem registrou vira NULL se a conta do ator for apagada.
ALTER TABLE usuario_username_slug
ADD CONSTRAINT fk_usuario_username_slug_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;
ALTER TABLE usuario_username_slug
ADD CONSTRAINT fk_usuario_username_slug_registrado_por
    FOREIGN KEY (registrado_por)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_added_by
    FOREIGN KEY (added_by) REFERENCES usuario(id) ON DELETE RESTRICT;

ALTER TABLE usuario_social_profile
ADD CONSTRAINT fk_usuario_social_profile_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_added_by
    FOREIGN KEY (added_by) REFERENCES usuario(id) ON DELETE RESTRICT;

ALTER TABLE usuario_whatsapp
ADD CONSTRAINT fk_usuario_whatsapp_deleted_by
    FOREIGN KEY (deleted_by) REFERENCES usuario(id) ON DELETE SET NULL;

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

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

ALTER TABLE login_attempt
ADD CONSTRAINT fk_login_attempt_aparelho_conhecido_id
    FOREIGN KEY (aparelho_conhecido_id)
    REFERENCES usuario_aparelho_conhecido(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_locked_by
    FOREIGN KEY (locked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_lockout
ADD CONSTRAINT fk_usuario_lockout_unlocked_by
    FOREIGN KEY (unlocked_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_forbidden_by
    FOREIGN KEY (forbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE forbidden_device
ADD CONSTRAINT fk_forbidden_device_unforbidden_by
    FOREIGN KEY (unforbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_trusted_by
    FOREIGN KEY (trusted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_trusted_device
ADD CONSTRAINT fk_usuario_trusted_device_untrusted_by
    FOREIGN KEY (untrusted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_forbidden_by
    FOREIGN KEY (forbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE usuario_forbidden_device
ADD CONSTRAINT fk_usuario_forbidden_device_unforbidden_by
    FOREIGN KEY (unforbidden_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

ALTER TABLE two_factor_attempt
ADD CONSTRAINT fk_two_factor_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE two_factor_attempt
ADD CONSTRAINT fk_two_factor_attempt_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE two_factor_email_otp
ADD CONSTRAINT fk_two_factor_email_otp_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE two_factor_recovery
ADD CONSTRAINT fk_two_factor_recovery_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

CREATE INDEX idx_two_factor_recovery_usuario_status ON two_factor_recovery(usuario_id, status);

-- usuario_two_factor_mobile_enabled FKs
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_mobile_enabled
ADD CONSTRAINT fk_utfme_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfme_usuario_id ON usuario_two_factor_mobile_enabled(usuario_id, activated_at DESC);

-- usuario_two_factor_mobile_required FKs
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_mobile_required
ADD CONSTRAINT fk_utfmr_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfmr_usuario_id ON usuario_two_factor_mobile_required(usuario_id, activated_at DESC);

-- usuario_two_factor_email_enabled FKs
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_usuario_id
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_activated_by
    FOREIGN KEY (activated_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE usuario_two_factor_email_enabled
ADD CONSTRAINT fk_utfee_cancelled_by
    FOREIGN KEY (cancelled_by) REFERENCES usuario(id) ON DELETE SET NULL;
CREATE INDEX idx_utfee_usuario_id ON usuario_two_factor_email_enabled(usuario_id, activated_at DESC);

ALTER TABLE password_reset_token
ADD CONSTRAINT fk_password_reset_token_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE password_reset_token
ADD CONSTRAINT fk_password_reset_token_revoked_by
    FOREIGN KEY (revoked_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_device_detail_asking_id
    FOREIGN KEY (device_detail_asking_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE password_reset_attempt
ADD CONSTRAINT fk_password_reset_attempt_device_detail_confirmation_id
    FOREIGN KEY (device_detail_confirmation_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_device_detail_id
    FOREIGN KEY (device_detail_id)
    REFERENCES device_detail(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_password
ADD CONSTRAINT fk_usuario_password_created_by
    FOREIGN KEY (created_by)
    REFERENCES usuario(id)
    ON DELETE RESTRICT;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_endereco_id
    FOREIGN KEY (endereco_id)
    REFERENCES endereco(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_endereco
ADD CONSTRAINT fk_usuario_endereco_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_imagem_id
    FOREIGN KEY (imagem_id)
    REFERENCES imagem(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_imagem
ADD CONSTRAINT fk_usuario_imagem_modified_by
    FOREIGN KEY (modified_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

-- usuario_follow FKs
ALTER TABLE usuario_follow
ADD CONSTRAINT fk_usuario_follow_follower_id
    FOREIGN KEY (follower_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_follow
ADD CONSTRAINT fk_usuario_follow_followed_id
    FOREIGN KEY (followed_id) REFERENCES usuario(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_usuario_follow_follower ON usuario_follow(follower_id);
CREATE INDEX IF NOT EXISTS idx_usuario_follow_followed ON usuario_follow(followed_id);

-- usuario_block FKs
ALTER TABLE compra_bloqueio_comprador
ADD CONSTRAINT fk_compra_bloqueio_comprador_comprador_id
    FOREIGN KEY (comprador_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE compra_bloqueio_comprador
ADD CONSTRAINT fk_compra_bloqueio_comprador_usuario_vendedor_id
    FOREIGN KEY (usuario_vendedor_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE compra_bloqueio_comprador
ADD CONSTRAINT fk_compra_bloqueio_comprador_grupo_vendedor_id
    FOREIGN KEY (grupo_vendedor_id) REFERENCES grupo(id) ON DELETE CASCADE;
ALTER TABLE compra_bloqueio_comprador
ADD CONSTRAINT fk_compra_bloqueio_comprador_criado_por
    FOREIGN KEY (criado_por) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE compra_bloqueio_comprador
ADD CONSTRAINT fk_compra_bloqueio_comprador_compra_id
    FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL;
ALTER TABLE usuario_block
ADD CONSTRAINT fk_usuario_block_blocker_id
    FOREIGN KEY (blocker_id) REFERENCES usuario(id) ON DELETE CASCADE;
ALTER TABLE usuario_block
ADD CONSTRAINT fk_usuario_block_blocked_id
    FOREIGN KEY (blocked_id) REFERENCES usuario(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_usuario_block_blocker ON usuario_block(blocker_id);
CREATE INDEX IF NOT EXISTS idx_usuario_block_blocked ON usuario_block(blocked_id);

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_usuario_id
    FOREIGN KEY (usuario_id)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_funcionalidade_id
    FOREIGN KEY (funcionalidade_id)
    REFERENCES funcionalidade(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_acesso_id
    FOREIGN KEY (acesso_id)
    REFERENCES acesso(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_granted_by
    FOREIGN KEY (granted_by)
    REFERENCES usuario(id)
    ON DELETE CASCADE;

ALTER TABLE usuario_funcionalidade_acesso
ADD CONSTRAINT fk_usuario_funcionalidade_acesso_deleted_by
    FOREIGN KEY (deleted_by)
    REFERENCES usuario(id)
    ON DELETE SET NULL;

-- Run this with: psql $DATABASE_URL -f prisma/migrations/add_performance_indexes.sql

-- UserActivityLog indexes (heavily queried)
CREATE INDEX IF NOT EXISTS idx_user_activity_log_timestamp ON user_activity_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_usuario_timestamp ON user_activity_log(usuario_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_log_device_timestamp ON user_activity_log(device_detail_id, timestamp DESC) WHERE device_detail_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_activity_log_tabela_modificada ON user_activity_log(tabela_modificada_id) WHERE tabela_modificada_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_activity_log_sessao_timestamp ON user_activity_log(sessao_id, timestamp DESC) WHERE sessao_id IS NOT NULL;
COMMENT ON COLUMN user_activity_log.sessao_id IS 'Sessão que fez a requisição (desde 2026-11-03). Filtro "atividade por sessão" no painel de segurança. NULL no histórico anterior e quando a sessão expirada foi apagada.';

-- LoginAttempt indexes
CREATE INDEX IF NOT EXISTS idx_login_attempt_time ON login_attempt(attempt_time DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempt_device_faixa_time ON login_attempt (device_detail_id, ip_faixa, attempt_time DESC) WHERE device_detail_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_login_attempt_aparelho_conhecido_time ON login_attempt (aparelho_conhecido_id, attempt_time DESC) WHERE aparelho_conhecido_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuario_aparelho_conhecido ON usuario_aparelho_conhecido (usuario_id, token_hash);
CREATE INDEX IF NOT EXISTS idx_usuario_aparelho_conhecido_token ON usuario_aparelho_conhecido (token_hash);
CREATE INDEX IF NOT EXISTS idx_login_attempt_usuario_time ON login_attempt(usuario_id, attempt_time DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_login_attempt_success_time ON login_attempt(success, attempt_time DESC);

-- TwoFactorAttempt indexes
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_created ON two_factor_attempt(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_usuario_created ON two_factor_attempt(usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_two_factor_attempt_method_created ON two_factor_attempt(method, created_at DESC) WHERE method IS NOT NULL;

-- SuspiciousActivityLog indexes
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_created ON suspicious_activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_device_created ON suspicious_activity_log(device_detail_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_risk_score ON suspicious_activity_log(risk_score DESC) WHERE risk_score IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_reason ON suspicious_activity_log(reason) WHERE reason IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_reviewed ON suspicious_activity_log(reviewed_by, reviewed_at DESC) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_suspicious_activity_unreviewed ON suspicious_activity_log(created_at DESC) WHERE reviewed_by IS NULL;

-- AutoActionLog indexes
CREATE INDEX IF NOT EXISTS idx_auto_action_log_suspicious_activity ON auto_action_log(suspicious_activity_log_id);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_action_type ON auto_action_log(action_type);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_device ON auto_action_log(device_detail_id);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_usuario ON auto_action_log(usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auto_action_log_action_status ON auto_action_log(action_status);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_executed_at ON auto_action_log(executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_risk_score ON auto_action_log(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_stats ON auto_action_log(action_type, action_status, executed_at);
CREATE INDEX IF NOT EXISTS idx_auto_action_log_reviewed ON auto_action_log(reviewed_by, reviewed_at DESC) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auto_action_log_unreviewed ON auto_action_log(executed_at DESC) WHERE reviewed_by IS NULL;

-- UsuarioLockout indexes
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_usuario_locked_until ON usuario_lockout(usuario_id, locked_until DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_lockout_locked_until ON usuario_lockout(locked_until DESC);

-- Sessao indexes for active session queries
CREATE INDEX IF NOT EXISTS idx_sessao_usuario_revoked ON sessao(usuario_id, revoked);
CREATE INDEX IF NOT EXISTS idx_sessao_expires ON sessao(expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessao_token_lookup ON sessao(token_lookup) WHERE token_lookup IS NOT NULL;

-- ForbiddenDevice indexes
CREATE INDEX IF NOT EXISTS idx_forbidden_device_unforbidden ON forbidden_device(unforbidden);
CREATE INDEX IF NOT EXISTS idx_usuario_forbidden_device_usuario_unforbidden ON usuario_forbidden_device(usuario_id, unforbidden);

-- produto_artesanal indexes
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_created_by ON produto_artesanal(created_by);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_grupo_id ON produto_artesanal(grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_nome_pid ON produto_artesanal_nome(produto_artesanal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_descricao_pid ON produto_artesanal_descricao(produto_artesanal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_imagem_pid ON produto_artesanal_imagem(produto_artesanal_id);
CREATE INDEX IF NOT EXISTS idx_produto_artesanal_public_pid ON produto_artesanal_public(produto_artesanal_id, public_at);

-- Marketplace indexes
CREATE INDEX IF NOT EXISTS idx_produto_grupo_vendedor_id ON produto_venda(grupo_vendedor_id) WHERE grupo_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_usuario_vendedor_id ON produto_venda(usuario_vendedor_id) WHERE usuario_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produto_ativo ON produto_venda(ativo) WHERE ativo = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_destaque ON produto_venda(destaque, created_at DESC) WHERE destaque = TRUE;
CREATE INDEX IF NOT EXISTS idx_produto_created_at ON produto_venda(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_produto_imagem_produto_id ON produto_imagem(produto_id);
CREATE INDEX IF NOT EXISTS idx_produto_imagem_ordem ON produto_imagem(produto_id, ordem);
CREATE INDEX IF NOT EXISTS idx_produto_evento_produto_id ON produto_evento(produto_id, created_at);
CREATE INDEX IF NOT EXISTS idx_atividade_financeira_imagem_atividade ON atividade_financeira_imagem(atividade_financeira_id);
-- atividade indexes
CREATE INDEX IF NOT EXISTS idx_atividade_created_by ON atividade(created_by);
CREATE INDEX IF NOT EXISTS idx_atividade_grupo_id ON atividade(grupo_id) WHERE grupo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_atividade_produto_artesanal_id ON atividade(produto_artesanal_id) WHERE produto_artesanal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_atividade_localizacao_id ON atividade(localizacao_id) WHERE localizacao_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_atividade_public_feed ON atividade(created_at DESC) WHERE visibility = 'public' AND deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_atividade_public_atividade_id ON atividade_public(atividade_id, public_at DESC);
CREATE INDEX IF NOT EXISTS idx_atividade_imagem_atividade_id ON atividade_imagem(atividade_id);
CREATE INDEX IF NOT EXISTS idx_atividade_imagem_ordem ON atividade_imagem(atividade_id, ordem);
CREATE INDEX IF NOT EXISTS idx_atividade_comentario_atividade_id ON atividade_comentario(atividade_id, data_do_comentario DESC NULLS LAST, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trabalho_registro_atividade_id ON trabalho_registro(atividade_id) WHERE atividade_id IS NOT NULL;

-- Public-feed indexes: support "show me public plantings/harvests, newest first"
-- queries. Partial indexes keep them small. The "not denounced" condition is no
-- longer a column (moderation state derives from the `denuncia` table), so it's
-- applied in the query, not the index predicate.

-- Soft-delete filter indexes: fast "active plantios for this plant".

-- Visibility-history lookups (e.g., "show me when a planting was made public").

CREATE INDEX IF NOT EXISTS idx_compra_usuario_comprador_id ON compra(usuario_comprador_id);
CREATE INDEX IF NOT EXISTS idx_compra_status ON compra(status);
CREATE INDEX IF NOT EXISTS idx_compra_timestamp ON compra(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_compra_paid_at ON compra(paid_at DESC) WHERE paid_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_compra_produto_compra_id ON compra_produto(compra_id);
CREATE INDEX IF NOT EXISTS idx_compra_produto_post_id ON compra_produto(post_id);

CREATE INDEX IF NOT EXISTS idx_pagamento_pix_compra_id ON pagamento_pix(compra_id);
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_status ON pagamento_pix(pix_status);
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_txid ON pagamento_pix(txid) WHERE txid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pagamento_pix_end_to_end_id ON pagamento_pix(end_to_end_id) WHERE end_to_end_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_produto_id ON avaliacao_produto(produto_id);
CREATE INDEX IF NOT EXISTS idx_avaliacao_produto_usuario_id ON avaliacao_produto(usuario_id);

CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_usuario_vendedor_id ON avaliacao_vendedor(usuario_vendedor_id) WHERE usuario_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_grupo_vendedor_id ON avaliacao_vendedor(grupo_vendedor_id) WHERE grupo_vendedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_avaliacao_vendedor_comprador_id ON avaliacao_vendedor(comprador_id);

-- TabelaModificada index for activity log joins
CREATE INDEX IF NOT EXISTS idx_tabela_modificada_tabela_id ON tabela_modificada(tabela_id);

ANALYZE user_activity_log;
ANALYZE login_attempt;
ANALYZE two_factor_attempt;
ANALYZE suspicious_activity_log;
ANALYZE auto_action_log;
ANALYZE usuario_lockout;
ANALYZE sessao;
ANALYZE forbidden_device;
ANALYZE tabela_modificada;

-- =============================================================================
-- SEED: funcionalidade & acesso
-- =============================================================================
-- These rows must exist before any grant can be issued.
-- INSERT ... ON CONFLICT DO NOTHING makes this script safe to re-run.

-- Mirror of the authoritative seed next to the CREATE TABLEs above (kept in
-- sync on purpose — this is the block a "just re-seed permissions" copy-paste
-- reaches for, so it must not under-seed).
INSERT INTO acesso (acesso) VALUES
    ('visualizar'),
    ('gerenciar'),
    ('aprovar'),
    ('entregar')
ON CONFLICT (acesso) DO NOTHING;

INSERT INTO funcionalidade (funcionalidade) VALUES
    ('producao'),
    ('seguranca'),
    ('compliance'),
    ('produtos'),
    ('financeiro'),
    ('pessoas'),
    ('perfil'),
    ('moderacao'),
    ('mensalidades'),
    ('entrega_local'),
    ('entrega_correios'),
    ('entrega_retirada'),
    ('compras')
ON CONFLICT (funcionalidade) DO NOTHING;

-- =============================================================================
-- FOREIGN KEYS & INDEXES: geographic context normalization
-- =============================================================================
-- The per-observation 8-column geographic block was extracted into
-- `observacao_localizacao`. clima_id / solo_id FKs now live there; each
-- observation references a location via localizacao_id.
-- =============================================================================

-- solo: moderation FKs
ALTER TABLE solo
ADD CONSTRAINT fk_solo_banned_by
    FOREIGN KEY (banned_by) REFERENCES usuario(id) ON DELETE SET NULL;
ALTER TABLE solo
ADD CONSTRAINT fk_solo_created_by
    FOREIGN KEY (created_by) REFERENCES usuario(id) ON DELETE SET NULL;

-- Lookup-cache FKs (reference-table integrity)
ALTER TABLE clima_lookup_cache
ADD CONSTRAINT fk_clima_lookup_cache_clima_id
    FOREIGN KEY (clima_id) REFERENCES clima(id) ON DELETE CASCADE;
ALTER TABLE solo_lookup_cache
ADD CONSTRAINT fk_solo_lookup_cache_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE CASCADE;

-- observacao_localizacao: clima/solo FKs (one row per observation)
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_clima_id
    FOREIGN KEY (clima_id) REFERENCES clima(id) ON DELETE SET NULL;
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE SET NULL;
ALTER TABLE observacao_localizacao
ADD CONSTRAINT fk_observacao_localizacao_solo_deteccao_id
    FOREIGN KEY (solo_deteccao_id) REFERENCES solo_deteccao(id) ON DELETE SET NULL;

-- solo_deteccao: resolved-classification FK (PronaSolos detection log)
ALTER TABLE solo_deteccao
ADD CONSTRAINT fk_solo_deteccao_solo_id
    FOREIGN KEY (solo_id) REFERENCES solo(id) ON DELETE SET NULL;

-- Indexes
CREATE INDEX idx_observacao_localizacao_clima_id ON observacao_localizacao(clima_id);
CREATE INDEX idx_observacao_localizacao_solo_id  ON observacao_localizacao(solo_id);
CREATE INDEX idx_observacao_localizacao_lat_lon  ON observacao_localizacao(latitude, longitude);

-- clima_previsao_cache: index on expires_at for stale-row eviction sweeps
CREATE INDEX idx_clima_previsao_cache_expires_at ON clima_previsao_cache(expires_at);

-- solo_deteccao: cell lookups, recency sweeps and classification rollups
CREATE INDEX idx_solo_deteccao_lat_lon     ON solo_deteccao(lat_rounded, lon_rounded);
CREATE INDEX idx_solo_deteccao_detected_at ON solo_deteccao(detected_at);
CREATE INDEX idx_solo_deteccao_solo_id     ON solo_deteccao(solo_id);
CREATE INDEX idx_observacao_localizacao_solo_deteccao_id ON observacao_localizacao(solo_deteccao_id);

-- zarc_recomendacao: assessments filter by município, then by crop
CREATE INDEX idx_zarc_recomendacao_municipio ON zarc_recomendacao(municipio_ibge);
CREATE INDEX idx_zarc_recomendacao_crop      ON zarc_recomendacao(zarc_crop_code);

-- municipio: tolerant name lookups from geocoder output
CREATE INDEX idx_municipio_nome_uf ON municipio(nome_normalizado, uf);

-- Web Push: uma assinatura por navegador/dispositivo em que o usuário ativou
-- os avisos (comprovante recebido, pagamento confirmado, lembrete de baixa).
CREATE TABLE push_subscription (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL,
    endpoint VARCHAR(500) NOT NULL UNIQUE,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent VARCHAR(255),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_push_subscription_usuario ON push_subscription (usuario_id);

ALTER TABLE push_subscription
    ADD CONSTRAINT fk_push_subscription_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;

-- Repasse grupo→produtor em lote (rateio das vendas grupo-branded no Pix
-- manual): o admin financeiro paga o acumulado num Pix só, anexa o
-- comprovante (append-only) e o produtor confirma o recebimento.
CREATE TABLE grupo_repasse_lote (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grupo_id UUID NOT NULL,
    -- Favorecido do lote. Chama-se produtor_id por origem histórica; com
    -- `papel = 'entrega'` o favorecido é quem entregou, não quem produziu.
    -- Nullable desde D42: pessoa sem conta recebe por pessoa_id.
    produtor_id UUID,
    pessoa_id UUID,
    valor DECIMAL(14,2) NOT NULL,
    observacao TEXT,
    pago_por UUID NOT NULL,
    pago_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    confirmado_em TIMESTAMP(3),
    papel VARCHAR(20) NOT NULL DEFAULT 'produtor'
        CHECK (papel IN ('produtor', 'entrega')),
    -- Auditoria do Pix do lote: copia-e-cola gerado no ato do pagamento e a
    -- KEY do PNG do QR no bucket privado (qrcodes/repasses/). Nulos quando o
    -- favorecido não tinha chave Pix ou o upload falhou (best-effort).
    qr_code_text TEXT,
    qr_code_key VARCHAR(500),
    -- Lote contestado (todo comprovante recusado) que foi PAGO DE NOVO: as
    -- linhas do ledger passaram para o lote novo e este fica como histórico,
    -- apontando para quem o substituiu. Some das listas; seus comprovantes
    -- (recusados) aparecem no lote novo como "de um pagamento anterior".
    substituido_por UUID,
    -- "Não recebi": o favorecido contesta um lote SEM comprovante próprio (o
    -- grupo registrou o pagamento e nada caiu). Um comprovante enviado depois
    -- disso, não recusado, levanta a contestação; confirmar também.
    contestado_em TIMESTAMP(3),
    contestado_motivo VARCHAR(500),
    CONSTRAINT ck_grupo_repasse_lote_favorecido CHECK (produtor_id IS NOT NULL OR pessoa_id IS NOT NULL)
);

COMMENT ON COLUMN grupo_repasse_lote.qr_code_text IS 'Copia-e-cola Pix gerado para este lote no ato do pagamento (auditoria).';
COMMENT ON COLUMN grupo_repasse_lote.qr_code_key IS 'KEY do PNG do QR no bucket PRIVADO (qrcodes/repasses/); leitura só via proxy autenticado.';
COMMENT ON COLUMN grupo_repasse_lote.contestado_em IS 'Favorecido disse "não recebi" num lote sem comprovante próprio; comprovante posterior não recusado levanta.';
COMMENT ON COLUMN grupo_repasse_lote.substituido_por IS 'Lote que substituiu este (pago de novo após contestação). Não nulo = histórico, fora das listas.';

CREATE INDEX idx_grupo_repasse_lote_grupo ON grupo_repasse_lote (grupo_id, pago_em DESC);
CREATE INDEX idx_grupo_repasse_lote_produtor ON grupo_repasse_lote (produtor_id, confirmado_em);
CREATE INDEX idx_grupo_repasse_lote_substituido ON grupo_repasse_lote (substituido_por) WHERE substituido_por IS NOT NULL;

CREATE TABLE grupo_repasse_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lote_id UUID NOT NULL,
    imagem_id UUID NOT NULL,
    enviado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    rejeitado_em TIMESTAMP(3),
    rejeitado_por UUID,
    motivo VARCHAR(500)
);

CREATE INDEX idx_grupo_repasse_comprovante_lote ON grupo_repasse_comprovante (lote_id, enviado_em DESC);

ALTER TABLE repasse ADD COLUMN lote_id UUID;
CREATE INDEX idx_repasse_lote ON repasse (lote_id);

ALTER TABLE grupo_repasse_lote
    ADD CONSTRAINT fk_grupo_repasse_lote_grupo FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE;
ALTER TABLE grupo_repasse_lote
    ADD CONSTRAINT fk_grupo_repasse_lote_produtor FOREIGN KEY (produtor_id) REFERENCES usuario (id) ON DELETE CASCADE;
ALTER TABLE grupo_repasse_lote
    ADD CONSTRAINT fk_grupo_repasse_lote_substituido FOREIGN KEY (substituido_por) REFERENCES grupo_repasse_lote (id) ON DELETE SET NULL;
ALTER TABLE grupo_repasse_comprovante
    ADD CONSTRAINT fk_grupo_repasse_comprovante_lote FOREIGN KEY (lote_id) REFERENCES grupo_repasse_lote (id) ON DELETE CASCADE;
ALTER TABLE repasse
    ADD CONSTRAINT fk_repasse_lote FOREIGN KEY (lote_id) REFERENCES grupo_repasse_lote (id) ON DELETE SET NULL;

-- ── Pessoas do grupo e responsável (D42, 2026-09-03) ────────────────────────
ALTER TABLE grupo_pessoa
    ADD CONSTRAINT fk_grupo_pessoa_grupo FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE;
ALTER TABLE grupo_pessoa
    ADD CONSTRAINT fk_grupo_pessoa_usuario FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE grupo_pessoa
    ADD CONSTRAINT fk_grupo_pessoa_created_by FOREIGN KEY (created_by) REFERENCES usuario (id) ON DELETE CASCADE;
ALTER TABLE grupo_pessoa
    ADD CONSTRAINT fk_grupo_pessoa_deleted_by FOREIGN KEY (deleted_by) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE grupo_pessoa_pix_historico
    ADD CONSTRAINT fk_grupo_pessoa_pix_historico_pessoa FOREIGN KEY (pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE CASCADE;
ALTER TABLE grupo_pessoa_pix_historico
    ADD CONSTRAINT fk_grupo_pessoa_pix_historico_registrado_por FOREIGN KEY (registrado_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_excluido_por FOREIGN KEY (excluido_por) REFERENCES usuario (id) ON DELETE SET NULL;
CREATE INDEX idx_produto_venda_excluido ON produto_venda (grupo_vendedor_id, excluido_em DESC) WHERE excluido_em IS NOT NULL;

ALTER TABLE produto_artesanal
    ADD CONSTRAINT fk_produto_artesanal_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
ALTER TABLE atividade_financeira
    ADD CONSTRAINT fk_atividade_financeira_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
ALTER TABLE atividade_avulsa
    ADD CONSTRAINT fk_atividade_avulsa_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
ALTER TABLE atividade
    ADD CONSTRAINT fk_atividade_responsavel FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
CREATE INDEX idx_produto_artesanal_responsavel ON produto_artesanal (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
CREATE INDEX idx_produto_venda_responsavel ON produto_venda (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
CREATE INDEX idx_atividade_financeira_responsavel ON atividade_financeira (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
CREATE INDEX idx_atividade_avulsa_responsavel ON atividade_avulsa (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
CREATE INDEX idx_atividade_responsavel ON atividade (responsavel_pessoa_id) WHERE responsavel_pessoa_id IS NOT NULL;
COMMENT ON COLUMN atividade.responsavel_pessoa_id IS 'De quem é a produção (grupo_pessoa); NULL = do grupo. Nasce herdando a dona do produto; trocável por PUT /atividades/:id/responsavel (2026-10-14).';

COMMENT ON COLUMN atividade_avulsa.responsavel_pessoa_id IS 'De quem é a atividade avulsa (grupo_pessoa); NULL = do grupo. Só com grupo_id. Lançamentos sem responsável próprio herdam este no filtro "de quem é" (2026-10-14).';

COMMENT ON COLUMN produto_venda.responsavel_pessoa_id IS 'De quem é o anúncio (grupo_pessoa); NULL = de quem publicou (dado antigo; ver do_grupo). Decide o quinhão do split. Distinto de usuario_vendedor_id (quem publicou).';
COMMENT ON COLUMN produto_venda.do_grupo IS 'Anúncio do grupo (2026-10-20): sem produtor — a venda inteira fica com o grupo, não gera quinhão nem repasse. responsavel_pessoa_id NULL sem esta flag é dado antigo = de quem publicou.';
COMMENT ON COLUMN produto_artesanal.responsavel_pessoa_id IS 'De quem é o produto (grupo_pessoa); NULL = do grupo. Distinto de created_by.';
COMMENT ON COLUMN atividade_financeira.responsavel_pessoa_id IS 'De quem é o lançamento (grupo_pessoa); NULL = do grupo. Distinto de created_by.';

ALTER TABLE produto_venda_responsavel_historico
    ADD CONSTRAINT fk_pv_responsavel_historico_produto FOREIGN KEY (produto_id) REFERENCES produto_venda (id) ON DELETE CASCADE;
ALTER TABLE produto_venda_responsavel_historico
    ADD CONSTRAINT fk_pv_responsavel_historico_pessoa FOREIGN KEY (responsavel_pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE SET NULL;
ALTER TABLE produto_venda_responsavel_historico
    ADD CONSTRAINT fk_pv_responsavel_historico_registrado_por FOREIGN KEY (registrado_por) REFERENCES usuario (id) ON DELETE SET NULL;

-- Repasse a pessoa do grupo (com ou sem conta). RESTRICT: pessoa some por
-- soft delete; o ledger nunca perde o favorecido.
ALTER TABLE repasse
    ADD CONSTRAINT fk_repasse_pessoa FOREIGN KEY (pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE RESTRICT;
ALTER TABLE grupo_repasse_lote
    ADD CONSTRAINT fk_grupo_repasse_lote_pessoa FOREIGN KEY (pessoa_id) REFERENCES grupo_pessoa (id) ON DELETE RESTRICT;
CREATE INDEX idx_grupo_repasse_lote_pessoa ON grupo_repasse_lote (pessoa_id, confirmado_em) WHERE pessoa_id IS NOT NULL;

-- ── Privileged operator action audit (BE-04 / BE-14) ──────────────────────────
-- Also shipped as banco_de_dados/migracao_admin_action_log.sql for existing DBs.
CREATE TABLE IF NOT EXISTS admin_action_log (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id     UUID NOT NULL REFERENCES usuario (id) ON DELETE RESTRICT,
    action       VARCHAR(64) NOT NULL,
    target_type  VARCHAR(64),
    target_id    VARCHAR(255),
    reason       VARCHAR(500),
    metadata     JSONB,
    ip_address   VARCHAR(64),
    created_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS admin_action_log_admin_created_idx ON admin_action_log (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_action_log_target_idx ON admin_action_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS admin_action_log_created_idx ON admin_action_log (created_at DESC);

-- ── Security-console index tuning (BE-08) ─────────────────────────────────────
-- Also shipped as banco_de_dados/migracao_security_indexes.sql for existing DBs.
CREATE INDEX IF NOT EXISTS device_detail_fingerprint_hash_idx ON device_detail (fingerprint_hash);
CREATE INDEX IF NOT EXISTS password_reset_attempt_attempted_at_idx ON password_reset_attempt (attempted_at DESC);
CREATE INDEX IF NOT EXISTS password_reset_attempt_asking_device_idx ON password_reset_attempt (device_detail_asking_id);
CREATE INDEX IF NOT EXISTS sessao_detail_device_idx ON sessao_detail (device_detail_id);
CREATE INDEX IF NOT EXISTS usuario_trusted_device_device_idx ON usuario_trusted_device (device_detail_id);
CREATE INDEX IF NOT EXISTS usuario_trusted_device_user_device_idx ON usuario_trusted_device (usuario_id, device_detail_id);
CREATE INDEX IF NOT EXISTS usuario_nome_user_ts_idx ON usuario_nome (usuario_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS tabela_modificada_tabela_idx ON tabela_modificada (tabela_id);
CREATE INDEX IF NOT EXISTS sessao_revoked_at_idx ON sessao (revoked_at DESC);
CREATE INDEX IF NOT EXISTS sessao_device_idx ON sessao (device_detail_id);
CREATE INDEX IF NOT EXISTS usuario_forbidden_device_device_idx ON usuario_forbidden_device (device_detail_id);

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

-- ── security_alert_historico ───────────────────────────────────────────────────
--
-- Os cards da aba "Alertas de segurança" são CALCULADOS na hora, a partir de
-- suspicious_activity_log, auto_action_log, ip_block e usuario, e somem sozinhos
-- quando a condição passa (linha revisada, bloqueio vencido, quarentena
-- liberada). Sem esta tabela não há como responder "o que foi alertado na
-- semana passada e o que se fez a respeito".
--
-- Cada linha é um EPISÓDIO de alerta: nasce na primeira vez que o alerta é
-- calculado (primeira_vez_em), é atualizada a cada recálculo em que ainda
-- aparece (ultima_vez_em, vezes_visto, texto/metadata atuais) e é encerrada
-- quando deixa de aparecer (encerrado_em + motivo). A mesma chave pode voltar
-- depois de encerrada: é outro episódio, outra linha.
--
-- Sem FK para as tabelas de origem de propósito: auditoria tem que sobreviver
-- à limpeza/retenção das tabelas de log.
-- Também em banco_de_dados/migracao_2026-10-08_security_alert_historico.sql.
CREATE TABLE IF NOT EXISTS security_alert_historico (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chave            VARCHAR(300) NOT NULL,
    tipo             VARCHAR(40)  NOT NULL,
    severidade       VARCHAR(10)  NOT NULL CHECK (severidade IN ('critical', 'warning', 'info')),
    titulo           VARCHAR(300) NOT NULL,
    descricao        TEXT         NOT NULL,
    related_table    VARCHAR(64),
    related_id       VARCHAR(255),
    metadata         JSONB,
    primeira_vez_em  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ultima_vez_em    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    vezes_visto      INTEGER      NOT NULL DEFAULT 1,
    encerrado_em     TIMESTAMP(3),
    encerrado_motivo VARCHAR(40)
        CHECK (encerrado_motivo IS NULL OR encerrado_motivo IN ('revisado', 'condicao_passou'))
);
CREATE UNIQUE INDEX IF NOT EXISTS security_alert_historico_aberto_uidx
    ON security_alert_historico (chave) WHERE encerrado_em IS NULL;
CREATE INDEX IF NOT EXISTS security_alert_historico_periodo_idx
    ON security_alert_historico (primeira_vez_em DESC, ultima_vez_em DESC);
CREATE INDEX IF NOT EXISTS security_alert_historico_tipo_idx
    ON security_alert_historico (tipo, primeira_vez_em DESC);
COMMENT ON TABLE security_alert_historico IS 'Episódios dos alertas de segurança calculados (aba Alertas): nasce ao aparecer, atualiza enquanto aparece, encerra ao sumir (revisado/condição passou). Append-only, sem FK: auditoria sobrevive à retenção dos logs.';
COMMENT ON COLUMN security_alert_historico.chave IS 'Identidade do alerta: tipo + referência (razão+usuário/aparelho, id da ação, id do bloqueio, usuário+data da quarentena, IP+fingerprint). Única entre os episódios abertos.';
COMMENT ON COLUMN security_alert_historico.encerrado_motivo IS 'revisado = alguém marcou a atividade como revisada; condicao_passou = o alerta deixou de ser calculado (bloqueio venceu/estendido, quarentena liberada, janela de tempo passou, ação re-executada).';

-- ── conta_exclusao_historico ───────────────────────────────────────────────────
-- Trilha append-only do ciclo de exclusão/recuperação de conta (D57). Fora da
-- poda de logs: acompanha os dados fiscais (6 anos).
-- Também em banco_de_dados/migracao_2026-10-10_conta_exclusao_historico.sql.
CREATE TABLE IF NOT EXISTS conta_exclusao_historico (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id           UUID NOT NULL,
    evento               VARCHAR(40) NOT NULL
        CHECK (evento IN ('exclusao_solicitada', 'exclusao_cancelada', 'exclusao_executada',
                          'fiscal_retido', 'conta_anterior_vinculada', 'historico_recuperado_por',
                          'fiscal_purgado')),
    -- NULL = sistema (varredura diária).
    ator_id              UUID,
    -- A outra conta do vínculo (antiga ↔ nova), quando houver.
    conta_relacionada_id UUID,
    ip                   VARCHAR(45),
    detalhe              TEXT,
    metadata             JSONB,
    criado_em            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_conta_exclusao_historico_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_conta_exclusao_historico_ator
        FOREIGN KEY (ator_id) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT fk_conta_exclusao_historico_relacionada
        FOREIGN KEY (conta_relacionada_id) REFERENCES usuario(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_conta_exclusao_historico_usuario
    ON conta_exclusao_historico (usuario_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_conta_exclusao_historico_relacionada
    ON conta_exclusao_historico (conta_relacionada_id);

-- D81 (2026-11-01): trilha de MODERAÇÃO, append-only. Uma linha por decisão
-- sobre anúncio, conta ou documento: o que, quem, quando, por quê e de que
-- denúncia veio. usuario_id/produto_id ligam ao atingido (SET NULL: a linha
-- sobrevive à exclusão). A linha do tempo junta com produto_evento, denuncia,
-- eventos de autorização e a suspensão (admin_action_log).
CREATE TABLE moderacao_evento (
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
CREATE INDEX idx_moderacao_evento_alvo ON moderacao_evento (alvo_tipo, alvo_id, registrado_em DESC);
CREATE INDEX idx_moderacao_evento_usuario ON moderacao_evento (usuario_id, registrado_em DESC);
CREATE INDEX idx_moderacao_evento_produto ON moderacao_evento (produto_id, registrado_em DESC);
COMMENT ON TABLE moderacao_evento IS 'D81: trilha de moderação append-only (decisões sobre anúncios, contas e documentos) — base da linha do tempo por alvo.';

-- D179 (2026-12-27): liberações sobre o teto de vendas pagas e não entregues.
CREATE TABLE venda_teto_liberacao (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_vendedor_id UUID,
    grupo_vendedor_id   UUID,
    comprador_id        UUID,
    valor               NUMERIC(14, 2),
    pedido_em           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    liberado_por        UUID,
    liberado_em         TIMESTAMP(3),
    encerrado_em        TIMESTAMP(3),
    compra_id           UUID,
    CHECK ((usuario_vendedor_id IS NOT NULL)::int + (grupo_vendedor_id IS NOT NULL)::int = 1),
    CHECK ((comprador_id IS NULL) = (valor IS NULL)),
    CONSTRAINT fk_venda_teto_usuario_vendedor FOREIGN KEY (usuario_vendedor_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_grupo_vendedor FOREIGN KEY (grupo_vendedor_id) REFERENCES grupo(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_comprador FOREIGN KEY (comprador_id) REFERENCES usuario(id) ON DELETE CASCADE,
    CONSTRAINT fk_venda_teto_liberado_por FOREIGN KEY (liberado_por) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT fk_venda_teto_compra FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE SET NULL
);
CREATE INDEX idx_venda_teto_usuario ON venda_teto_liberacao (usuario_vendedor_id);
CREATE INDEX idx_venda_teto_grupo ON venda_teto_liberacao (grupo_vendedor_id);
CREATE INDEX idx_venda_teto_comprador ON venda_teto_liberacao (comprador_id);
CREATE INDEX idx_venda_teto_compra ON venda_teto_liberacao (compra_id);
COMMENT ON TABLE venda_teto_liberacao IS 'D179: liberações da moderação sobre o teto de vendas pagas e não entregues (tirar o teto de quem vende; liberar um pedido grande).';

-- Índices nas chaves estrangeiras de "buscar os filhos pelo pai" que não tinham
-- nenhum (2026-11-13, migracao_2026-11-13_indices_em_chaves_estrangeiras.sql).
-- O Postgres não cria índice em chave estrangeira sozinho.
CREATE INDEX IF NOT EXISTS idx_produto_titulo_produto_id_fk ON produto_titulo (produto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_produto_descricao_produto_id_fk ON produto_descricao (produto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_produto_preco_unitario_produto_unidade_tipo_id_fk ON produto_preco_unitario (produto_unidade_tipo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_bio_usuario_id_fk ON usuario_bio (usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_grupo_bio_grupo_id_fk ON grupo_bio (grupo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_password_usuario_id_fk ON usuario_password (usuario_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usuario_termos_de_uso_usuario_id_fk ON usuario_termos_de_uso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_politica_de_privacidade_usuario_id_fk ON usuario_politica_de_privacidade (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_funcionalidade_acesso_usuario_id_fk ON usuario_funcionalidade_acesso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_usuario_funcionalidade_acesso_usuario_id_fk ON grupo_usuario_funcionalidade_acesso (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_pessoa_usuario_id_fk ON grupo_pessoa (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_endereco_usuario_id_fk ON usuario_endereco (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_whatsapp_usuario_id_fk ON usuario_whatsapp (usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_social_profile_usuario_id_fk ON usuario_social_profile (usuario_id);
CREATE INDEX IF NOT EXISTS idx_grupo_endereco_grupo_id_fk ON grupo_endereco (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_whatsapp_grupo_id_fk ON grupo_whatsapp (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_social_profile_grupo_id_fk ON grupo_social_profile (grupo_id);
CREATE INDEX IF NOT EXISTS idx_grupo_ou_usuario_fornece_produto_id_fk ON grupo_ou_usuario_fornece (produto_id);
CREATE INDEX IF NOT EXISTS idx_compra_usuario_vendedor_id_fk ON compra (usuario_vendedor_id);
CREATE INDEX IF NOT EXISTS idx_compra_grupo_vendedor_id_fk ON compra (grupo_vendedor_id);
CREATE INDEX IF NOT EXISTS idx_repasse_usuario_id_fk ON repasse (usuario_id);
CREATE INDEX IF NOT EXISTS idx_repasse_grupo_id_fk ON repasse (grupo_id);
CREATE INDEX IF NOT EXISTS idx_repasse_pessoa_id_fk ON repasse (pessoa_id);
CREATE INDEX IF NOT EXISTS idx_card_historico_usuario_id_fk ON card_historico (usuario_id);
CREATE INDEX IF NOT EXISTS idx_card_historico_grupo_id_fk ON card_historico (grupo_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_sessao_id_fk ON sessao_detail (sessao_id);
CREATE INDEX IF NOT EXISTS idx_sessao_detail_usuario_id_fk ON sessao_detail (usuario_id);
CREATE INDEX IF NOT EXISTS idx_sessao_ip_log_sessao_id_fk ON sessao_ip_log (sessao_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_token_usuario_id_fk ON password_reset_token (usuario_id);
CREATE INDEX IF NOT EXISTS idx_two_factor_email_otp_usuario_id_fk ON two_factor_email_otp (usuario_id);

-- Um só repasse de ENTREGA por compra (o frete é custo único da compra).
-- 2026-11-13, migracao_2026-11-13_repasse_entrega_unica.sql.
CREATE UNIQUE INDEX IF NOT EXISTS uq_repasse_entrega_unica ON repasse (compra_id) WHERE papel = 'entrega';

-- Chave de envio (2026-11-13, migracao_2026-11-13_chave_de_envio.sql): o mesmo
-- formulário enviado duas vezes não grava dois lançamentos.
ALTER TABLE atividade_financeira ADD COLUMN IF NOT EXISTS chave_envio UUID;
ALTER TABLE trabalho_registro ADD COLUMN IF NOT EXISTS chave_envio UUID;
CREATE UNIQUE INDEX IF NOT EXISTS uq_atividade_financeira_chave_envio ON atividade_financeira (created_by, chave_envio) WHERE chave_envio IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_trabalho_registro_chave_envio ON trabalho_registro (created_by, chave_envio) WHERE chave_envio IS NOT NULL;
COMMENT ON COLUMN atividade_financeira.chave_envio IS 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).';
COMMENT ON COLUMN trabalho_registro.chave_envio IS 'Código gerado pela tela a cada formulário aberto: o mesmo envio repetido não grava duas vezes (2026-11-13).';

-- Registro único de E2E nas duas pernas (2026-11-13, migracao_2026-11-13_pix_e2e_usado.sql).
CREATE TABLE IF NOT EXISTS pix_e2e_usado (
    e2e_id VARCHAR(32) PRIMARY KEY,
    compra_id UUID NOT NULL,
    perna VARCHAR(10) NOT NULL,
    criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pix_e2e_usado_compra FOREIGN KEY (compra_id) REFERENCES compra(id) ON DELETE CASCADE,
    CONSTRAINT ck_pix_e2e_usado_perna CHECK (perna IN ('pagamento', 'reembolso'))
);
CREATE INDEX IF NOT EXISTS idx_pix_e2e_usado_compra ON pix_e2e_usado (compra_id);
COMMENT ON TABLE pix_e2e_usado IS 'Registro único de identificadores Pix (E2E) informados: um E2E vale para UM pedido e UMA perna (pagamento do comprador ou reembolso do vendedor). A chave primária é quem garante, no banco, que o mesmo E2E não aparece num pagamento e num reembolso de pedidos diferentes (2026-11-13).';

-- Mensalidade de quem vende (D93, 2026-11-18, migracao_2026-11-18_mensalidade.sql).
CREATE TABLE mensalidade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Exatamente um dos dois: o cliente.
    usuario_id UUID,
    grupo_id UUID,
    -- teste = primeiro mês; paga = Pix conferido; cortesia = dispensa da operadora
    tipo VARCHAR(10) NOT NULL,
    meses INTEGER NOT NULL DEFAULT 1,
    -- O que entrou de fato (0 em teste e cortesia).
    valor_centavos INTEGER NOT NULL DEFAULT 0,
    -- O que o período custaria pela tabela do dia (NULL = preço ainda não definido).
    valor_tabela_centavos INTEGER,
    valido_de TIMESTAMP(3) NOT NULL,
    valido_ate TIMESTAMP(3) NOT NULL,
    motivo VARCHAR(300),
    -- Quem registrou (NULL = o sistema, no mês de teste).
    marcado_por UUID,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL)),
    CHECK (tipo IN ('teste', 'paga', 'cortesia')),
    CHECK (meses BETWEEN 1 AND 12),
    CHECK (valido_ate > valido_de)
);
CREATE INDEX idx_mensalidade_usuario ON mensalidade (usuario_id, valido_ate DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_mensalidade_grupo ON mensalidade (grupo_id, valido_ate DESC) WHERE grupo_id IS NOT NULL;
-- Um mês de teste por cliente, para sempre.
CREATE UNIQUE INDEX uq_mensalidade_teste_usuario ON mensalidade (usuario_id) WHERE tipo = 'teste' AND usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_mensalidade_teste_grupo ON mensalidade (grupo_id) WHERE tipo = 'teste' AND grupo_id IS NOT NULL;
COMMENT ON TABLE mensalidade IS 'D93: períodos da mensalidade de quem vende (pessoa ou grupo). Append-only: teste (1º mês), paga (Pix conferido pela operadora) ou cortesia. A situação é derivada da linha de maior valido_ate.';

CREATE TABLE mensalidade_comprovante (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID,
    grupo_id UUID,
    -- O valor da tabela no dia do envio (o que a pessoa viu para pagar).
    valor_centavos INTEGER NOT NULL DEFAULT 0,
    observacao VARCHAR(300),
    imagem_id UUID NOT NULL,
    enviado_por UUID NOT NULL,
    -- pendente | confirmado | recusado
    status VARCHAR(12) NOT NULL DEFAULT 'pendente',
    mensalidade_id UUID,
    decidido_por UUID,
    decidido_em TIMESTAMP(3),
    motivo_recusa VARCHAR(300),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((usuario_id IS NOT NULL) <> (grupo_id IS NOT NULL)),
    CHECK (status IN ('pendente', 'confirmado', 'recusado'))
);
CREATE INDEX idx_mensalidade_comprovante_status ON mensalidade_comprovante (status, created_at DESC);
CREATE INDEX idx_mensalidade_comprovante_usuario ON mensalidade_comprovante (usuario_id, created_at DESC) WHERE usuario_id IS NOT NULL;
CREATE INDEX idx_mensalidade_comprovante_grupo ON mensalidade_comprovante (grupo_id, created_at DESC) WHERE grupo_id IS NOT NULL;
-- Um comprovante aguardando conferência por cliente.
CREATE UNIQUE INDEX uq_mensalidade_comprovante_pendente_usuario ON mensalidade_comprovante (usuario_id) WHERE status = 'pendente' AND usuario_id IS NOT NULL;
CREATE UNIQUE INDEX uq_mensalidade_comprovante_pendente_grupo ON mensalidade_comprovante (grupo_id) WHERE status = 'pendente' AND grupo_id IS NOT NULL;
COMMENT ON TABLE mensalidade_comprovante IS 'D93: comprovante do Pix da mensalidade. pendente → confirmado (gera a linha em mensalidade) ou recusado (com motivo). Arquivo no bucket privado, lido pelo proxy autenticado.';

CREATE TABLE mensalidade_preco (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- usuario = quem vende sozinho; grupo = o grupo
    alvo VARCHAR(8) NOT NULL,
    valor_centavos INTEGER NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (alvo IN ('usuario', 'grupo')),
    CHECK (valor_centavos >= 0)
);
CREATE INDEX idx_mensalidade_preco_alvo ON mensalidade_preco (alvo, created_at DESC);
COMMENT ON TABLE mensalidade_preco IS 'D93: tabela de preços da mensalidade, append-only. Vale a linha mais nova de cada alvo; sem linha, o preço ainda não foi definido.';

-- ───────────────────────────────────────────────────────────────────────────
-- Chaves estrangeiras que faltavam (2026-12-20,
-- migracao_2026-12-20_chaves_estrangeiras_que_faltavam.sql). CASCADE onde a
-- linha só existe por causa do dono; SET NULL onde a coluna diz quem fez algo.
-- SEM chave de propósito: mensalidade*, grupo_repasse_lote.pago_por e
-- grupo_repasse_comprovante (registro financeiro: sobrevive a qualquer
-- apagamento de conta), vitrine_visita, e as colunas que apontam para
-- "qualquer tabela" ou para fora do sistema.
-- ───────────────────────────────────────────────────────────────────────────
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_imagem_id FOREIGN KEY (imagem_id) REFERENCES imagem (id) ON DELETE CASCADE;
ALTER TABLE usuario_identidade
    ADD CONSTRAINT fk_usuario_identidade_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE atividade_financeira
    ADD CONSTRAINT fk_atividade_financeira_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE SET NULL;
ALTER TABLE carrinho_item
    ADD CONSTRAINT fk_carrinho_item_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;
ALTER TABLE entrega_local_cidade
    ADD CONSTRAINT fk_entrega_local_cidade_usuario_id FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE;
ALTER TABLE entrega_local_cidade
    ADD CONSTRAINT fk_entrega_local_cidade_grupo_id FOREIGN KEY (grupo_id) REFERENCES grupo (id) ON DELETE CASCADE;
ALTER TABLE feirinha_confiada
    ADD CONSTRAINT fk_feirinha_confiada_created_by FOREIGN KEY (created_by) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE feirinha_confiada
    ADD CONSTRAINT fk_feirinha_confiada_cortada_por FOREIGN KEY (cortada_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE anuncio_federado
    ADD CONSTRAINT fk_anuncio_federado_oculto_por FOREIGN KEY (oculto_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE compra_bloqueio_comprador
    ADD CONSTRAINT fk_compra_bloqueio_comprador_revogado_por FOREIGN KEY (revogado_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE usuario_vendedor_autorizacao
    ADD CONSTRAINT fk_usuario_vendedor_autorizacao_documento_pedido_por FOREIGN KEY (documento_pedido_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE grupo_vendedor_autorizacao
    ADD CONSTRAINT fk_grupo_vendedor_autorizacao_documento_pedido_por FOREIGN KEY (documento_pedido_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_aprovado_por FOREIGN KEY (aprovado_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE produto_venda
    ADD CONSTRAINT fk_produto_venda_reprovado_por FOREIGN KEY (reprovado_por) REFERENCES usuario (id) ON DELETE SET NULL;
ALTER TABLE usuario
    ADD CONSTRAINT fk_usuario_compra_bloqueada_por FOREIGN KEY (compra_bloqueada_por) REFERENCES usuario (id) ON DELETE SET NULL;
