# Services Implementation Plan

Based on controllers analysis and database schema alignment.

## Current State Analysis

### Existing Services
- ✅ `emailService.ts` - Email sending
- ✅ `emailVerificationService.ts` - Email verification tokens
- ✅ `imageService.ts` - Image handling
- ⚠️ Other services need schema alignment

### Missing/Incomplete Services
Multiple services referenced by controllers need creation or refactoring to match the new schema.

---

## Phase 1: Core Authentication & Session Services (PRIORITY)

### 1.1 Session Service (`sessionService.ts`)
**Status**: Needs complete rewrite  
**Database Tables**: `sessao`, `sessao_detail`, `device_detail`

**Responsibilities**:
- Create session on login
- Store session token (hashed)
- Track session metadata (IP, user agent, device fingerprint)
- Link to device_detail for fingerprinting
- Validate active sessions
- Expire/revoke sessions
- Clean up expired sessions

**Key Methods**:
```typescript
- createSession(userId, deviceInfo, ipAddress)
- validateSession(sessionToken)
- revokeSession(sessionId)
- revokeAllUserSessions(userId)
- updateSessionActivity(sessionId)
- getActiveSessions(userId)
- cleanupExpiredSessions()
```

**Schema Alignment**:
- `sessao.token_hash` (SHA256 of session token)
- `sessao.expires_at` (expiration timestamp)
- `sessao.revoked_at` (manual revocation)
- `sessao_detail` for detailed metadata
- `device_detail` for device fingerprinting

---

### 1.2 Login Attempt Service (`loginAttemptService.ts`)
**Status**: Needs creation  
**Database Tables**: `login_attempt`, `usuario_lockout`

**Responsibilities**:
- Log all login attempts (success/failure)
- Track failed attempts per user
- Implement account lockout on threshold
- Support temporary vs permanent lockouts
- Provide lockout status checking

**Key Methods**:
```typescript
- recordLoginAttempt(userId, ipAddress, success, failureReason?)
- getFailedAttemptCount(userId, timeWindow)
- checkLockoutStatus(userId)
- lockAccount(userId, duration, reason)
- unlockAccount(userId)
- shouldLockAccount(userId)
```

**Schema Alignment**:
- `login_attempt.success` (boolean)
- `login_attempt.failure_reason` (e.g., "invalid_password", "account_locked")
- `usuario_lockout.locked_until` (temporary lockout)
- `usuario_lockout.permanent` (permanent ban)

---

### 1.3 Two-Factor Authentication Service (`twoFactorService.ts`)
**Status**: Exists but needs schema alignment  
**Database Tables**: `two_factor_attempt`

**Responsibilities**:
- Generate 2FA codes
- Send codes via email
- Validate codes
- Track attempts and rate limit
- Handle code expiration

**Required Changes**:
- Fix model name: `twoFactorAttempts` → `twoFactorAttempt`
- Align with `two_factor_attempt` table schema
- Integrate with login flow

**Schema Alignment**:
- `two_factor_attempt.code_hash` (hashed 2FA code)
- `two_factor_attempt.expires_at`
- `two_factor_attempt.verified_at`

---

### 1.4 Password Reset Service (`passwordResetService.ts`)
**Status**: Exists but needs review  
**Database Tables**: `password_reset`

**Responsibilities**:
- Generate password reset tokens
- Send reset emails
- Validate tokens
- Enforce expiration
- One-time use tokens

**Key Methods**:
```typescript
- createPasswordResetToken(userId)
- verifyPasswordResetToken(token)
- consumeToken(token, newPassword)
- cleanupExpiredTokens()
```

---

### 1.5 Password History Service (`passwordHistoryService.ts`)
**Status**: Exists but needs schema alignment  
**Database Tables**: `usuario_password`

**Responsibilities**:
- Store password history (hashed)
- Prevent password reuse
- Enforce password policy

**Required Changes**:
- Fix model name: `usuario_password` → `usuarioPassword`
- Validate against last N passwords

---

### 1.6 User Service (`userService.ts`)
**Status**: Exists but needs field alignment  
**Database Tables**: `usuario`

**Responsibilities**:
- User CRUD operations
- Password hashing
- Email verification flow
- User profile management

**Required Changes**:
- Remove non-existent fields (lastLogin, loginAttempts, etc.)
- Rely on related tables for session/attempt tracking
- Fix references to password reset functions

---

## Phase 2: Content Management Services

### 2.1 Post Service (`postService.ts`)
**Status**: Needs creation  
**Database Tables**: `post`, `post_nome`, `post_descricao`, `categoria`, `imagem`

**Responsibilities**:
- Create posts with vendor ID
- Update post details
- Handle post naming (via `post_nome`)
- Handle post descriptions (via `post_descricao`)
- Link posts to categories
- Manage post images
- Post approval workflow
- Soft delete posts

**Key Methods**:
```typescript
- createPost(vendorId, postData)
- updatePost(postId, updates)
- setPostName(postId, name, namedBy)
- setPostDescription(postId, description, describedBy)
- addPostImage(postId, imageId)
- removePostImage(postId, imageId)
- deletePost(postId)
- getPostById(postId)
- getPostsByVendor(vendorId)
```

**Schema Alignment**:
- `post.usuario_vendedor_id` (not usuario_id)
- `post.preco_original` + `post.desconto_porcentagem` (no preco_final)
- `post_nome.named_by`, `post_nome.named_at` (not modified_by/timestamp)
- `post_descricao.described_by`, `post_descricao.described_at`
- `post.deleted_at` for soft deletes

---

### 2.2 Post Temporal Service (`postTemporalService.ts`)
**Status**: Needs creation  
**Database Tables**: `post_temporal`

**Responsibilities**:
- Track post history
- Store snapshots of post changes
- Query historical data
- Audit trail for posts

**Key Methods**:
```typescript
- createSnapshot(postId, changes, modifiedBy)
- getPostHistory(postId)
- getPostAtTime(postId, timestamp)
- compareVersions(postId, version1, version2)
```

---

### 2.3 Image Service (`imageService.ts`)
**Status**: Exists, needs schema alignment  
**Database Tables**: `imagem`

**Responsibilities**:
- Upload images
- Process/resize images
- Store image metadata
- Link images to posts
- Handle image deletion

**Required Changes**:
- Remove `approved_by`, `approved_at`, `disapproved_by`, `disapproved_at` fields
- These are now handled by separate approval workflow
- Focus on image storage and retrieval only

---

### 2.4 Content Moderation Service (`contentModerationService.ts`)
**Status**: Exists, needs review  
**Database Tables**: N/A (external API or rule-based)

**Responsibilities**:
- Moderate post names
- Moderate post descriptions
- Moderate image content
- Flag inappropriate content

**Current**: Uses pattern matching or external services

---

## Phase 3: Supporting Services

### 3.1 Device Detail Service (`deviceDetailService.ts`)
**Status**: Needs creation  
**Database Tables**: `device_detail`

**Responsibilities**:
- Store device fingerprints
- Track device metadata (browser, OS, screen resolution)
- Detect suspicious devices
- Link devices to sessions

**Key Methods**:
```typescript
- createOrUpdateDevice(fingerprint, metadata)
- getDeviceById(deviceId)
- getDevicesByUser(userId)
- flagSuspiciousDevice(deviceId)
```

---

### 3.2 Email Service (`emailService.ts`)
**Status**: ✅ Exists and working  
No changes needed.

---

### 3.3 Email Verification Service (`emailVerificationService.ts`)
**Status**: ✅ Exists and working  
**Database Tables**: `email_verification`

No major changes needed.

---

## Phase 4: Group & Access Control (Future)

### 4.1 Group Service (`groupService.ts`)
**Status**: Needs creation  
**Database Tables**: `grupo`, `grupo_usuario_funcionalidade_acesso`, `funcionalidade`, `acesso`

**Responsibilities**:
- Manage user groups
- Assign users to groups with specific access levels
- Handle functionality-based permissions
- Check user permissions

**Key Methods**:
```typescript
- createGroup(groupData)
- addUserToGroup(userId, groupId, functionalityId, accessLevel)
- removeUserFromGroup(userId, groupId)
- getUserGroups(userId)
- checkPermission(userId, functionality, accessLevel)
```

**Note**: This replaces the old `grupo_usuario` direct link.

---

## Implementation Order (Recommended)

### Week 1: Authentication Core
1. ✅ `sessionService.ts` (sessions + session details)
2. ✅ `loginAttemptService.ts` (login tracking + lockouts)
3. ✅ `deviceDetailService.ts` (device fingerprinting)
4. ⚠️ Fix `twoFactorService.ts` (schema alignment)
5. ⚠️ Fix `passwordResetService.ts` (validation)
6. ⚠️ Fix `passwordHistoryService.ts` (model name)

### Week 2: User Management
1. ⚠️ Fix `userService.ts` (remove invalid fields)
2. ✅ Update auth controllers to use new services
3. ✅ Write tests for authentication flow

### Week 3: Content Management
1. ✅ `postService.ts` (full CRUD)
2. ✅ `postTemporalService.ts` (history tracking)
3. ⚠️ Fix `imageService.ts` (remove approval fields)
4. ✅ Update post controllers

### Week 4: Testing & Integration
1. ✅ Write comprehensive tests for all services
2. ✅ Integration tests for full workflows
3. ✅ Fix remaining controller/service mismatches

### Future: Access Control
1. ✅ `groupService.ts` (when ready to implement permissions)

---

## Key Schema Changes Summary

### Removed Fields (Controllers/Services Must Not Use):
- `imagem.approved_by`, `approved_at`, `disapproved_by`, `disapproved_at`
- `post_nome.modified_by` → `named_by`
- `post_nome.timestamp` → `named_at`
- `post_descricao.modified_by` → `described_by`
- `post_descricao.timestamp` → `described_at`
- `usuario.lastLogin`, `loginAttempts` (moved to separate tables)
- Direct `grupo_usuario` link (replaced by `grupo_usuario_funcionalidade_acesso`)

### ID Types (UUID):
- All IDs are now `VARCHAR(36)` UUID strings
- Update all `number` types to `string` in TypeScript

---

## Testing Strategy

For each service:
1. ✅ Unit tests for each method
2. ✅ Mock Prisma client
3. ✅ Test error handling
4. ✅ Test edge cases (expired tokens, locked accounts, etc.)
5. ✅ Integration tests with actual database

---

## Dependencies Between Services

```
sessionService
  ├── deviceDetailService (device fingerprinting)
  └── loginAttemptService (on login)

loginAttemptService
  └── userLockoutService (built-in via usuario_lockout)

userService
  ├── passwordHistoryService (password reuse check)
  ├── passwordResetService (reset flow)
  └── emailVerificationService (verification flow)

postService
  ├── imageService (image linking)
  └── contentModerationService (name/description moderation)

postTemporalService
  └── postService (tracks changes to posts)
```

---

## Next Steps

1. **Prioritize Phase 1** - Authentication is blocking most tests
2. **Update Prisma schema** - Ensure it matches `criacao_das_tabelas.sql`
3. **Run `npx prisma generate`** - Regenerate Prisma client
4. **Implement services sequentially** - Follow recommended order
5. **Update controllers** - Remove references to old fields
6. **Run tests incrementally** - Fix as you go

---

## Success Metrics

- ✅ All TypeScript compilation errors resolved
- ✅ All tests passing
- ✅ No references to removed database fields
- ✅ Session management fully functional
- ✅ Login/2FA/lockout flow working end-to-end
- ✅ Post CRUD operations working
- ✅ Image handling aligned with new schema

