# Controllers Documentation - Overview

> HISTÓRICO (revisado 2026-09-11): este documento descreve os 4 controllers e o modelo `post` de fev/nov 2025; os arquivos `AUTH_CONTROLLER.md` etc. que ele referencia não existem mais. O padrão "controller fino → service → Prisma" continua valendo, mas a lista atual de controllers (33), middlewares e famílias de rotas está em `docs/ARCHITECTURE.md`.

**Last Updated:** February 2025  
**Feirinha de Sementes API Version:** 2.0 (Refactored)

---

## 📚 Table of Contents

1. [Architecture Overview](#-architecture-overview)
2. [Controller Summary](#-controller-summary)
3. [Quick Reference](#-quick-reference)
4. [Service Overview](#-service-overview)
5. [Middleware Overview](#-middleware-overview)
6. [Design Patterns](#-design-patterns)
7. [Common Conventions](#-common-conventions)
8. [Testing Strategy](#-testing-strategy)
9. [Related Documentation](#-related-documentation)

---

## 🏗️ Architecture Overview

The Feirinha de Sementes API follows a **thin controller pattern** with all four controllers delegating business logic to a dedicated service layer. This architecture provides clear separation of concerns and maintainable code.

### High-Level Architecture

```
┌─────────────────────────────────────────────────┐
│              HTTP Request (Client)               │
└─────────────────┬───────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│            Middleware Layer                      │
│  • Authentication (sessionAuth)                  │
│  • Validation (Joi schemas)                      │
│  • Sanitization (input cleaning)                 │
│  • Rate Limiting (DDoS protection)               │
└─────────────────┬───────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│            Controller Layer (THIN)               │
│  • Extract request data                          │
│  • Basic validation                              │
│  • Call service methods                          │
│  • Format HTTP responses                         │
│  • Handle errors                                 │
└─────────────────┬───────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│            Service Layer (BUSINESS LOGIC)        │
│  • Business rules                                │
│  • Data validation                               │
│  • Database operations                           │
│  • Transaction management                        │
│  • Ownership verification                        │
│  • Complex computations                          │
└─────────────────┬───────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│            Database (Prisma ORM)                 │
│  • PostgreSQL                                    │
│  • Temporal tables                               │
│  • Relations and joins                           │
└─────────────────┬───────────────────────────────┘
                  ↓
┌─────────────────────────────────────────────────┐
│              HTTP Response (Client)              │
└─────────────────────────────────────────────────┘
```

---

## 📊 Controller Summary

### Complete Controller Breakdown

- **`auth.controllers.ts`** — 16 mounted endpoints covering registration, login, session management, password recovery, account deletion, and the entire two-factor authentication (2FA) flow. Relies on `UserService`, `SessionService`, `TwoFactorService`, and Prisma utilities for token lifecycle.
- **`usuarios.controllers.ts`** — 7 endpoints for administrative user creation, public user listings, user detail lookup, and CEP/ZIP code management. Delegates to `UserService`, `CepService`, and `EmailService`.
- **`posts.controllers.ts`** — 5 active marketplace endpoints (create, list, view, update, delete) that enforce ownership checks through `PostService`. The legacy `getMyPosts` handler remains available for reuse but is not mounted.
- **`imagens.controllers.ts`** — 3 endpoints for secure uploads, listing images by user, and deletion. Uses the exported `upload` Multer instance plus `ImageService`’s file-signature validation and storage helpers.

> **Tip:** All controllers expose thin wrappers that gather request context, call the appropriate service, and map service errors via `handleServiceError`.

### Refactoring Impact (snapshot)

| Metric | Oct/2023 Monolith | Feb/2025 Architecture | Status |
|--------|-------------------|-----------------------|--------|
| Controllers touching Prisma directly | 42+ calls | 0 calls | ✅ Eliminated |
| Business logic in controllers | High | Centralized in services | ✅ Contained |
| Mounted controllers | `auth`, `usuarios`, `produtos` | `auth`, `usuarios`, `posts`, `imagens` | ✅ Better separation |
| Two-factor support | Not available | Full TOTP + backup codes | ✅ Added |
| Test coverage | 100% | 100% | ♻️ Maintained |

> Historical line-count stats are kept in the refactoring summary documents referenced below.

---

## 🔍 Quick Reference

### Authentication & Sessions

```
POST   /register                         - Creates a public user and sends verification email (public)
POST   /auth/login                       - Authenticates credentials and signals if 2FA is required (public)
POST   /auth/logout                      - Ends the current session using the sent token (stateless)
POST   /auth/logout-all                  - Revokes all sessions of the logged-in user (auth)
GET    /auth/me                          - Returns basic data of the authenticated session (auth)
GET    /auth/profile                     - Returns complete profile and social media (auth)
GET    /auth/verify-email                - Confirms email via HMAC token sent to user (public)
PUT    /auth/change-password             - Changes password after validating current password and history (auth)
POST   /auth/reset-password-request      - Generates reset token and triggers async email (public)
POST   /auth/reset-password              - Resets password using valid token and marks as used (public)
DELETE /auth/me                          - Soft deletes account + session cleanup (auth)
```

### Two-Factor Authentication (2FA)

```
POST   /auth/2fa/setup                   - Generates TOTP secret, QR Code and backup codes (auth)
POST   /auth/2fa/verify-setup            - Validates TOTP token and enables 2FA (auth)
POST   /auth/2fa/verify-login            - Completes login with TOTP or backup code (public)
POST   /auth/2fa/disable                 - Disables 2FA after validating current password (auth)
POST   /auth/2fa/regenerate-backup-codes - Recreates and returns new backup codes (auth)
GET    /auth/2fa/status                  - Checks 2FA status and code count (auth)
```

### User & CEP Management

```
POST   /usuarios                         - Creates complete user (administrative use) (rate limited)
GET    /usuarios                         - Lists active users (not deleted, not banned)
GET    /usuarios/:id                     - Returns user by ID
POST   /cep                              - Adds CEP to catalog (auth + ViaCEP)
GET    /cep/:cep                         - Searches stored CEP
GET    /me/ceps                          - Lists CEPs registered by authenticated user
```

### Content & Media

```
POST   /posts                            - Creates authenticated post with Joi validation
GET    /posts                            - Lists public posts with latest version
GET    /posts/:id                        - Details post by ID (public)
PUT    /posts/:id                        - Updates post of authenticated owner
DELETE /posts/:id                        - Removes post of authenticated owner

POST   /imagens                          - Secure upload (3MB) linked to authenticated session
GET    /imagens/user/:userId             - Lists images by user
DELETE /imagens/:id                      - Removes image (service validates ownership)
```

---

## 🛠️ Service Overview

| Service | Scope | Main Responsibilities | Direct Consumers |
|---------|-------|----------------------|------------------|
| `userService.ts` | Users | Registration, login, profiles, email verification, password change/reset, password history, bans | `auth.controllers`, `usuarios.controllers` |
| `sessionService.ts` | Sessions | Token generation/validation, sliding renewal, individual or global logout, expiration cleanup | `auth.controllers`, `sessionAuth`, `sessionCleanupService` |
| `twoFactorService.ts` | Security | TOTP secret generation, QR code, backup codes, token verification and 2FA status | 2FA flows in `auth.controllers` |
| `postService.ts` | Marketplace | Post CRUD, temporal history, ownership verification and transactions | `posts.controllers` |
| `imageService.ts` | Media | MIME signature validation, local storage persistence, linking to users/posts, secure removal | `imagens.controllers` |
| `cepService.ts` | Location | ViaCEP integration, internal CEP cache, user-CEP binding | `usuarios.controllers` (CEP routes) |

### Support Services and Scheduled Tasks

- **`emailService.ts`** — Abstracts Nodemailer, including safe fallback when SMTP is not configured.
- **`passwordHistoryService.ts`** — Enforces password non-reuse policy and audits changes.
- **`sessionDetailService.ts`** — Records session metadata (device, geolocation) for auditing and dashboards.
- **`activityLogService.ts`** — Centralizes user action logs with advanced filters.
- **`sessionCleanupService.ts`** — Executes `SessionService.cleanupExpiredSessions()` at configurable intervals.
- **`passwordResetTokenCleanupService.ts`** — Removes expired reset tokens to prevent sensitive data leakage.
- **`activityLogCleanupService.ts`** — Prunes old logs following configurable retention SLAs.

> When adding business logic, create or extend an existing service instead of inflating controllers — unit tests focus exactly on these services.

---

## 🧰 Middleware Overview

| Middleware | Role | Where Used |
|------------|------|------------|
| `authenticateSession` (`sessionAuth.ts`) | Extracts token (Bearer or cookie), validates session via `SessionService`, injects `req.user` and `req.sessionId` | Authenticated routes (`/auth/me`, `/posts`, `/imagens`, `/cep`, etc.) |
| `optionalAuth` (`sessionAuth.ts`) | Graceful authentication attempt, but continues flow even without valid session | Public endpoints that can customize response with user (e.g., future feeds) |
| `validateBody` / `validateParams` (`validation.ts`) | Executes Joi schemas and returns 400 with localized messages | All input-sensitive routes (register, login, posts, CEP) |
| `sanitizeBody` (`validation.ts`) | Sanitizes strings (XSS, HTML, scripts) before validation | Global middleware applied before validations |
| `createRateLimiter` (`validation.ts`) | Resilient in-memory rate limiter, disabled in tests, with specific messages | Login, register, uploads, CEP lookup |
| `upload` (`imagens.controllers.ts`) | Multer instance with MIME/signature validation and size limits | `POST /imagens` route |

### Additional Notes

- **Dedicated sanitization**: Functions like `sanitizeString`, `sanitizeName`, `sanitizePostName` and `sanitizePrice` are reused by schemas and `sanitizeBody` to ensure consistency.
- **Ownership helpers**: `ownership.ts` maintains `requireSameUserParam` active for routes that depend on user `:id`; product functions return 501 as they have been migrated to the posts domain.
- **Error layer**: All middlewares return responses in Portuguese with `{ error, details }` format, aligning UX with automated tests.

---

## 🎯 Design Patterns

### 1. Thin Controller Pattern

**All controllers follow this structure:**

```typescript
export const functionName = async (req: Request, res: Response): Promise<void> => {
    try {
        // Step 1: Extract data from request
        const { param1 } = req.params;
        const { field1, field2 } = req.body;
        const userId = req.user?.id;
        
        // Step 2: Basic validation (quick fails)
        if (!field1 || !field2) {
            res.status(400).json({
                error: 'Missing required fields',
                details: ['field1 and field2 are required']
            });
            return;
        }
        
        // Step 3: Call service method (business logic)
        const result = await ServiceName.methodName(param1, field1, field2, userId);
        
        // Step 4: Format and return success response
        res.status(200).json({
            message: 'Operation successful',
            data: result
        });
        
    } catch (error) {
        // Step 5: Centralized error handling
        handleServiceError(error, res);
    }
};
```

**Benefits:**
- ✅ Consistent structure across all endpoints
- ✅ Easy to understand and maintain
- ✅ Business logic isolated in services
- ✅ Testable at service layer
- ✅ HTTP concerns separated from business concerns

### 2. Service Delegation Pattern

**Controllers NEVER:**
- ❌ Make direct database queries
- ❌ Contain business logic
- ❌ Perform complex calculations
- ❌ Handle transactions
- ❌ Verify ownership/permissions

**Controllers ALWAYS:**
- ✅ Extract request data
- ✅ Perform basic validation
- ✅ Call service methods
- ✅ Format responses
- ✅ Handle HTTP status codes

### 3. Error Handling Pattern

**Centralized via `handleServiceError()`:**

```typescript
// In service layer
if (condition) {
    throw new ValidationError('Specific error message');
}

// In controller
try {
    const result = await Service.method();
    res.status(200).json(result);
} catch (error) {
    handleServiceError(error, res); // Automatic HTTP status mapping
}
```

**Error Types and HTTP Status Mapping:**
- `ValidationError` → 400 Bad Request
- `UnauthorizedError` → 401 Unauthorized
- `ForbiddenError` → 403 Forbidden
- `NotFoundError` → 404 Not Found
- `ConflictError` → 409 Conflict
- `UnprocessableError` → 422 Unprocessable Entity
- `Error` (generic) → 500 Internal Server Error

---

## 📜 Common Conventions

### Naming Conventions

**Controllers:**
- Files: `{resource}.controllers.ts`
- Functions: `{action}{Resource}()` - camelCase
- Exports: Named exports only

**Routes:**
- RESTful conventions
- Plural resource names: `/posts`, `/imagens`, `/usuarios`
- ID parameters: `/:id`
- Custom actions: `/{resource}/{action}` - e.g., `/auth/logout-all`

**Responses:**

**Success:**
```typescript
// Single resource
{
  "message": "Operation successful",
  "data": { ... }
}

// Collection
{
  "message": "Resources retrieved",
  "data": [ ... ],
  "count": 42
}

// Simple success
{
  "message": "Deleted successfully"
}
```

**Error:**
```typescript
{
  "error": "Error message",
  "details": ["Specific detail 1", "Specific detail 2"]
}
```

### Status Codes

**Success:**
- `200 OK` - GET, PUT (update)
- `201 Created` - POST (create)
- `204 No Content` - DELETE (no body)

**Client Errors:**
- `400 Bad Request` - Invalid input
- `401 Unauthorized` - Not authenticated
- `403 Forbidden` - Authenticated but no permission
- `404 Not Found` - Resource doesn't exist
- `409 Conflict` - Resource already exists
- `413 Payload Too Large` - File too big
- `415 Unsupported Media Type` - Wrong file type
- `422 Unprocessable Entity` - Validation failed

**Server Errors:**
- `500 Internal Server Error` - Unexpected error

---

## 🧪 Testing Strategy

### Test Organization

```
tests/
├── auth.test.ts               # 29 tests - Authentication endpoints
├── users.test.ts              # 21 tests - User management
├── posts.test.ts              # 21 tests - Post CRUD
├── posts-basic.test.ts        # 20 tests - Post temporal tables
├── ownership-enhanced.test.ts # 23 tests - Enhanced ownership ⭐ NEW
├── ownership.test.ts          # 11 tests - Legacy ownership checks
├── images.test.ts             # 10 tests - Image upload/delete
├── cep.test.ts                #  8 tests - ZIP code operations
├── error-handling.test.ts     # 15 tests - Error scenarios
└── ... (more test files)
```

**Total:** 235+ tests, 14 test suites, 100% passing ✅  
**NEW:** 23 tests specifically for enhanced ownership verification

### Test Coverage by Controller

| Controller | Test Files | Tests | Coverage |
|-----------|-----------|-------|----------|
| auth.controllers.ts | auth.test.ts | 29 | 100% |
| usuarios.controllers.ts | users.test.ts, cep.test.ts | 29 | 100% |
| posts.controllers.ts | posts.test.ts, posts-basic.test.ts, ownership-enhanced.test.ts | 64 | 100% |
| imagens.controllers.ts | images.test.ts, ownership.test.ts | 21 | 100% |

**Enhanced Testing:** 23 new tests for cooperativa/grupo ownership verification ⭐

### Testing Principles

1. **Unit Tests at Service Layer:** Test business logic in services
2. **Integration Tests at Controller Layer:** Test HTTP endpoints
3. **No Mocking of Services:** Test real service behavior
4. **Database Cleanup:** Each test has isolated data
5. **Ownership Tests:** Verify authorization checks
6. **Error Scenarios:** Test all error paths

---

## 📖 Detailed Documentation

### Individual Controller Documentation

Each controller has its own detailed documentation file:

1. **[Auth Controller](./AUTH_CONTROLLER.md)** (268 lines)
    - 16 endpoints covering registration, login, password reset, account deletion and complete 2FA flow
    - Email verification with HMAC tokens and notification dispatch via `emailService`
    - Session management (`logout`, `logout-all`) and reset tokens with tracking
    - Complete TOTP support, backup codes and attempt auditing

2. **[User Controller](./USUARIOS_CONTROLLER.md)** (248 lines)
    - 7 active endpoints (administrative creation, public listings, and lookup by ID)
    - Deep integration with `CepService` for registration, search and listing of CEPs linked to logged-in user
    - Triggers verification emails post-creation when necessary

3. **[Posts Controller](./POSTS_CONTROLLER.md)** (255+ lines) **✨ ENHANCED**
    - 6 REST endpoints (create/list/show/update/delete/approval-status)
    - **Multi-level ownership verification** (direct, cooperativa, grupo)
    - Orchestrates `PostService` to validate ownership, temporal history and transactions
    - **NEW:** Cooperativa and grupo membership support
    - **NEW:** Temporal membership tracking and verification
    - Handler `getMyPosts` remains available for future exposure
    - See also: **[Enhanced Ownership Documentation](../ENHANCED_OWNERSHIP.md)**

4. **[Images Controller](./IMAGENS_CONTROLLER.md)** (159 lines)
    - 3 endpoints (upload, listing by user and deletion) using in-memory Multer
    - Delegates to `ImageService` to validate MIME signature, extension and size
    - Compatible with local storage and prepared for extensions like CDN

### Service Documentation

Services contain all business logic:

1. **UserService** (520 lines)
   - User creation and authentication
   - Email verification
   - Password management
   - Profile management

2. **PostService** (480+ lines) **✨ ENHANCED**
   - Post CRUD operations
   - **Multi-level ownership verification** (direct, cooperativa, grupo)
   - Temporal table management (post_nome, post_descricao, post_preco, post_imagem)
   - **NEW:** `verifyPostOwnership()` method for enhanced permissions
   - **NEW:** Temporal membership status verification
   - Transaction handling
   - See also: **[Enhanced Ownership Documentation](../ENHANCED_OWNERSHIP.md)**

3. **ImageService** (250 lines)
   - Image upload and storage
   - File system operations
   - Image-post linking
   - Ownership checks

4. **SessionService**
    - Session creation and deletion
    - Multi-device logout
    - Session validation and automatic renewal

5. **TwoFactorService**
    - TOTP secret generation, QR Code and backup codes
    - Token validation in login and setup flow
    - Deactivation and auditing of 2FA attempts

6. **CEPService**
    - ViaCEP integration with local cache and UF/region normalization
    - CEP linking to authenticated users
    - Network error handling and friendly messages

7. **SessionDetailService**
    - Device fingerprint recording (device, browser, OS)
    - Session history and statistics for users
    - `last_activity_time` update and duration calculation

8. **ActivityLogService**
    - Audit trail persistence per session and user
    - Advanced filters (resource, HTTP method, status)
    - SLA-oriented cleanup via `activityLogCleanupService`

9. **EmailService**
    - Transactional email sending (verification and reset) via configurable SMTP
    - Safe fallback when `EMAIL_VERIFY_DISABLED=true`

10. **PasswordHistoryService**
     - Prevents reuse of old passwords
     - Synchronizes with `SessionService` to terminate sessions after change

11. **SessionCleanupService** / **PasswordResetTokenCleanupService** / **ActivityLogCleanupService**
     - Scheduled jobs for removal of expired sessions, tokens and old logs
     - Automatic success/error logging and tolerance for environments without migrated tables

---

## 🔐 Security Features

### Authentication & Authorization

**Session-Based Authentication:**
- Session tokens stored in database
- Configurable expiration
- Multi-device support
- Secure logout (all devices)

**Authorization Levels:**
1. **Public** - No authentication required
2. **Authenticated** - Valid session required
3. **Owner** - Resource ownership required
4. **Admin** - Admin role required

### Input Validation

**Three Layers:**
1. **Middleware** - Joi schemas validate structure
2. **Controller** - Basic null/undefined checks
3. **Service** - Business rule validation

### Rate Limiting

**Applied at Route Level:**
- Login: 100 attempts per 15 minutes
- Registration: 10 per 15 minutes
- Password change: 3 per hour
- Password reset: 3 per hour
- Image upload: 20 per minute
- CEP lookup: 20 per minute

### File Upload Security

**Images Controller:**
- File type validation (extension + MIME)
- File size limits (5MB)
- Unique filenames (prevent overwrites)
- Ownership-based deletion
- Prepared for magic bytes validation

---

## 🚀 Performance Optimizations

### Database

**Temporal Tables:**
- Efficient history queries
- Point-in-time lookups
- Minimal overhead

**Indexes:**
- Primary keys on all tables
- Foreign keys indexed
- Temporal table timestamps indexed

**Cascade Deletes:**
- Automatic cleanup of related records
- Prevents orphaned data
- Database-level enforcement

### Caching

**Prepared For:**
- Session caching (Redis)
- CEP data caching
- User profile caching
- Query result caching

---

## 📚 Related Documentation

### API Documentation
- [ENHANCED_OWNERSHIP.md](../ENHANCED_OWNERSHIP.md) - **NEW:** Enhanced ownership verification ⭐
- [FINAL_REFACTORING_SUMMARY.md](../FINAL_REFACTORING_SUMMARY.md) - Complete refactoring journey
- [AUTH_CONTROLLER_SEPARATION_COMPLETE.md](../AUTH_CONTROLLER_SEPARATION_COMPLETE.md) - Auth separation details
- [AUTH_CONTROLLER_ANALYSIS.md](../AUTH_CONTROLLER_ANALYSIS.md) - Decision analysis

### Database Documentation
- [DATABASE_SESSIONS.md](../DATABASE_SESSIONS.md) - Session management
- [API_ENDPOINTS.md](../API_ENDPOINTS.md) - Complete endpoint list

### Architecture Decisions
- Thin controller pattern rationale
- Service layer design
- Error handling strategy
- Temporal table architecture

---

## 🎓 Developer Guide

### Adding a New Endpoint

**Step 1: Create Controller Function**
```typescript
// In src/controllers/{resource}.controllers.ts
export const newAction = async (req: Request, res: Response): Promise<void> => {
    try {
        const data = req.body;
        const result = await ResourceService.newMethod(data);
        res.status(200).json({ message: 'Success', data: result });
    } catch (error) {
        handleServiceError(error, res);
    }
};
```

**Step 2: Add Service Method**
```typescript
// In src/services/{resource}Service.ts
export class ResourceService {
    static async newMethod(data: any) {
        // Business logic here
        return result;
    }
}
```

**Step 3: Add Route**
```typescript
// In src/index.ts
taskRouter.post('/resource/action',
    authenticateSession,           // if auth required
    validateBody(schema),          // if validation needed
    newAction
);
```

**Step 4: Add Tests**
```typescript
// In tests/{resource}.test.ts
describe('POST /resource/action', () => {
    it('should work correctly', async () => {
        const response = await request(app)
            .post('/resource/action')
            .send({ data });
        
        expect(response.status).toBe(200);
        expect(response.body.data).toBeDefined();
    });
});
```

**Step 5: Update Documentation**
- Add endpoint to this overview
- Add details to controller documentation
- Update API_ENDPOINTS.md

---

## ✅ Quality Checklist

Before deploying new controllers or endpoints:

**Code Quality:**
- [ ] Follows thin controller pattern
- [ ] Business logic in service layer
- [ ] Uses `handleServiceError()` for errors
- [ ] Input validation (Joi schemas)
- [ ] Proper HTTP status codes
- [ ] Consistent response format

**Security:**
- [ ] Authentication required (if needed)
- [ ] Ownership verified (if needed)
- [ ] Input sanitization
- [ ] Rate limiting applied
- [ ] SQL injection prevented (Prisma)

**Testing:**
- [ ] Unit tests for service methods
- [ ] Integration tests for endpoints
- [ ] Error scenarios covered
- [ ] Ownership tests (if applicable)
- [ ] 100% test coverage

**Documentation:**
- [ ] Controller documentation updated
- [ ] Service documentation updated
- [ ] API_ENDPOINTS.md updated
- [ ] Example usage provided
- [ ] Error cases documented

---

## 📞 Support & Maintenance

**Current Status:** ✅ Production Ready (Enhanced with Cooperativa/Grupo Support)  
**Test Coverage:** 100% (235+/235+ tests passing)  
**Last Major Update:** November 2025 (Enhanced Ownership)  
**Last Major Refactoring:** October 2024  
**Architecture Version:** 2.1 (Thin Controllers + Service Layer + Enhanced Ownership)

**For Questions:**
- Review individual controller documentation
- Check service layer implementation
- Review test files for examples
- Consult FINAL_REFACTORING_SUMMARY.md

**Maintainers:**
- Development Team
- See individual controller files for specific ownership

---

**© 2024 **Feirinha de Sementes Project - All controllers documented and production-ready** ✅
