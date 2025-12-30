# User Management Controller Documentation

**File:** `src/controllers/usuarios.controllers.ts`  
**Last Updated:** October 2025  
**Responsibility:** Administrative user creation, public listings, and CEP (ZIP code) management  
**Primary Services:** `UserService`, `cepService`, `emailService`

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Responsibilities](#-responsibilities)
3. [Service & Utility Dependencies](#-service--utility-dependencies)
4. [Endpoint Reference](#-endpoint-reference)
   - [User Directory](#user-directory)
   - [Relationship Management](#relationship-management)
   - [CEP Management](#cep-management)
5. [Request & Data Flow](#-request--data-flow)
6. [Error Handling](#-error-handling)
7. [Testing](#-testing)
8. [Related Files](#-related-files)

---

## 🧭 Overview

This controller keeps HTTP glue thin while delegating business rules to `UserService` and the CEP helpers. It no longer exposes generic update/delete endpoints—the corresponding account lifecycle now lives inside the authentication controller (`DELETE /auth/me`). Instead, the focus is on:

- Creating fully populated user profiles for administrative workflows.
- Serving public listings of active users (with optional ideology filters).
- Managing Brazilian CEP integration so that users can publish reliable address regions.

---

## 🎯 Responsibilities

### What the controller handles

- Validating request bodies and params through Joi middleware wired in `src/index.ts`.
- Sanitizing CEP strings and forwarding them to `cepService`.
- Linking users to CEP entries using raw Prisma helpers when the service returns new records.
- Formatting localized JSON responses that match the test suite expectations.

### What the controller avoids

- Direct business rules for user duplication, password policies, or soft deletes (handled by `UserService`).
- Performing ViaCEP lookups directly—`cepService` encapsulates remote fetches, normalization, and caching.
- Enforcing ownership/authorization logic beyond simple session checks (relies on middleware like `authenticateSession`).

---

## 🛠️ Service & Utility Dependencies

| Dependency | Purpose |
|------------|---------|
| `UserService` | Creates and queries user profiles, ensures Dup-email protection, hydrates latest temporal name |
| `cepService` (`addCepIfNotExists`, `getCepByCep`, `getCepsByUsuario`) | Fetches/creates CEP records with ViaCEP fallback and caches |
| `emailService` | Sends verification links when administrative creation changes an email |
| `prisma` client | Used to insert junction records linking users to CEPs via `cep_usuario` |
| `sanitizeString` | Prevents XSS and formatting anomalies for CEP inputs |
| `handleServiceError` | Converts thrown domain errors into HTTP responses |

---

## 📌 Endpoint Reference

### User Directory

| Method & Path | Middleware | Notes |
|---------------|------------|-------|
| `POST /usuarios` | Rate limiter + `validateBody(usuarioSchema)` | Administrative user creation. Accepts social links and optional CEP; delegates password hashing and duplicate checks to `UserService`. When a CEP is provided, the controller sanitizes it and links the resulting record to the new user.
| `GET /usuarios` | — | Lists active (non-deleted, non-banned) users. Returns basic user information including email, name, and social media handles.
| `GET /usuarios/:id` | `validateParams(idSchema)` | Returns a single user by ID. The service handles 404s for deleted/banned profiles and enriches the result with the latest name and social fields.

Responses always include the latest name and social handles for easy frontend rendering.

### Relationship Management

| Method & Path | Middleware | Summary |
|---------------|------------|---------|
| `POST /usuarios/:id/follow` | `authenticateSession`, `validateParams(idSchema)` | Follows the target user. Returns `201` when a new relationship is created and `200` when the caller already follows the target. Requests fail with `403` if a block exists in either direction.
| `DELETE /usuarios/:id/follow` | `authenticateSession`, `validateParams(idSchema)` | Unfollows the target user. Always responds `200`, indicating whether a relationship was removed.
| `POST /usuarios/:id/block` | `authenticateSession`, `validateParams(idSchema)` | Blocks the target user and tears down mutual follow/mute edges. Idempotent—subsequent calls respond `200` with `created: false`.
| `DELETE /usuarios/:id/block` | `authenticateSession`, `validateParams(idSchema)` | Removes a block if one exists. Always returns `200` with a boolean `removed` flag.
| `POST /usuarios/:id/mute` | `authenticateSession`, `validateParams(idSchema)` | Silences the target user for the caller. Returns `403` when the target has the caller blocked.
| `DELETE /usuarios/:id/mute` | `authenticateSession`, `validateParams(idSchema)` | Lifts a mute and reports the post-state via `removed`.

All three interactions reject self-targeting with a `400` `ValidationError`. Block operations automatically purge follow/mute rows so UI clients don't need to orchestrate secondary cleanups.

#### Authentication & validation

- `requireAuth` short-circuits every handler with a `401` when the session middleware fails to attach `req.user`.
- `validateParams(idSchema)` guarantees the `:id` param is numeric before the controller even runs. Self-targeting is caught in `UserService` and returned as a `400` with a localized validation message.
- Extra guard rails live in the service layer: attempting to follow someone who blocked you, or muting a user after they've blocked you, throws a `ForbiddenError` surfaced by `handleServiceError`.

#### Response payloads

| Endpoint | Success status codes | JSON shape | Notes |
|----------|---------------------|------------|-------|
| `POST /usuarios/:id/follow` | `201` (created) or `200` (already following) | `{ "message": string, "created": boolean }` | Messages stay in Portuguese for parity with mobile clients.
| `DELETE /usuarios/:id/follow` | `200` | `{ "message": string, "removed": boolean }` | `removed: false` indicates the users were not connected.
| `POST /usuarios/:id/block` | `201` (new block) or `200` (existing) | `{ "message": string, "created": boolean }` | When a block is created the service also removes follow/mute rows on both sides.
| `DELETE /usuarios/:id/block` | `200` | `{ "message": string, "removed": boolean }` | Safe to call repeatedly; idempotent.
| `POST /usuarios/:id/mute` | `201` (new mute) or `200` (already muted) | `{ "message": string, "created": boolean }` | Responds with `403` when the caller is blocked by the target.
| `DELETE /usuarios/:id/mute` | `200` | `{ "message": string, "removed": boolean }` | `removed: false` means there was no mute entry to delete.

##### Example flow

```http
POST /usuarios/42/follow
Authorization: Bearer <token>

HTTP/1.1 201 Created
Content-Type: application/json

{
   "message": "Usuário seguido com sucesso.",
   "created": true
}
```

```http
POST /usuarios/42/mute
Authorization: Bearer <token>

HTTP/1.1 403 Forbidden
Content-Type: application/json

{
   "error": "Não é possível silenciar um usuário que bloqueou você."
}
```

### CEP Management

| Method & Path | Middleware | Summary |
|---------------|------------|---------|
| `POST /cep` | `authenticateSession` + CEP limiter + inline Joi check | Adds a CEP to the catalog for the authenticated user. The controller sanitizes the incoming string, calls `addCepIfNotExists`, and links the user to the CEP via `cep_usuario` when it is newly created.
| `GET /cep/:cep` | `validateParams` (inline Joi schema) | Fetches an existing CEP from the local cache. Returns 404 if the database has no record (the controller does not call ViaCEP directly to keep reads fast).
| `GET /me/ceps` | `authenticateSession` | Lists all CEPs that the authenticated user previously added, returning count metadata for convenience.

---

## 🔄 Request & Data Flow

1. **Administrative creation (`POST /usuarios`)**
   - Joi validates the payload (name, email, strong password, optional socials/CEP).
   - `UserService.createUser` sanitizes fields, hashes the password, and writes temporal name history.
   - If a CEP accompanies the request, the controller sanitizes it and calls `addCepIfNotExists`.
   - When a new CEP is inserted, a manual `INSERT` ties the user to the CEP in `cep_usuario` for auditing purposes.

2. **CEP ingestion (`POST /cep`)**
   - Requires a valid session (`req.user`).
   - CEP strings are cleaned (`sanitizeString`) before hitting the service.
   - `cepService` handles cache lookup, ViaCEP fetch, normalization (estado/região maps), and persistence.
   - Responses distinguish between newly created (`201`) and existing (`200` with `alreadyExists: true`).

3. **CEP lookups (`GET /cep/:cep`, `GET /me/ceps`)**
   - Use sanitized params to avoid SQL injection.
   - Delegate to `getCepByCep`/`getCepsByUsuario`, which return cached results without invoking ViaCEP on reads.

---

## 🧯 Error Handling

`handleServiceError` translates domain exceptions thrown by `UserService` and `cepService`. Common cases include:

| Error | Status | Scenario |
|-------|--------|----------|
| `ValidationError` | 400 | Malformed CEP, invalid social handle |
| `ConflictError` | 409 | Attempting to create a user with an existing email |
| `ForbiddenError` | 403 | Relationship guard rails (e.g., trying to seguir/mutar alguém que bloqueou você) |
| `NotFoundError` | 404 | Requesting a user/CEP that does not exist |
| `UnauthorizedError` | 401 | Missing session for CEP-protected routes |
| Generic `Error` | 500 | Unexpected Prisma or network failures |

All responses maintain Portuguese messages to align with integration tests.

---

## 🧪 Testing

User and CEP flows are covered primarily in:

- `tests/users.test.ts` — administrative creation, listing, ideology filters, and single-user fetches.
- `tests/cep.test.ts` — CEP creation, duplicate detection, ViaCEP failure handling, and authenticated lookups.
- `tests/error-handling.test.ts` — ensures localized payloads and status codes are preserved when services throw.

---

## 📎 Related Files

- `src/controllers/usuarios.controllers.ts`
- `src/services/userService.ts`
- `src/services/cepService.ts`
- `src/middleware/validation.ts`
- `src/middleware/sessionAuth.ts`
- `tests/users.test.ts`
- `tests/cep.test.ts`

---

**Status:** ✅ Production Ready
