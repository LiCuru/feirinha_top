# Session Management Rewrite Plan

Goal: Rebuild session/auth flow aligned to tables in banco_de_dados/criacao_das_tabelas.sql: sessao, sessao_detail, login_attempt, two_factor_attempt, device_detail, usuario_lockout.

## 1) Architecture Overview
- sessao: active session record (token, expiry, last_used_at, ip, revoked, device metadata).
- sessao_detail: linkage/audit trail tying a session to login_attempt, two_factor_attempt, device_detail and logout_time.
- login_attempt: each credential check (success/failure, reason, timestamp, device).
- two_factor_attempt: each 2FA verification attempt (type, success, timestamp, device).
- device_detail: fingerprint + context (ip, user_agent, device_type, etc.).
- usuario_lockout: lockout windows based on failed attempts.

## 2) Authentication Flows
- Login:
  1) Build/resolve device_detail from request fingerprint.
  2) Check usuario_lockout; if locked, reject.
  3) Validate credentials; create login_attempt(success=false) on failure and consider lockout; on success create login_attempt(success=true).
  4) If 2FA required, challenge user and defer session creation; otherwise create sessao and sessao_detail (link login_attempt/device_detail).
- 2FA Verify:
  1) Verify code; record two_factor_attempt.
  2) On success, create sessao + sessao_detail linking to login_attempt and two_factor_attempt.
- Logout:
  1) Mark sessao.revoked=true and set sessao_detail.logout_time.
- Session Validation (middleware):
  1) Extract token; load sessao; ensure not expired/revoked; update last_used_at; attach user.

## 3) Services (files under src/services)
- DeviceDetailService: getOrCreateByFingerprint(reqData), updateLastSeen(deviceId), helpers.
- LoginAttemptService: recordAttempt(userId, deviceId, success, reason?), getRecentFailures(userId, window), shouldLockout(userId).
- TwoFactorAttemptService: recordAttempt(userId, deviceId, type, success), getRecentFailures(userId, window).
- UsuarioLockoutService: createLockout(userId, deviceId, duration, failedCount), isLocked(userId), remaining(userId), release(userId).
- SessionService: createSession(userId, deviceId, loginAttemptId, twoFactorAttemptId?), validate(token), refresh(token), revoke(token), revokeAll(userId), listActive(userId).
- SessionDetailService: create(data {sessao_id, login_attempt_id, two_factor_attempt_id?, device_detail_id}), recordLogout(sessionDetailId), getBySession(sessionId), listUserHistory(userId, limit).

## 4) Controllers & Middleware
- controllers/auth.controllers.ts:
  - POST /auth/login: device fingerprint → lockout check → credentials → record login_attempt → (maybe 2FA) → create sessao + sessao_detail.
  - POST /auth/verify-2fa: record two_factor_attempt → create sessao + sessao_detail.
  - POST /auth/logout: revoke sessao + record logout.
- middleware/sessionAuth.ts (requireAuth): validate token via SessionService, update last_used_at.

## 5) Prisma/Schema Alignment
- Only update schema.prisma where it matches banco_de_dados/criacao_das_tabelas.sql.
- Map models/tables: Sessao ↔ sessao, SessaoDetail ↔ sessao_detail, LoginAttempt ↔ login_attempt, TwoFactorAttempt ↔ two_factor_attempt, DeviceDetail ↔ device_detail, UsuarioLockout ↔ usuario_lockout.
- Regenerate client: `npx prisma generate`.

## 6) Data & Migration
- If legacy session tables exist, export and archive; do not attempt partial migration.
- Introduce new tables strictly per SQL; seed minimal device data for tests.

## 7) Testing Strategy
- Unit tests for each service (success/failure paths, edge cases: lockout thresholds, expiry, revoke).
- Integration tests for login (with/without 2FA), verify-2FA, logout, and middleware token validation.
- Security tests: rate limiting, IP change tracking, device trust checks.

## 8) Rollout Plan
- Phase 1 (Foundation): services for device, login_attempt, two_factor_attempt, lockout + unit tests.
- Phase 2 (Session Core): rewrite SessionService + SessionDetailService + middleware; integration tests.
- Phase 3 (Auth Endpoints): rewrite controllers; connect flows; end-to-end tests.
- Phase 4 (Security Enhancements): monitoring hooks, IP change detection, session limits.

## 9) Success Criteria
- 0 TS compile errors related to session/auth.
- All session-related tests pass; login/2FA/logout flows stable.
- Prisma schema matches SQL; client generates successfully.
- Auditable trails present via sessao_detail + attempts tables.

## 10) Implementation Notes
- Use UUIDs consistently for ids; update tests to expect string ids.
- Always link sessao_detail to its originating attempts/device when available.
- Keep strict separation of concerns: controller → service → prisma; no direct prisma calls from controllers except via services.
