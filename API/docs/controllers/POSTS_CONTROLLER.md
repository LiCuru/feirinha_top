# Posts Controller Documentation

**File:** `src/controllers/posts.controllers.ts`  
**Last Updated:** November 2025  
**Responsibility:** Marketplace post creation, retrieval, updates, and deletions with enhanced ownership verification  
**Primary Service:** `PostService`

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Responsibilities](#-responsibilities)
3. [Endpoint Reference](#-endpoint-reference)
4. [Enhanced Ownership Model](#-enhanced-ownership-model)
5. [Request & Ownership Flow](#-request--ownership-flow)
6. [Temporal Data Model](#-temporal-data-model)
7. [Error Handling](#-error-handling)
8. [Testing](#-testing)
9. [Related Files](#-related-files)

---

## 🧭 Overview

The posts controller exposes the marketplace CRUD endpoints while delegating every business rule to `PostService`. Controllers perform quick validations, ensure the requester is authenticated when needed, and translate service responses into localized JSON payloads.

Key traits:

- **Thin controller:** no direct Prisma calls; all persistence, ownership checks, and temporal writes sit in `PostService`.
- **Enhanced ownership:** supports direct ownership, cooperativa membership, and grupo membership verification.
- **Temporal history:** names, descriptions, and prices are versioned in dedicated tables. Controllers simply echo the latest snapshot returned by the service.
- **Localized messaging:** Portuguese responses keep parity with UI copy and Jest snapshots.

---

## 🎯 Responsibilities

### Controller duties

- Enforce authentication where required (`createPost`, `updatePost`, `deletePost`).
- Extract route parameters and body payloads pre-validated by Joi schemas defined in `middleware/validation.ts`.
- Return the `post` object provided by the service, along with status-specific messages.
- Catch errors and delegate to `handleServiceError`.

### Delegated to `PostService`

- **Multi-level ownership verification:**
  - Direct ownership (matching `created_by` or `usuario_id` against `req.user.id`)
  - Cooperativa membership verification (temporal table query)
  - Grupo membership verification (temporal table query)
- Temporal table writes and transactions.
- Normalization of price fields and optional description handling.
- Cascade deletion of related temporal rows and image links.

---

## 📌 Endpoint Reference

| Method & Path | Middleware | Description |
|---------------|------------|-------------|
| `POST /posts` | `authenticateSession`, `validateBody(postSchema)` | Creates a new marketplace post for the authenticated user. The service writes base row + temporal snapshots, returning the hydrated post. |
| `GET /posts` | — | Lists public posts with current name/description/price and related metadata. Supports the legacy `excludeDireita` toggle (see below) and returns the `direita` flag for each result. |
| `GET /posts/:id` | `validateParams(idSchema)` | Retrieves a single post by ID, including owner info and attached images. Returns 404 when missing. |
| `PUT /posts/:id` | `authenticateSession`, `validateParams(idSchema)`, `validateBody(postUpdateSchema)` | Applies partial updates. The service validates ownership (including cooperativa/grupo membership), appends temporal history records, and returns the updated snapshot. |
| `DELETE /posts/:id` | `authenticateSession`, `validateParams(idSchema)` | Removes a post owned by the requester or accessible via cooperativa/grupo membership. Cascades through temporal tables and detaches related images. |
| `GET /posts/:postId/approval-status` | `validateParams(postIdSchema)` | **Public route** that checks if a post has all required attributes (nome, descricao, imagem) and if they're all approved. Returns approval status and missing/rejected attributes. |

> The legacy handler `getMyPosts` is still exported for compatibility but no longer mounted in `src/index.ts`. Clients should rely on `/posts` with filters or future profile endpoints.

#### `GET /posts` filters

| Query Param | Aliases | Type | Description |
|-------------|---------|------|-------------|
| `excludeDireita` | `exclude_direita`, `semDireita`, `sem_direita` | `true/false` | Convenience toggle that removes right-wing posts when `true`. Defaults to `false` for backwards compatibility. |

Responses mirror the structure returned by `PostService.getPosts`, including `direita`, owner info, and the latest temporal snapshot for `nome`, `descricao`, and `preco`.

---

## 🔐 Enhanced Ownership Model

### Multi-Level Access Control

Posts can be modified by users who have any of the following relationships:

1. **Direct Ownership**
   - User is the post creator (`post.created_by === user.id`)
   - User is the post owner (`post.usuario_id === user.id`)

2. **Cooperativa Membership**
   - Post belongs to a cooperativa (`post.cooperativa_id` is set)
   - User is a current member of that cooperativa
   - Membership determined by latest temporal record with `modification_type` of 'add' or 'join'

3. **Grupo Membership**
   - Post belongs to a grupo (`post.grupo_id` is set)
   - User is a current member of that grupo
   - Membership determined by latest temporal record with `modification_type` of 'add' or 'join'

### Temporal Membership Tables

Membership is tracked via temporal tables that maintain full audit history:

```
cooperativa_usuario
├─ cooperativa_id (FK -> cooperativa.id)
├─ usuario_id (FK -> usuario.id)
├─ timestamp (auto-generated)
├─ modified_by (FK -> usuario.id)
└─ modification_type ('add', 'remove', 'join', etc.)
   PK: (cooperativa_id, usuario_id, timestamp)

grupo_usuario
├─ grupo_id (FK -> grupo.id)
├─ usuario_id (FK -> usuario.id)
├─ timestamp (auto-generated)
├─ modified_by (FK -> usuario.id)
└─ modification_type ('add', 'remove', 'join', etc.)
   PK: (grupo_id, usuario_id, timestamp)
```

### Ownership Verification Process

When a user attempts to modify a post, `PostService.verifyPostOwnership()`:

1. Checks direct ownership first (fastest path)
2. If post has `cooperativa_id`, queries latest cooperativa membership
3. If post has `grupo_id`, queries latest grupo membership
4. Returns `true` if any condition is met, `false` otherwise

This enables collaborative management of shared posts while maintaining security.

---

## 🔄 Request & Ownership Flow

1. **Creation (`POST /posts`)**
   - Middleware authenticates the user and validates payload.
   - Controller pulls body fields (`nome`, `preco`, `descricao`, `tipo`) and attaches the authenticated user ID.
   - `PostService.createPost` performs the insert and returns the fully hydrated post record.
   - Response: `201` with `{ message: 'Post criado com sucesso', post }`.

2. **Updates (`PUT /posts/:id`)**
   - Request passes through auth + Joi update schema.
   - Controller converts `:id` to number and calls `PostService.updatePost(id, req.user.id, payload)`.
   - Service performs **enhanced ownership verification**:
     - Checks if user is creator/owner
     - Checks cooperativa membership if applicable
     - Checks grupo membership if applicable
   - If authorized, opens a transaction and writes temporal rows for every field that changed.
   - Response: `200` with updated post snapshot.
   - Error: `403 Forbidden` if user lacks permission.

3. **Deletion (`DELETE /posts/:id`)**
   - Authenticated user triggers `PostService.deletePost(id, req.user.id)`.
   - Service performs same **enhanced ownership verification** as updates.
   - If authorized, deletes the base row, temporal history, and any linked images.
   - Response: `200` with `{ message: 'Post deletado com sucesso' }`.
   - Error: `403 Forbidden` if user lacks permission.

### Example Access Scenarios

```typescript
// Scenario 1: Direct ownership
User A creates post → User A can update/delete ✅

// Scenario 2: Cooperativa membership
User A creates post for Cooperativa X
User B is member of Cooperativa X
→ User B can update/delete post ✅

// Scenario 3: Grupo membership
User A creates post for Grupo Y
User C is member of Grupo Y
→ User C can update/delete post ✅

// Scenario 4: No access
User A creates personal post
User D has no relationship to post/cooperativa/grupo
→ User D cannot update/delete post ❌ (403 Forbidden)
```

---

## 🗂️ Temporal Data Model

`PostService` maintains history across three temporal tables:

```
post
├─ id
├─ usuario_id
├─ created_at

post_nome
├─ post_id
├─ nome
└─ timestamp

post_descricao
├─ post_id
├─ descricao
└─ timestamp

post_preco
├─ post_id
├─ preco
└─ timestamp
```

- The latest record per table defines the "current" view returned to controllers.
- Updates append new rows instead of overwriting, enabling audit trails and analytics.
- Deletes cascade to all temporal tables to avoid orphaned history.

---

## 🧯 Error Handling

`handleServiceError` maps service-level exceptions to HTTP responses. Notable scenarios:

| Error | Status | Trigger |
|-------|--------|---------|
| `ValidationError` | 400 | Invalid payload after Joi conversion (e.g., negative price). |
| `UnauthorizedError` | 401 | Missing session for protected routes. |
| `ForbiddenError` | 403 | Attempt to update/delete someone else’s post. |
| `NotFoundError` | 404 | Post ID does not exist (or soft-deleted). |
| Generic `Error` | 500 | Unexpected Prisma or transaction failure. |

---

## 🧪 Testing

Marketplace coverage lives in:

- `tests/posts.test.ts` — creation, updates, deletions, ownership guards, and happy-path retrieval.
- `tests/post-basic.test.ts` — temporal table assertions and price history scenarios.
- `tests/error-handling.test.ts` — verifies localized error payloads and status codes.

All suites run against the TypeScript source with sequential DB cleanup to avoid Prisma deadlocks.

---

## 📎 Related Files

- `src/controllers/posts.controllers.ts`
- `src/services/postService.ts`
- `src/middleware/validation.ts`
- `tests/posts.test.ts`
- `tests/post-basic.test.ts`
- `public/uploads/imagens/` (for associated images managed by the image controller)

---

**Status:** ✅ Production Ready

## 🗂️ Temporal Data Model (Extended)

### Post Tables

`PostService` maintains history across multiple temporal tables:

```
post
├─ id
├─ usuario_id
├─ cooperativa_id (nullable, FK -> cooperativa.id)
├─ grupo_id (nullable, FK -> grupo.id)
├─ created_by
├─ tipo
├─ banned
├─ direita
└─ timestamp

post_nome
├─ post_id
├─ nome
├─ modified_by
├─ aprovado (moderation status)
└─ timestamp

post_descricao
├─ post_id
├─ descricao
├─ modified_by
├─ aprovado (moderation status)
└─ timestamp

post_preco
├─ post_id
├─ preco
├─ modified_by
└─ timestamp

post_imagem
├─ post_id
├─ imagem_id (FK -> imagem.id)
├─ modified_by
└─ timestamp
```

### Membership Temporal Tables

```
cooperativa_usuario
├─ cooperativa_id (FK -> cooperativa.id)
├─ usuario_id (FK -> usuario.id)
├─ timestamp
├─ modified_by (FK -> usuario.id)
└─ modification_type ('add', 'remove', 'join', etc.)
   PK: (cooperativa_id, usuario_id, timestamp)

grupo_usuario
├─ grupo_id (FK -> grupo.id)
├─ usuario_id (FK -> usuario.id)
├─ timestamp
├─ modified_by (FK -> usuario.id)
└─ modification_type ('add', 'remove', 'join', etc.)
   PK: (grupo_id, usuario_id, timestamp)
```

**Key Points:**
- The latest record per table defines the "current" view
- Updates append new rows instead of overwriting
- Full audit trail for membership changes
- **Cooperativa/Grupo assignment:** Set via `cooperativa_id` and `grupo_id` on post
- Membership status determined by latest `modification_type`

---

## 🧯 Error Handling (Enhanced)

`handleServiceError` maps service-level exceptions to HTTP responses:

| Error | Status | Trigger |
|-------|--------|---------|
| `ValidationError` | 400 | Invalid payload after Joi conversion (e.g., negative price). |
| `UnauthorizedError` | 401 | Missing session for protected routes. |
| `ForbiddenError` | 403 | Attempt to update/delete post without proper ownership/membership. |
| `NotFoundError` | 404 | Post ID does not exist (or soft-deleted). |
| Generic `Error` | 500 | Unexpected Prisma or transaction failure. |

### Enhanced Ownership Error Messages

```json
{
  "error": "Você não tem permissão para atualizar este post"
}
```

This indicates the user:
- Is not the creator/owner
- Is not a member of the post's cooperativa
- Is not a member of the post's grupo

---

## 🧪 Testing (Comprehensive)

### Test Suites

- **`tests/posts.test.ts`** — General CRUD operations, ownership guards, retrieval
- **`tests/posts-basic.test.ts`** — Temporal table assertions, price history
- **`tests/ownership-enhanced.test.ts`** ⭐ **NEW** — Multi-level ownership:
  - Direct ownership (4 tests)
  - Cooperativa membership (5 tests)
  - Grupo membership (5 tests)
  - Mixed access scenarios (3 tests)
  - Edge cases (5 tests)
  - Multiple memberships (1 test)
- **`tests/ownership.test.ts`** — Legacy ownership tests
- **`tests/error-handling.test.ts`** — Localized error payloads

**Total Coverage:** 58+ tests, all passing ✅

### Scenarios Covered

✅ Direct post ownership  
✅ Cooperativa member can modify cooperativa posts  
✅ Grupo member can modify grupo posts  
✅ Non-members denied (403 Forbidden)  
✅ Cross-group access denied  
✅ Posts with both cooperativa AND grupo  
✅ Multiple cooperativa memberships  
✅ Temporal membership status  
✅ Parameter validation  

---

## 🔒 Security Considerations

### Parameter Sanitization

All route parameters validated via Joi schemas:

```typescript
validateParams(postIdSchema) // Ensures positive integer
```

**Protection:**
- ✅ SQL injection prevention
- ✅ XSS attack prevention
- ✅ Type coercion validation
- ✅ Range validation (positive integers)

### Ownership Verification

Multi-level security model:
- **Defense in depth:** Multiple verification layers
- **Least privilege:** Only authorized users can modify
- **Audit trail:** All membership changes tracked
- **Temporal validation:** Uses current membership status
- **Type safety:** TypeScript enforces correct types

### Content Moderation

Attributes subject to approval:
- `nome` (name)
- `descricao` (description)
- `imagem` (images)

---

## 📎 Related Files (Updated)

- `src/controllers/posts.controllers.ts` — Controller endpoints
- `src/services/postService.ts` — Business logic, ownership verification
- `src/middleware/validation.ts` — Joi schemas, sanitization
- `prisma/schema.prisma` — Database schema, temporal tables
- `tests/posts.test.ts` — General CRUD tests
- `tests/posts-basic.test.ts` — Temporal tests
- **`tests/ownership-enhanced.test.ts`** — Enhanced ownership tests ⭐
- `tests/ownership.test.ts` — Legacy ownership tests
- `public/uploads/imagens/` — Image storage

---

**Status:** ✅ Production Ready (Enhanced with Cooperativa/Grupo Support)  
**Last Updated:** November 2025  
**Security Audit:** November 2025  
**Test Coverage:** 58+ tests passing (23 for enhanced ownership)
