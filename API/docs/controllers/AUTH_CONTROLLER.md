# Authentication Controller Documentation

**File:** `src/controllers/auth.controllers.ts`  
**Last Updated:** October 2025  
**Responsibility:** Authentication, session lifecycle, password recovery, and two-factor workflows  
**Primary Services:** `UserService`, `SessionService`, `TwoFactorService`

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Responsibilities](#-responsibilities)
3. [Service & Utility Dependencies](#-service--utility-dependencies)
4. [Endpoint Reference](#-endpoint-reference)
   - [Public Authentication](#public-authentication)
   - [Session & Profile](#session--profile)
   - [Two-Factor Authentication](#two-factor-authentication)
   - [Password Recovery](#password-recovery)
   - [Account Lifecycle](#account-lifecycle)
5. [Request/Response Patterns](#-requestresponse-patterns)
6. [Error Handling](#-error-handling)
7. [Testing](#-testing)
8. [Related Files](#-related-files)

---

## 🧭 Overview

The authentication controller applies the **thin controller** approach: it extracts HTTP context, performs quick guard clauses, and delegates to the service layer. Business logic such as credential validation, password history checks, TOTP flows, and audit logging lives inside dedicated services. This keeps the HTTP layer predictable while preserving rich domain rules elsewhere.

Highlights:

- **Session tokens stored in PostgreSQL:** `SessionService` persists tokens in `sessao`, enabling revocation, sliding expiration, and device analytics.
- **Two-factor integration:** optional but fully supported with TOTP, backup codes, and attempt logging (`TwoFactorService`).
- **Localized messaging:** Success and error payloads stay in Portuguese to match the product UX and automated tests.
- **Idempotent logout:** `/auth/logout` always returns success, even when the token is stale or missing.

---

## 🎯 Responsibilities

### What the controller handles

- Parsing JSON bodies, parameters, and basic field presence checks.
- Extracting session tokens from headers or cookies.
- Delegating to services and formatting JSON responses.
- Mapping domain errors through `handleServiceError()`.

### What the controller avoids

- Direct Prisma access or transactions.
- Password hashing or history enforcement.
- Generating TOTP secrets or hashing backup codes.
- Implementing rate limiting (configured in `src/index.ts`).

---

## 🛠️ Service & Utility Dependencies

| Dependency | Purpose |
|------------|---------|
| `UserService` | Registration, credential verification, profiles, password history enforcement |
| `SessionService` | Session creation, validation, sliding expiration, logout (single or global) |
| `TwoFactorService` | Generates secrets, QR codes, backup codes, and validates TOTP or recovery codes |
| `emailService` | Sends verification and password reset emails when SMTP is configured |
| `passwordReset` utils | Stateless HMAC token generation/validation for password resets |
| `handleServiceError` | Maps domain errors (`ValidationError`, `UnauthorizedError`, etc.) to HTTP statuses |
| `prisma` client | Used for 2FA attempt logging and low-level token storage invoked by services |

---

## 📌 Endpoint Reference

> All routes below are mounted in `src/index.ts`. Middleware such as `authenticateSession`, input validation, and rate limiting is configured there.

### Public Authentication

| Method & Path | Handler | Notes |
|---------------|---------|-------|
| `POST /register` | `register` | Creates a minimal user and emails a verification link (HMAC token).
| `POST /auth/login` | `login` | Returns `{ requiresTwoFactor }` and defers session creation until 2FA succeeds.
| `POST /auth/logout` | `logout` | Attempts to delete the bearer/cookie token but succeeds even when absent.
| `GET /auth/verify-email` | `verifyEmail` | Validates verification token and marks the user as verified.
| `POST /auth/reset-password-request` | `requestPasswordReset` | Always returns success to prevent email enumeration.
| `POST /auth/reset-password` | `resetPassword` | Validates HMAC token, updates password, burns token via `markTokenAsUsed`.
| `POST /auth/2fa/verify-login` | `verifyLogin2FA` | Completes login with TOTP or backup code and issues the session token.

### Session & Profile

| Method & Path | Middleware | Summary |
|---------------|------------|---------|
| `POST /auth/logout-all` | `authenticateSession` | Deletes all active sessions for the authenticated user.
| `GET /auth/me` | `authenticateSession` | Lightweight echo of the authenticated user loaded by the middleware.
| `GET /auth/profile` | `authenticateSession` | Hydrates full profile via `UserService.getUserProfile` (includes social links).
| `PUT /auth/change-password` | `authenticateSession` + rate limiter | Verifies current password, enforces history policy, drops other sessions.

### Two-Factor Authentication

| Method & Path | Middleware | Summary |
|---------------|------------|---------|
| `POST /auth/2fa/setup` | `authenticateSession` | Generates secret, QR code, and backup codes (hashed before storage).
| `POST /auth/2fa/verify-setup` | `authenticateSession` | Confirms initial TOTP and flips `two_factor_enabled` to true.
| `POST /auth/2fa/disable` | `authenticateSession` | Requires password, wipes secret and backup codes.
| `POST /auth/2fa/regenerate-backup-codes` | `authenticateSession` | Issues ten new backup codes, returning plaintext codes only once.
| `GET /auth/2fa/status` | `authenticateSession` | Reports enabled flag, requirement flag, and remaining code count.

### Password Recovery

Handled by the public endpoints above. Internally:

1. `UserService.generatePasswordResetToken` issues a short-lived HMAC token and (optionally) sends email via `emailService`.
2. `/auth/reset-password` validates the token, enforces password strength + history, and clears the token with `markTokenAsUsed`.

### Account Lifecycle

| Method & Path | Middleware | Notes |
|---------------|------------|-------|
| `DELETE /auth/me` | `authenticateSession` | Soft-deletes the user and revokes every session via `SessionService.deleteAllUserSessions`.

---

## 🔄 Request/Response Patterns

### Session token extraction

```typescript
let sessionToken: string | null = null;
const authHeader = req.headers.authorization;
if (authHeader?.startsWith('Bearer ')) {
  sessionToken = authHeader.substring(7);
}
if (!sessionToken && req.cookies?.session) {
  sessionToken = req.cookies.session;
}
```

After extraction, `SessionService.validateSession` refreshes expiration (sliding sessions) and returns the hydrated user, which the middleware attaches to `req.user`.

### Response conventions

- Success payloads use a Portuguese `message` plus optional data (`sessionToken`, `user`, etc.).
- Sensitive fields (password hashes, secrets, backup codes) are never echoed.
- Logout endpoints return success regardless of token validity for client ergonomics.

---

## 🧯 Error Handling

Controllers rely on `handleServiceError` to translate domain failures:

| Error Type | HTTP Status | Example Scenario |
|------------|-------------|------------------|
| `ValidationError` | 400 | Missing required fields, weak password |
| `UnauthorizedError` | 401 | Invalid credentials, incorrect 2FA code |
| `ForbiddenError` | 403 | Email not verified, attempting to disable 2FA without password |
| `NotFoundError` | 404 | User/session not found |
| `ConflictError` | 409 | Email already registered |
| `EmailNotVerifiedError` | 403 | Login before email confirmation |
| Generic `Error` | 500 | Unexpected exceptions |

All responses remain in Portuguese, aligning with automated integration tests.

---

## 🧪 Testing

Key suites covering authentication flows:

- `tests/auth.test.ts` — registration, login, logout, password change, account deletion.
- `tests/twoFactor.test.ts` — full 2FA lifecycle (setup, login verification, backup codes, disable).
- `tests/error-handling.test.ts` — validates localized error payloads and status codes.

The Jest environment runs purely on TypeScript sources; compiled JS fixtures were removed in 2024 to avoid drift. Cleanup routines execute sequentially to prevent Prisma deadlocks uncovered during the 2FA refactor.

---

## 📎 Related Files

- `src/controllers/auth.controllers.ts`
- `src/services/userService.ts`
- `src/services/sessionService.ts`
- `src/services/twoFactorService.ts`
- `src/middleware/sessionAuth.ts`
- `src/middleware/validation.ts`
- `tests/auth.test.ts`
- `tests/twoFactor.test.ts`

---

**Status:** ✅ Production Ready
