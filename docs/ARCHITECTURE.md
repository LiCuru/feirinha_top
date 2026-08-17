# Feirinha de Sementes — Architecture Documentation

## Overview

Feirinha de Sementes is a farmer's market / agribusiness platform supporting user accounts, product listings, marketplace transactions, and admin security monitoring. It is built as a monorepo containing a Node.js REST API and a Vue 3 SPA.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Backend runtime | Node.js 18+, Express 4.21, TypeScript 5.8 |
| Database | PostgreSQL 18, Prisma 6.19 ORM |
| Authentication | Session-based (express-session), TOTP 2FA (speakeasy), email OTP |
| File storage | AWS S3 / DigitalOcean Spaces |
| Email | Nodemailer, Resend |
| Content moderation | Sightengine AI, Cloudflare Turnstile (CAPTCHA) |
| Frontend framework | Vue 3.5, Vite 6.3, TypeScript 5.9 |
| State management | Pinia 3.0 |
| UI library | NaiveUI 2.43 (PrimeVue listed in package.json but unused) |
| Styling | Tailwind CSS 4.1, Sass |
| Build / SSG | Vite-SSG 28.1 |
| Testing (API) | Jest, Supertest |
| Testing (frontend) | Vitest, Testing Library |
| Containerization | Docker, Docker Compose |
| Orchestration | Kubernetes (staging) |
| CI/CD | GitHub Actions |

---

## Repository Structure

```
feirinha_de_sementes/
├── API/                   # Node.js Express backend
├── frontend/              # Vue 3 SPA
├── k8s/staging/           # Kubernetes manifests
├── docs/                  # Project documentation
├── .github/workflows/     # GitHub Actions CI/CD
└── compose.yaml           # Local dev Docker Compose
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
├── index.ts                        # Express setup, routes, startup tasks
├── prismaClient.ts                 # Prisma client singleton
├── requestContext.ts               # AsyncLocalStorage for request-scoped data
├── controllers/                    # Route handlers (thin — delegate to services)
│   ├── auth.controllers.ts
│   ├── usuarios.controllers.ts
│   ├── imagens.controllers.ts
│   ├── securityDashboard.controllers.ts
│   ├── accessGrant.controllers.ts
│   ├── twoFactor.controllers.ts
│   ├── deviceDetailView.controllers.ts
│   ├── ipBlock.controller.ts
│   ├── securityAlert.controller.ts
│   └── debug.controllers.ts
├── middleware/                     # Express middleware
│   ├── validation.ts               # Joi schema validation + sanitization
│   ├── sessionAuth.ts              # Session authentication
│   ├── adminAuth.ts                # Admin role guard
│   ├── deviceVerification.ts       # Device fingerprint check
│   ├── activityLogger.ts           # Activity logging
│   ├── threatDetection.ts          # Threat analysis on each request
│   ├── securityCheck.ts            # Security restriction checks
│   ├── ipSpoofingDetection.ts      # IP spoofing mitigation
│   └── errorHandler.ts             # Centralized error handling
├── services/                       # Business logic (one service per domain)
│   ├── userService.ts
│   ├── sessionServiceSecure.ts
│   ├── twoFactorService.ts
│   ├── passwordService.ts
│   ├── passwordResetService.ts
│   ├── emailService.ts
│   ├── imageService.ts
│   ├── contentModerationService.ts
│   ├── captchaService.ts
│   ├── activityLogService.ts
│   ├── securityDashboardService.ts
│   ├── securityAlertService.ts
│   ├── accessGrantService.ts
│   ├── loginAttemptService.ts
│   ├── deviceSecurityService.ts
│   ├── moderationService.ts
│   ├── enderecoService.ts
│   ├── spacesService.ts
│   ├── sessionCleanupService.ts    # Background: expired session cleanup
│   ├── passwordResetTokenCleanupService.ts  # Background: token cleanup
│   └── threatDetection/            # Modular threat detection system
│       ├── ThreatDetectionService.ts
│       ├── AutoActionStrategy.ts
│       ├── types.ts
│       └── detectors/
│           ├── AttackPatternDetector.ts
│           ├── BehaviorThreatDetector.ts
│           ├── GeographicThreatDetector.ts
│           ├── NetworkThreatDetector.ts
│           └── SessionThreatDetector.ts
└── utils/
    ├── getClientIP.ts
    ├── deviceInfo.ts
    └── jsonSerializer.ts
```

### API Routes

**Authentication** (`/auth/*`)
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | User registration |
| POST | `/auth/login` | Login with optional 2FA |
| GET | `/auth/me` | Current user data |
| GET | `/auth/profile` | Public profile |
| POST | `/auth/logout` | Logout current session |
| POST | `/auth/logout-all` | Revoke all sessions |
| POST | `/auth/change-password` | Change password |
| DELETE | `/auth/me` | Delete account |
| GET | `/auth/verify-email` | Email verification |
| POST | `/auth/reset-password-request` | Request password reset |
| POST | `/auth/reset-password` | Confirm password reset |

**Two-Factor Authentication** (`/auth/2fa/*`)
| Method | Path | Description |
|---|---|---|
| POST | `/auth/2fa/setup` | Initiate TOTP setup |
| POST | `/auth/2fa/verify-setup` | Confirm TOTP setup |
| POST | `/auth/2fa/request-email-otp` | Request email OTP |
| POST | `/auth/2fa/verify-login` | Verify 2FA at login |
| POST | `/auth/2fa/disable` | Disable 2FA |
| POST | `/auth/2fa/regenerate-backup-codes` | Regenerate recovery codes |
| POST | `/auth/2fa/request-recovery` | Begin 2FA account recovery |
| POST | `/auth/2fa/verify-recovery` | Confirm 2FA recovery |

**Users** (`/usuarios/*`)
- Full CRUD for user accounts and profiles.

**Images** (`/imagens/*`)
- Upload, retrieve, and delete images (stored in S3/Spaces).

**Admin — Security Dashboard** (`/admin/security/*`)
| Path | Description |
|---|---|
| `/overview` | System-wide security summary |
| `/risk-users` | Top risk-scored users |
| `/login-timeline` | Login event timeline |
| `/suspicious-timeline` | Suspicious activity log |
| `/alerts` | Security alert management |
| `/ip-blocks` | IP block CRUD |

**Admin — Access Control** (`/admin/access/*`)
| Path | Description |
|---|---|
| `/grants` | Permission grants |
| `/sessions` | Active session management |
| `/blacklist-device` | Device blacklisting |
| `/lockouts` | Account lockout management |
| `/two-factor-status` | 2FA status overview |

---

## Frontend Architecture (`frontend/`)

### Structure

```
frontend/src/
├── main.ts                    # App entry: Vue, Pinia, Router, PrimeVue, NaiveUI
├── App.vue                    # Root component
├── router.ts                  # Vue Router (2 routes: reset-password, 2fa-recovery)
├── environment/
│   └── environment.ts         # Resolves API base URL from VITE_API_URL or window.location.origin
├── views/                     # Page-level components
│   ├── Login.vue
│   ├── AtualizarPerfil.vue
│   ├── AdicionarProduto.vue
│   ├── EditarProduto.vue
│   ├── MeusProdutos.vue
│   ├── ProdutosDoMercado.vue
│   ├── ResetPassword.vue
│   ├── TwoFactorRecovery.vue
│   ├── VerifyEmail.vue
│   └── SecurityDashboard.vue
├── components/                # Reusable UI components
│   ├── TopMenu.vue
│   ├── CardProdutoAVenda.vue
│   ├── CarrosselDeFotos.vue
│   ├── InputSimples.vue / InputPassword.vue
│   └── Botao*.vue             # Button variants
├── stores/                    # Pinia stores (one per domain)
│   ├── AuthStore.ts
│   ├── ProdutosStore.ts
│   ├── ProdutosMercadoStore.ts
│   ├── ImagensStore.ts
│   ├── TelaPrincipalStore.ts
│   └── SecurityDashboardStore.ts
└── utils/
```

### State Flow

```
View → dispatches action → Pinia Store → Axios → API
                                  ↓
                           Updates reactive state
                                  ↓
                          View re-renders
```

Most views communicate with the API exclusively through Pinia stores. The `environment.ts` module resolves the API base URL at runtime, supporting both local and container environments.

---

## Database Schema (key entities)

### Users & Authentication
| Model | Purpose |
|---|---|
| `Usuario` | Core user record (2FA config, device trust flags) |
| `UsuarioPassword` | Password history for reuse prevention |
| `Sessao` | Active sessions with IP and device tracking |
| `DeviceDetail` | Device fingerprints |
| `UsuarioTrustedDevice` | Trusted devices per user |
| `UsuarioForbiddenDevice` | Per-user device blacklist |
| `ForbiddenDevice` | Global device blacklist |
| `UsuarioLockout` | Account lockout records |

### Security & Monitoring
| Model | Purpose |
|---|---|
| `LoginAttempt` | Login attempt log |
| `TwoFactorAttempt` | 2FA attempt log |
| `TwoFactorEmailOtp` | Email OTP codes |
| `TwoFactorRecovery` | Recovery token records |
| `SuspiciousActivityLog` | Flagged suspicious events |
| `AutoActionLog` | Automated threat responses |
| `UserActivityLog` | General user activity |
| `IpBlock` | IP-based blocks with expiry |
| `PasswordResetToken` | Password reset tokens |
| `PasswordResetAttempt` | Reset attempt tracking |

### Products & Commerce
| Model | Purpose |
|---|---|
| `Produto` / `ProdutoTipo` | Product catalog |
| `Post` | Vendor product listings |
| `PostPreco` / `PostTag` | Listing metadata |
| `Compra` / `CompraProduto` | Orders and order items |
| `PagamentoPix` | PIX payment records |

### Permissions
| Model | Purpose |
|---|---|
| `Funcionalidade` | System features (access control units) |
| `Acesso` | Access types |
| `UsuarioFuncionalidadeAcesso` | User-level permissions |
| `GrupoUsuarioFuncionalidadeAcesso` | Group-level permissions |

---

## Security Architecture

### Request Security Pipeline

```
Incoming Request
  ├─ IP spoofing detection (ipSpoofingDetection.ts)
  ├─ Rate limiting (IP-based + user-based)
  ├─ Helmet (security headers, CSP)
  ├─ CORS (Cloudflare IP whitelist)
  ├─ Session authentication (sessionAuth.ts)
  ├─ Input validation + sanitization (validation.ts — Joi + validator.js)
  ├─ Threat detection (threatDetection.ts)
  ├─ Security restriction checks (securityCheck.ts)
  ├─ Device fingerprint verification (deviceVerification.ts) — session binding is family-level: browser/OS family + device class + orientation-free screen (D33)
  ├─ Activity logging (activityLogger.ts)
  └─ Controller
```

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
compose.yaml
├── frontend   → port 5173 (Vite dev server)
├── api        → port 3000 (Express with nodemon)
└── postgres   → port 5432 (PostgreSQL 18)
```

### Staging (Kubernetes)

Manifests in `k8s/staging/` handle deployments, services, and config maps for the staging environment.

### CI/CD (GitHub Actions)

`.github/workflows/ci-cd.yml` runs on push:
1. Linting and type checking
2. Backend test suite (Jest)
3. Frontend test suite (Vitest)
4. Docker image build and push
5. Kubernetes rollout (staging)

---

## Architectural Assessment

### Strengths

- **Clear layered separation**: Controllers stay thin — they receive the request and delegate to a service. Services own business logic. Prisma handles data access. No cross-layer leakage observed.
- **Comprehensive security depth**: Rate limiting, input validation, 2FA, device fingerprinting, automated threat response, and content moderation are all properly layered.
- **Modular threat detection**: The five-detector composition in `threatDetection/` is a well-structured strategy pattern, making it easy to add or remove detection logic independently.
- **TypeScript end-to-end**: Both API and frontend use TypeScript, reducing runtime type errors and improving maintainability.
- **Test coverage exists**: Authentication flows, IP spoofing, suspicious activity, and threat detection all have dedicated test suites.
- **Infrastructure as code**: Docker Compose for local dev and Kubernetes for staging follow standard DevOps practice.

### Issues & Recommendations

#### 1. Frontend has only 2 router-managed routes but 10 view files
The Vue Router (`router.ts`) only registers `reset-password` and `2fa-recovery`. The remaining 8 views (`Login`, `MeusProdutos`, `ProdutosDoMercado`, etc.) are not wired through the router.

**Risk**: Navigation likely relies on manual DOM manipulation or conditional `v-if` in `App.vue`, making the app harder to maintain and losing browser history, deep linking, and guard support.

**Recommendation**: Register all views as named routes in `router.ts`. Use route guards for authentication-protected views instead of inline checks.

#### 2. PrimeVue is a dead dependency
PrimeVue appears in `package.json` but is never imported in any source file and is not registered in `main.ts`. NaiveUI is the only UI library actually in use. PrimeVue does not affect the production bundle (Vite tree-shakes from the import graph, not `package.json`), but it wastes space in `node_modules` and misleads anyone reading the dependency list.

**Recommendation**: Run `npm uninstall primevue` — no code changes required.

#### 3. Services directory is flat and dense
`API/src/services/` contains 25+ files at the same level. Security-related services (`securityAlertService`, `deviceSecurityService`, `loginAttemptService`, etc.) are mixed with domain services (`imageService`, `enderecoService`).

**Recommendation**: Group services into subdirectories by domain:
```
services/
├── auth/          (session, password, 2fa, loginAttempt)
├── security/      (threatDetection, securityAlert, deviceSecurity, activityLog)
├── user/          (user, address, commission)
├── content/       (image, contentModeration, moderation)
└── infra/         (email, captcha, spaces, cleanup services)
```

#### 4. `banco_de_dados/` directory alongside Prisma migrations
There is a `banco_de_dados/` directory in `API/` with database scripts. Prisma already manages migrations via `prisma/migrations/`. Having a parallel source of truth for database schema risks drift.

**Recommendation**: Treat Prisma migrations as the sole source of truth and remove or archive `banco_de_dados/`.

#### 5. Background cleanup services start unconditionally
`sessionCleanupService` and `passwordResetTokenCleanupService` start when the server boots. If this is not guarded by environment, they also run during tests.

**Risk**: Test interference, slower test suite.

**Recommendation**: Gate background service startup on `NODE_ENV !== 'test'` or pass them as injectable dependencies.

#### 6. Debug controller in production code
`debug.controllers.ts` is registered in `src/index.ts`. Debug endpoints should not be reachable in production.

**Recommendation**: Guard these routes with a `NODE_ENV === 'development'` check, or remove the file from the production build entirely.

---

## Summary

The backend architecture is solid: the layered controller → service → Prisma pattern is consistently applied, the security pipeline is thorough, and the threat detection system is well-composed. The main improvements needed are in the frontend (incomplete routing, dual UI libraries) and in organizational hygiene (flat services directory, orphaned database scripts, debug endpoints in production builds).
