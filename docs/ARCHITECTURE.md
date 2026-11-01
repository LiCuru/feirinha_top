# Feirinha de Sementes — Architecture Documentation

> **Revisado em 2026-11-01 (D78/D79):** a mensalidade, a conta da plataforma com API Pix (Mercado Pago), a afiliação e a tela `/financeiro` saíram; o serviço é gratuito e as finanças do grupo da plataforma são abertas para consulta. Trechos abaixo que citam assinatura/mensalidade são históricos — ver `DECISION_LOG.md` D78 e D79.

> Revisado em 2026-09-10: stack, árvore de pastas, famílias de rotas, estrutura do frontend, entidades do banco, pipeline de segurança e infraestrutura atualizados para o estado atual (452 rotas, serviços por domínio, `atividade`/`atividade_financeira`, lente de grupo, R2, sem cluster/staging); a seção de avaliação virou registro de jan/2026 com o status de cada item.
> Revisado em 2026-09-11: as seções de frontend, entidades do banco, pipeline de segurança, infraestrutura/CI e a avaliação ainda estavam no texto de jan/2026 — reescritas conforme `frontend/src/router.ts` (27 views, 13 stores), `schema.prisma`, `API/src/index.ts` (ordem real dos middlewares; não há Helmet) e `.github/workflows/ci-cd.yml`.

## Overview

Feirinha de Sementes is a farmer's market / agribusiness platform supporting user accounts, production records (plants, activities, hours, expenses), group management (people, permissions, payouts), product listings, marketplace transactions (manual Pix, no PSP), and admin security/moderation tooling. It is built as a monorepo (pnpm workspace) containing a Node.js REST API and a Vue 3 SPA.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Backend runtime | Node.js 22 (`node:22-alpine` image; `API/.nvmrc` still says 18.18), Express 4.22, TypeScript 5.9 |
| Database | PostgreSQL 18, Prisma 6.19 as query client only — the schema is applied from `API/banco_de_dados/criacao_das_tabelas.sql` (138 tables), not from Prisma migrations |
| Security headers | Set by hand in `index.ts` (X-Frame-Options, CSP, HSTS in prod…); `helmet` is in `package.json` but not used |
| Authentication | Database-backed sessions (`sessao` table; token sent as `Authorization: Bearer` or `session` cookie), TOTP 2FA (speakeasy), email OTP, "Entrar com Google" (google-auth-library). Passwords: Argon2id over HMAC(PASSWORD_PEPPER) (`a2p$` prefix); legacy bcrypt hashes migrate on login. Session/reset tokens hashed with Argon2id + pepper |
| File storage | S3-compatible bucket via `@aws-sdk/client-s3` — Cloudflare R2 today (env vars keep the `SPACES_*` names; path-style forced for R2); private bucket for identity documents / receipts |
| Email | Nodemailer (SMTP), Resend |
| Content moderation | Sightengine AI (images), Cloudflare Turnstile (CAPTCHA) |
| Payments | Manual Pix with receipt upload (`pixManualService`) — the only mode; the platform never holds the money (Efí integration removed 2026-10-12); seller monthly subscription (`assinatura`) instead of commission |
| Push / realtime | web-push (VAPID) and Server-Sent Events (`GET /auth/stream`) |
| Frontend framework | Vue 3.5, Vite 6.4, TypeScript 5.9, Vue Router 4 |
| State management | Pinia 3 |
| UI library | Naive UI 2.44 (PrimeVue still listed in package.json but unused) |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`), Sass (older views use indented `lang="sass"`) |
| Charts / analytics | ECharts via vue-echarts; PostHog (optional, `VITE_POSTHOG_KEY`). `vite-ssg` is in package.json but not used |
| Testing (API) | Jest 30 + Supertest against a real Postgres test DB (`ecde_db_test`, rebuilt by `API/scripts/pretest.sh`) |
| Testing (frontend) | Vitest 4, Testing Library |
| Package manager | pnpm workspace pinned via Corepack (`pnpm@10.34.3`), `ignore-scripts=true`, 7-day `minimum-release-age` (see `ONBOARDING.md`) |
| Containerization | Docker, Docker Compose (`compose.yaml` for dev; `deploy/vps/compose.yaml` + Caddy for the pilot VPS) |
| Orchestration | Kubernetes manifests kept in `k8s/staging/` — **no cluster or staging environment exists today**; the only environment is the local dev stack, exposed to first real users through a Cloudflare tunnel. A Hostinger KVM 1 VPS is planned for the 2027 pilot (`docs/DEPLOY_VPS.md`) |
| CI/CD | GitHub Actions: `ci-cd.yml` (API tests, frontend tests, dependency audit, image build on `main`), `deploy-vps.yml` (manual dispatch), `deploy-staging.yml` (legacy) |

---

## Repository Structure

```
feirinha_da_esquina/
├── API/                   # Node.js Express backend (src/, prisma/, banco_de_dados/, tests/, scripts/, docs/)
├── frontend/              # Vue 3 SPA (src/, dockerfile_development/, dockerfile_production/)
├── deploy/vps/            # compose.yaml + Caddyfile + backup.sh for the pilot VPS
├── k8s/staging/           # Kubernetes manifests (kept; no cluster today)
├── scripts/deploy/        # build-and-push.sh, deploy.sh (DEPLOY_ENV-driven)
├── scripts/security/      # audit-deps.sh (pnpm audit + osv-scanner)
├── docs/                  # Project documentation (index in docs/README.md)
├── .github/workflows/     # ci-cd.yml, deploy-vps.yml, deploy-staging.yml
├── package.json           # pnpm workspace root: `pnpm run setup`, deploy scripts
├── pnpm-workspace.yaml    # members: API, frontend
└── compose.yaml           # Local dev Docker Compose (frontend, server=api, db=database)
```

---

## Backend Architecture (`API/`)

### Layered Design

```
Request
  └─► Middleware chain (validation, auth, threat detection, logging)
        └─► Controller (route handler)
              └─► Service (business logic)
                    └─► Prisma (data access)
                          └─► PostgreSQL
```

### Directory Layout

```
API/src/
├── index.ts                        # Express setup, ALL routes (~452 on one `taskRouter`), rate limiters, startup jobs
├── prismaClient.ts                 # Prisma client singleton
├── requestContext.ts               # AsyncLocalStorage for request-scoped data (touched tables → activity log)
├── generated/prisma/               # Prisma client output (generated, not hand-written)
├── controllers/                    # 33 files, thin route handlers (`*.controllers.ts`)
│   auth, usuarios, userProfile, userEndereco, userSocialProfile, userWhatsapp,
│   twoFactor, identidade, termsAndPolicy, imagens, push, social, moderacaoUsuario,
│   grupo, grupoMember, grupoPessoa, grupoSubresources,
│   planta, plantaVisibilityProposal, atividade, gasto, produtoArtesanal,
│   especie, geo, marketplace, assinatura, fiscal,
│   securityDashboard, accessGrant, deviceDetailView, ipBlock, securityAlert, debug
├── middleware/
│   ├── validation.ts               # Joi schemas, sanitizeBody, createIP/User/HybridRateLimiter
│   ├── validationPerfil.ts         # Joi schemas for profile/grupo/planta/atividade/marketplace bodies & params
│   ├── sessionAuth.ts              # authenticateSession / optionalAuth (Bearer header or `session` cookie)
│   ├── adminAuth.ts                # funcionalidade/acesso grant guards (seguranca, moderacao, financeiro, legal…)
│   ├── grupoContexto.ts            # Group "lens": `x-grupo-contexto` header → grant check + approved identity
│   ├── apiKeyAuth.ts               # FRONTEND_API_KEY check
│   ├── deviceVerification.ts       # Device family binding for sessions (D33)
│   ├── activityLogger.ts           # Logs authenticated requests to user_activity_log
│   ├── threatDetection.ts          # detectThreats (runs the detectors below)
│   ├── securityCheck.ts            # checkSecurityRestrictions (IP blocks, lockouts)
│   ├── ipSpoofingDetection.ts      # detectAndLogIPSpoofing (non-blocking)
│   └── errorHandler.ts             # ValidationError/NotFoundError/ForbiddenError… + handleServiceError
├── services/                       # Business logic, grouped by domain (~120 files)
│   ├── auth/        sessionServiceSecure, passwordService, passwordResetService, twoFactorService,
│   │                emailVerificationService, googleAuthService, loginAttemptService, resourceAuthService…
│   ├── user/        userService, userProfileService, identidadeService, termsService, endereco/whatsapp/social…
│   ├── grupo/       grupoService, grupoAuthService, grupoMemberService, grupoPessoaService (people without account)…
│   ├── planta/      plantaService + nome/descricao/imagem history, plantaVisibilityProposalService
│   ├── atividade/   atividadeService (unified plantio/colheita/fabricação), comments, images, labels
│   ├── gasto/       gastoService → unified ledger `atividade_financeira` (+ atividade_avulsa, hours)
│   ├── producao/    producaoGrupoService (group production lens)
│   ├── produtoArtesanal/, colheita/ (unidadeService), especie/ (especie, variedade, discussão, unificação)
│   ├── marketplace/ produtoVendaService, compraService, carrinhoService, pixManualService,
│   │                freteService/correios*, grupoRepasseService, assinaturaService,
│   │                notificacaoService, realtimeBus (SSE), vendedor/grupo autorização…
│   ├── fiscal/      fiscalService, documentos (cadastro fiscal, nota fiscal, CSV)
│   ├── geo/         climaService, zarcService, observacaoLocalizacaoService, coordUtils…
│   ├── content/     imageService, contentModerationService, moderationService
│   ├── social/      follow, block, denúncia, socialGraphService
│   ├── security/    securityDashboardService, securityAlertService, accessGrantService, activityLogService,
│   │                deviceSecurityService, adminActionLogService, ipLocalidadeService,
│   │                threatDetection/ (ThreatDetectionService, AutoActionStrategy, detectors/×5)
│   └── infra/       emailService, captchaService, pushService, spacesService (R2/S3),
│                    sessionCleanupService, passwordResetTokenCleanupService, securityLogCleanupService
├── types/                          # sightengine.d.ts
└── utils/                          # getClientIP, deviceInfo, jsonSerializer, slugValidation, reservedSlugs, horarioComercial, youtube
```

### API Routes

All routes live in `API/src/index.ts` on a single Express `Router` (`taskRouter`), ~452 registrations, mounted with `app.use(taskRouter)`. Convention: `/auth/*` = requires `authenticateSession`; `/admin/*` = requires a `funcionalidade/acesso` grant (`adminAuth.ts`); a few public paths (`/register`, `/terms/*`, `/produtos`, `/atividades/:id`, `/usuarios/username/:slug`, `/grupos/username/:slug`, `/webhooks/efi/pix`, `/health`).

**Authentication** (`/auth/*`)
| Method | Path | Description |
|---|---|---|
| POST | `/register` | User registration (CAPTCHA + email verification) |
| POST | `/auth/login` | Login with optional 2FA |
| POST | `/auth/google` | Sign in with Google ID token |
| GET | `/auth/me` | Current user data |
| GET | `/auth/me/dados` | Copy of my data (LGPD export) |
| GET | `/auth/profile` | Own profile (+ `/auth/profile/*` sub-resources: nome, bio, slug, avatar, enderecos, whatsapp, social-profiles, horarios, recebimento, entrega) |
| POST | `/auth/logout` | Logout current session |
| POST | `/auth/logout-all` | Revoke all sessions |
| PUT | `/auth/change-password` | Change password |
| DELETE | `/auth/me` | Delete account (LGPD erasure) |
| GET | `/auth/verify-email` | Email verification |
| POST | `/auth/resend-verification` | Resend the verification link |
| POST | `/auth/reset-password-request` | Request password reset |
| POST | `/auth/reset-password` | Confirm password reset (with the 2FA code when the account has 2FA) |
| POST | `/auth/reset-password/etapa` · `/auth/reset-password/request-email-otp` | What the reset link requires (2FA methods) · e-mail code for the reset |
| GET | `/auth/stream` | Server-Sent Events (notifications) |

**Two-Factor Authentication** (`/auth/2fa/*`)
| Method | Path | Description |
|---|---|---|
| POST | `/auth/2fa/setup` | Initiate TOTP setup |
| POST | `/auth/2fa/verify-setup` | Confirm TOTP setup |
| POST | `/auth/2fa/request-email-otp` | Request email OTP |
| POST | `/auth/2fa/verify-login` | Verify 2FA at login |
| POST | `/auth/2fa/disable` | Disable app 2FA (password + app/backup code) |
| POST | `/auth/2fa/email/enable` · `/auth/2fa/email/disable` | Toggle email 2FA (disable: password + e-mailed code) |
| POST | `/auth/2fa/email/request-otp` | E-mail code for the logged-in person (before disabling email 2FA) |
| GET | `/auth/2fa/status` · `/auth/2fa/recovery-status` | Status |
| POST | `/auth/2fa/regenerate-backup-codes` | Regenerate recovery codes |
| POST | `/auth/2fa/request-recovery` · `/auth/2fa/verify-recovery` | 2FA account recovery |

**Route families** (count = registrations in `index.ts`)
| Prefix | Count | Domain |
|---|---|---|
| `/auth/grupos/*` | 52 | Groups: CRUD, members/invites, grants, people without account (`/pessoas`), addresses, whatsapp, socials, logo, cadastro fiscal, comissão, deleted listings (`/anuncios-excluidos`) |
| `/auth/compras/*` | 35 | Orders: create, mine/sales, deliveries, status events, Pix receipt (send/confirm/refuse), Open Finance payment initiation (start/status), nota fiscal, cancel, não-entregue, refund contest |
| `/webhooks/open-finance` · `/open-finance/simulador/*` | 3 | Payment-initiation result from the licensed initiator (HMAC-signed) · dev-only fake bank |
| `/auth/plantas/*` | 30 | Plants/seeds: CRUD, name/description/image history, visibility (private/public) + proposals/votes, move to group, expenses |
| `/auth/atividades/*` (+4 public `/atividades/*`) | 28 | Unified activities (plantio / colheita / fabricação): CRUD, images, comments, hours, origin links, visibility |
| `/admin/access/*` · `/admin/security/*` · `/admin/terms/*` · `/admin/especies/*` | 29 · 28 · 4 · 3 | Ops tooling: grants, sessions, devices, lockouts, 2FA admin; dashboard, alerts, IP blocks, activity/auto-action logs, slugs; terms/policy publishing; species admin |
| `/auth/produtos/*` (+ public `/produtos`) | 19 | Listings (`produto_venda`): CRUD, images, pause, trash/restore, responsible person |
| `/auth/produtos-artesanais/*` | 20 | Artisanal products + history/images |
| `/auth/gastos/*` | 20 | Unified financial ledger: `atividade_financeira`, `atividade_avulsa`, hours (`trabalho_registro`) |
| `/auth/profile/*` · `/auth/perfil/*` | 19 · 2 | Profile sub-resources; cadastro fiscal |
| `/auth/especies/*` · `/auth/zarc/*` · `/auth/clima/*` · `/auth/geo/*` · `/auth/localizacoes/*` · `/auth/previsao-tempo` | 10+ | Species catalog, ZARC planting risk, climate/soil lookups |
| `/auth/vendedor/*` · `/auth/vendedores/*` · `/auth/grupo-vendedor/*` · `/auth/sementes/*` | 10 · 3 · 5 · 8 | Seller onboarding/authorization (user and group), seed (crioula) compliance flag |
| `/auth/financeiro/*` · `/auth/repasses-lote/*` · `/auth/assinatura/*` · `/auth/pagamento/*` | 9 · 6 · 4 · 3 | Platform finance view, group payout batches (`repasse`), seller subscription, Pix QR |
| `/auth/carrinho/*` · `/auth/notificacoes/*` · `/auth/push/*` · `/auth/avaliacoes` · `/auth/denuncias/*` | 4 · 4 · 3 · 1 · 2 | Cart, notifications, web push subscriptions, reviews, reports (chat removido em 2026-10-11: conversa do pedido vai pelo WhatsApp) |
| `/auth/moderacao/*` · `/auth/identidade/*` | 5 · 2 | Moderation queue (users, listings, identity documents); identity upload for the group lens |
| `/terms/*` · `/usuarios/*` · `/imagens/*` · `/cep/*` · `/me/ceps` | 8 · 6 · 4 · 2 · 1 | Terms/privacy signing, users (public list, by slug, perfil público), image/video upload, CEP lookup |
| `/debug/*` (dev only) · `/health` · `/ping` · `/__debug/*` (dev only) | — | Diagnostics |

---

## Frontend Architecture (`frontend/`)

### Structure

```
frontend/src/
├── main.ts                    # App entry: Vue + Naive UI + Pinia + Router; PostHog init; consent-gate redirect
│                              # (`app:consent-required` → /termos); service worker only on https (PWA)
├── App.vue                    # Root component
├── router.ts                  # Vue Router: 32 lazy component routes + redirects, with meta guards
│                              # (requiresAuth / requiresGuest / requiresAdmin / requiresModeration /
│                              #  requiresFinanceiro / requiresLegal / requiresPlantaAdmin / grupoScoped)
├── posthog.ts                 # Optional analytics (VITE_POSTHOG_KEY)
├── environment/environment.ts # API base URL: VITE_API_URL → legacy ENDERECO_DE_REDE_DA_API → window.location.origin
├── views/                     # 27 page components
│   Login, VerifyEmail, ResetPassword, TwoFactorRecovery, Privacidade, TermosEPolitica,
│   AtualizarPerfil (/perfil, /grupos), MeusGrupos, AtualizarGrupo (/grupos/:grupoId),
│   MinhasPlantas (/plantas, /gastos, /repasses, /zarc), AtualizarPlanta,
│   AtividadeDetail (/atividades/:id; /plantios|/colheitas|/processamentos redirect here),
│   Mercado, ProdutoDetalhe, ComprovanteCompartilhado, OQuePlantar, RiscoZarcEspecie, AjudaNotaFiscal,
│   UserProfile (/u/:slug), GrupoPublico (/g/:slug),
│   SecurityDashboard (/seguranca), Moderacao, AdminFinanceiro, AdminTermos, PlantaAdmin, NaoEncontrado
├── components/                # ~59 reusable components (TopMenu, ProdutoCard, CartIcon,
│                              #  GastosSection, RepassesGrupo, GrupoPessoasPainel, GrupoAcessoPainel,
│                              #  IdentidadeGate, VendedorOnboarding, CadastroFiscalForm, NotaFiscalBloco,
│                              #  GoogleLoginButton, Botao*/Input* primitives…)
├── stores/                    # 13 Pinia stores
│   AuthStore, ProdutosStore, ProdutosMercadoStore, CartStore, NotificacoesStore,
│   ImagensStore, GrupoContexto (active group lens → `x-grupo-contexto` header), GrupoPermissoes,
│   GrupoPessoas, LocalizacaoCompradorStore, TelaPrincipalStore, SecurityDashboardStore
└── utils/                     # api.ts (axios wrapper), atividade.ts, chaveNfe.ts, clipboard.ts…
```

### State Flow

```
View → dispatches action → Pinia Store → Axios (utils/api.ts) → API
                                  ↓
                           Updates reactive state
                                  ↓
                          View re-renders
```

Most views communicate with the API through Pinia stores. The `environment.ts` module resolves the API base URL at runtime, supporting both local and container environments. Route-level `meta` flags drive the navigation guards in `router.ts` (guest-only, auth-required, grant-required for the admin areas, and `grupoScoped` for pages that live inside a group lens).

---

## Database Schema (key entities)

Canonical DDL: `API/banco_de_dados/criacao_das_tabelas.sql` (138 tables); `API/prisma/schema.prisma` mirrors it (Prisma model names below in PascalCase). `prisma/migrations/` is empty on purpose — the schema is applied with `API/scripts/rebuild-db-from-schema.sh` (clean dev) or additive `migracao_*.sql` files (dev with real data).

### Users & Authentication
| Model | Purpose |
|---|---|
| `Usuario` | Core user record (2FA config, fiscal profile, Pix key, delivery/order hours, `perfil_publico`) |
| `UsuarioNome` / `UsuarioUsernameSlug` / `UsuarioBio` | Versioned name, @slug history, bio |
| `UsuarioPassword` | Password history for reuse prevention |
| `Sessao` / `SessaoDetail` / `SessaoIpLog` | Active sessions with device and IP tracking |
| `DeviceDetail`, `UsuarioTrustedDevice`, `UsuarioForbiddenDevice`, `ForbiddenDevice` | Device fingerprints and trust/deny lists |
| `UsuarioLockout`, `LoginAttempt`, `TwoFactorAttempt`, `TwoFactorEmailOtp`, `TwoFactorRecovery` | Lockouts and 2FA/login audit |
| `PasswordResetToken` / `PasswordResetAttempt` | Password reset flow |
| `UsuarioIdentidade` | Identity document (private bucket) required for the group lens |
| `TermosDeUso`, `PoliticaDePrivacidade`, `UsuarioTermosDeUso`, `UsuarioPoliticaDePrivacidade` | Versioned legal documents and signatures |

### Groups & People
| Model | Purpose |
|---|---|
| `Grupo` (+ `GrupoNome`, `GrupoUsernameSlug`, `GrupoBio`, `GrupoEndereco`, `GrupoImagem`, `GrupoWhatsapp`, `GrupoSocialProfile`) | Group profile and sub-resources |
| `GrupoUsuarioFuncionalidadeAcesso` | Per-user grants inside a group (the "lens" permissions) |
| `GrupoPessoa` / `GrupoPessoaPixHistorico` | People of the group **without an account** (D42), with Pix history |
| `GrupoVendedorAutorizacao`, `UsuarioVendedorAutorizacao`, `UsuarioSementesAutorizacao` (+ `*Evento`) | Seller onboarding / crioula-seed compliance |
| `Assinatura` / `AssinaturaComprovante` / `PlataformaComissao` / `GrupoCommission` / `UsuarioCommission` | Seller subscription (SaaS) and commission config |

### Production
| Model | Purpose |
|---|---|
| `PlantaOuSemente` (+ `PlantaNome`, `PlantaDescricao`, `PlantaImagem`, `PlantaOuSementePublic`) | Plant/seed batch with versioned metadata; visibility private/public |
| `PlantaVisibilityProposal` / `PlantaVisibilityVote` | Proposals/votes to change visibility |
| `Atividade` (+ `AtividadeImagem`, `AtividadeComentario`, `AtividadePublic`) | **Unified** plantio / colheita / fabricação record (`tipo` único `producao` desde D60, `subtipo`; a cadeia `origem_id` saiu em 2026-10-16, D66) |
| `AtividadeFinanceira` (+ `AtividadeFinanceiraImagem`) | **Unified financial ledger** (expenses/revenues, `responsavel_pessoa_id`) |
| `AtividadeAvulsa`, `TrabalhoRegistro` | Stand-alone activities and hours worked |
| `ProdutoArtesanal` (+ nome/descricao/imagem/public) | Artisanal products (may belong to a group) |
| `Especie`, `Variedade`, `EspecieNomePopular`, `EspecieUnificacao` | Species catalog (tips and discussion removed 2026-10-12) |
| `Municipio`, `ZarcRecomendacao`, `Clima`, `Solo`, `ObservacaoLocalizacao`, `*LookupCache` | Geo/climate/ZARC data |

### Marketplace
| Model | Purpose |
|---|---|
| `ProdutoVenda` (+ `ProdutoTitulo`, `ProdutoDescricao`, `ProdutoPrecoUnitario`, `ProdutoImagem`, `ProdutoUnidade`, `ProdutoEvento`) | Listing with versioned title/description/price; `excluido_em` = trash |
| `ProdutoVendaResponsavelHistorico`, `ProdutoVendaAtividade` | Responsible person per listing; link listing → activity |
| `CarrinhoItem` | Cart |
| `Compra`, `CompraStatusEvento`, `CompraProduto`, `CompraProdutoImagemSnapshot` | Orders with status timeline, item snapshots, frete, refund and nota fiscal fields |
| `PagamentoPix` / `PagamentoPixComprovante` | Pix charge (manual, with the buyer's receipts) |
| `Repasse`, `GrupoRepasseLote`, `GrupoRepasseComprovante` | Group → member payouts (the platform itself pays nobody) |
| `AvaliacaoProduto`, `AvaliacaoProdutoComentario`, `AvaliacaoVendedor` | Reviews |
| `Notificacao`, `PushSubscription` | Notifications, web push |
| `Denuncia`, `Imagem`, `DocumentoImagem`, `VendedorDocumentoImagem` | Reports and media |

### Permissions & Ops
| Model | Purpose |
|---|---|
| `Funcionalidade` / `Acesso` | Feature × access-level grid (producao, pessoas, produtos, financeiro, perfil, planta_admin, seguranca, compliance, moderacao…) |
| `UsuarioFuncionalidadeAcesso` | Platform-level grants (admin areas) |
| `GrupoUsuarioFuncionalidadeAcesso` | Group-level grants |
| `SuspiciousActivityLog`, `AutoActionLog`, `IpBlock`, `UserActivityLog`, `AdminActionLog`, `Tabela`/`TabelaModificada` | Security monitoring and audit |

---

## Security Architecture

### Request Security Pipeline

Order as registered in `API/src/index.ts` (app-level, then router-level, then per route):

```
Incoming Request
  ├─ cors(corsOptions)                       # Cloudflare / LAN-aware allowlist
  ├─ hand-written security headers           # X-Frame-Options, nosniff, CSP, HSTS (prod) — no Helmet
  ├─ Cache-Control: no-store (dev only)
  ├─ express.json / express.urlencoded (10 MB) · express.static('public')
  ├─ cookieParser
  ├─ sanitizeBody (validation.ts)            # XSS/HTML stripping on every body
  ├─ globalRateLimiter                       # safety-net ceiling for every route
  ├─ initRequestContext (AsyncLocalStorage)  # collects touched tables for the activity log
  └─ taskRouter
       ├─ detectAndLogIPSpoofing            # non-blocking
       ├─ activityLogger                    # logs when req.user is present
       └─ per route, typically:
            checkSecurityRestrictions → detectThreats (public/sensitive routes)
            <route rate limiter> → validateBody/validateParams (Joi)
            authenticateSession → verifyDevice → monitorThreats   (the `A` chain for /auth/*)
            [grupoContexto (x-grupo-contexto lens) | requireGrant (admin)]
            (o aceite dos termos é conferido dentro de authenticateSession, com cache)
            → Controller → Service → Prisma
  └─ error handlers (JSON `{ error, details }`), 404 fallback
```

Device binding is family-level: browser/OS family + device class + orientation-free screen (D33). `/debug/*` routes are registered only when `NODE_ENV === 'development'`; background jobs start only when `NODE_ENV !== 'test'`.

### Threat Detection System

The `threatDetection/` module applies five specialized detectors in sequence:

| Detector | Signals analyzed |
|---|---|
| `AttackPatternDetector` | Repeated failures, credential stuffing patterns |
| `BehaviorThreatDetector` | Unusual user behavior patterns |
| `GeographicThreatDetector` | Impossible travel, high-risk geolocations |
| `NetworkThreatDetector` | Proxy / VPN / Tor detection |
| `SessionThreatDetector` | Session anomalies, token misuse |

Detected threats trigger `AutoActionStrategy`, which can issue IP blocks, revoke sessions, or lock accounts automatically.

---

## Infrastructure & Deployment

### Local Development (Docker Compose)

```
compose.yaml (services → container names)
├── frontend  (frontend) → port 5173, Vite dev server, env_file frontend/.env.docker
├── server    (api)      → port 3000, `API/Dockerfile` target `dev` (tsc --watch + nodemon), env_file API/.env.docker
└── db        (database) → port 5432, postgres:18, password from API/secrets/db-password.txt
```

The only environment that exists today is this dev stack, exposed to the first real users through a Cloudflare tunnel (`cloudflared`; backups in `docs/BACKUP_DEV.md`). Schema changes there are applied with additive `migracao_*.sql` files; a clean dev DB is rebuilt with `API/scripts/rebuild-db-from-schema.sh`.

### Pilot VPS (planned, 2027)

`deploy/vps/` (compose + Caddy + backup script) and `docs/DEPLOY_VPS.md` describe the Hostinger KVM 1 target; nothing is provisioned yet. `k8s/staging/` manifests are kept as the scale shape — there is no cluster.

### CI/CD (GitHub Actions)

`.github/workflows/ci-cd.yml` jobs: `test-api` (Jest against a Postgres service, schema applied from the SQL file), `test-frontend` (Vitest), `security-audit` (`scripts/security/audit-deps.sh`, non-blocking), `build-and-push` (images to GHCR on `main`). `deploy-vps.yml` is manual dispatch; `deploy-staging.yml` is legacy.

---

## Architectural Assessment (January 2026 review — status updated 2026-09-11)

### Strengths

- **Clear layered separation**: Controllers stay thin — they receive the request and delegate to a service. Services own business logic. Prisma handles data access.
- **Comprehensive security depth**: Rate limiting, input validation, 2FA, device fingerprinting, automated threat response, and content moderation are all layered.
- **Modular threat detection**: The five-detector composition in `threatDetection/` is a strategy pattern, easy to extend.
- **TypeScript end-to-end** in API and frontend.
- **Test coverage exists**: Authentication flows, IP spoofing, suspicious activity, threat detection and marketplace flows have dedicated Jest suites; frontend has Vitest suites for stores/components.
- **Infrastructure as code**: Docker Compose for local dev; VPS compose + k8s manifests versioned.

### Issues raised in January 2026 and their status today

1. **Frontend had only 2 router-managed routes** — **resolved**: `router.ts` now registers 32 component routes (plus redirects) with meta guards covering all 27 views.
2. **PrimeVue is a dead dependency** — **still open**: `primevue`, `@primeuix/themes`, `tailwindcss-primeui` and `vite-ssg` remain in `frontend/package.json` without imports (`pnpm --filter ./frontend remove …`).
3. **Services directory is flat and dense** — **resolved**: `API/src/services/` is grouped into 17 domain folders (auth, user, grupo, planta, atividade, gasto, producao, marketplace, fiscal, geo, content, social, security, infra…).
4. **`banco_de_dados/` alongside Prisma migrations** — **resolved by decision, the other way round**: the SQL file is the single source of truth; `prisma/migrations/` is empty and `prisma db push` is not used (see memory "DB schema apply").
5. **Background cleanup services start unconditionally** — **resolved**: all scheduled services start inside `app.listen`, which is skipped when `NODE_ENV === 'test'`.
6. **Debug controller in production code** — **resolved**: `/debug/*` and `/__debug/*` are registered only when `NODE_ENV === 'development'`.

---

## Summary

The backend keeps the layered controller → service → Prisma pattern, with a thorough (hand-rolled, not Helmet-based) security pipeline and a composable threat-detection system. The frontend is fully router-driven with Pinia stores per domain. Remaining hygiene items are the unused UI dependencies in the frontend and the general cleanup of stray logs/scripts in `API/` and the repo root.
