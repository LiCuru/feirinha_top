# Service Refactoring Plan
**Generated:** 2026-01-22
**Purpose:** Align services with new database schema and fix failing tests

---

## 📊 Current Status

### Services: 17 total
### Test Suites: 7/19 passing (37%)
### Database Tables: 50 tables in schema

---

## 🔍 Analysis by Service

### ✅ WORKING SERVICES (No refactoring needed)

#### 1. passwordResetService ✅
- **Status:** Recently refactored, all tests passing
- **Tests:** 12/12 passing
- **Database tables:** `password_reset_token`
- **Action:** None needed

#### 2. contentModerationService ✅
- **Status:** Working correctly
- **Tests:** 36/36 passing
- **Database tables:** None (pure logic)
- **Action:** None needed

#### 3. deviceDetailService ✅
- **Status:** Working correctly
- **Tests:** All passing
- **Database tables:** `device_detail`, `sessao_detail`, `usuario_blacklisted_device`
- **Action:** None needed

#### 4. emailService ✅
- **Status:** Working correctly
- **Tests:** All passing
- **Database tables:** None (external service)
- **Action:** None needed

#### 5. emailVerificationService ✅
- **Status:** Working correctly (stateless tokens)
- **Tests:** Passing in auth tests
- **Database tables:** None (stateless JWT-style)
- **Action:** None needed

#### 6. loginAttemptService ✅
- **Status:** Working correctly
- **Tests:** All passing
- **Database tables:** `login_attempt`, `usuario_lockout`
- **Action:** None needed

#### 7. sessionService ✅
- **Status:** Working (basic version)
- **Tests:** All passing
- **Database tables:** `sessao`, `sessao_detail`
- **Action:** None needed (used for tests only)

#### 8. sessionServiceSecure ✅
- **Status:** Working correctly after fixes
- **Tests:** Validated through auth tests
- **Database tables:** `sessao`, `sessao_detail`
- **Action:** None needed

#### 9. userService ✅
- **Status:** Working after login/session fixes
- **Tests:** 23/36 auth tests passing
- **Database tables:** `usuario`, `usuario_password`, `usuario_nome`
- **Action:** Minor improvements for remaining tests

---

### ⚠️ SERVICES NEEDING REFACTORING

#### 10. postService ⚠️
**Priority:** HIGH
**Status:** Service exists but tests failing
**Tests:** posts.test.ts, posts-basic.test.ts, postApproval.test.ts, postTemporal.test.ts
**Database tables:** 
- `post`
- `post_nome`
- `post_descricao`
- `post_preco`
- `post_imagem`
- `post_tag`
- `post_unidade`

**Issues:**
1. Test failures in post creation/retrieval
2. Temporal data (post_nome, post_descricao, post_preco) may not be handled correctly
3. Post approval workflow may need implementation
4. Image linking may have issues

**Required Fixes:**
- [ ] Verify post creation with temporal tables
- [ ] Check post_nome, post_descricao, post_preco insertion
- [ ] Implement post approval status checks
- [ ] Fix post-image relationship handling
- [ ] Ensure post_unidade foreign key handling

**Database Schema Notes:**
```sql
-- Main post table
post (id, produto_id, usuario_vendedor_id, quantidade, unidade_id, a_venda, reprovado, flagged)

-- Temporal attributes (multiple versions over time)
post_nome (id, post_id, nome, named_by, named_at)
post_descricao (id, post_id, descricao, described_by, described_at)
post_preco (id, post_id, preco, modified_by, modified_at)

-- Relationships
post_imagem (post_id, imagem_id, created_at)
post_tag (post_id, tag_id)
```

---

#### 11. imageService ⚠️
**Priority:** HIGH
**Status:** Service exists but tests failing
**Tests:** images.test.ts, imageModeration.test.ts
**Database tables:**
- `imagem`
- `post_imagem`
- `usuario_imagem`
- `grupo_imagem`
- `produto_imagem`

**Issues:**
1. Depends on spacesService (DigitalOcean Spaces)
2. Image moderation integration
3. Multiple image relationship tables

**Required Fixes:**
- [ ] Verify spacesService integration
- [ ] Check image upload to DigitalOcean Spaces
- [ ] Fix image-post relationship (post_imagem)
- [ ] Implement image moderation workflow
- [ ] Handle usuario_imagem for profile pictures

**Database Schema Notes:**
```sql
imagem (id, url, s3_key, flagged, uploaded_by, uploaded_at)
post_imagem (post_id, imagem_id, created_at)
usuario_imagem (usuario_id, imagem_id, is_profile, created_at)
```

---

#### 12. spacesService ⚠️
**Priority:** HIGH (Blocker for imageService)
**Status:** Service restored but needs testing
**Tests:** None directly, used by imageService
**Database tables:** None (external S3-compatible API)

**Issues:**
1. Requires DigitalOcean Spaces credentials
2. No direct tests
3. Used by imageService for uploads

**Required Fixes:**
- [ ] Verify SPACES_KEY and SPACES_SECRET env vars
- [ ] Test upload functionality
- [ ] Test delete functionality
- [ ] Verify S3 bucket configuration
- [ ] Add error handling for network issues

**Environment Variables Needed:**
```
SPACES_ENDPOINT=
SPACES_KEY=
SPACES_SECRET=
SPACES_BUCKET=
SPACES_REGION=
```

---

#### 13. moderationService ⚠️
**Priority:** MEDIUM
**Status:** Service restored but needs validation
**Tests:** imageModeration.test.ts
**Database tables:**
- `imagem` (checks flagged status)
- `post` (checks flagged status)

**Issues:**
1. Integration with contentModerationService
2. Image flagging workflow
3. Post flagging workflow

**Required Fixes:**
- [ ] Verify integration with contentModerationService
- [ ] Check image flagging logic
- [ ] Check post flagging logic
- [ ] Ensure flag_reason_id foreign key handling

---

#### 14. twoFactorService ⚠️
**Priority:** MEDIUM
**Status:** Service restored but tests failing
**Tests:** twoFactor.test.ts
**Database tables:**
- `usuario` (two_factor_enabled, two_factor_secret, two_factor_backup_codes)
- `two_factor_attempt`

**Issues:**
1. Integration tests failing
2. May need QR code generation fixes
3. Backup code handling

**Required Fixes:**
- [ ] Verify 2FA setup flow
- [ ] Check QR code generation
- [ ] Verify TOTP token validation
- [ ] Fix backup code generation/usage
- [ ] Check two_factor_attempt logging

**Database Schema Notes:**
```sql
usuario (
  two_factor_enabled BOOLEAN DEFAULT FALSE,
  two_factor_secret VARCHAR(32),
  two_factor_backup_codes TEXT,
  two_factor_required BOOLEAN DEFAULT FALSE
)

two_factor_attempt (
  id, usuario_id, device_detail_id, 
  attempt_type, success, attempt_time, failure_reason
)
```

---

#### 15. activityLogService ⚠️
**Priority:** LOW
**Status:** Service restored but not tested
**Tests:** None
**Database tables:**
- `user_activity_log`
- `suspicious_device_activity`

**Issues:**
1. No tests to validate
2. Used by middleware for logging

**Required Fixes:**
- [ ] Create tests for activity logging
- [ ] Verify log insertion
- [ ] Check suspicious activity detection
- [ ] Ensure sessao_detail_id foreign key handling

---

#### 16. sessionCleanupService ⚠️
**Priority:** LOW
**Status:** Service restored but tests failing
**Tests:** rateLimiting.test.ts, error-handling.test.ts (indirect)
**Database tables:**
- `sessao`
- `password_reset_token`
- `login_attempt`

**Issues:**
1. Cleanup jobs may not be running
2. Used in tests indirectly

**Required Fixes:**
- [ ] Verify expired session cleanup
- [ ] Verify expired token cleanup
- [ ] Check cleanup job scheduling
- [ ] Ensure proper transaction handling

---

#### 17. passwordResetTokenCleanupService ✅
**Priority:** LOW
**Status:** Working (simple cleanup job)
**Tests:** Validated indirectly
**Database tables:** `password_reset_token`
**Action:** None needed

---

## 🗂️ Database Schema Changes to Note

### New Tables Not Used by Services Yet
1. **password_reset_attempt** - Track reset attempts
2. **suspicious_device_activity** - Security tracking
3. **weekly_user_security_profile** - Security analytics
4. **usuario_lockout_history** - Historical lockouts
5. **compra** / **compra_produto** - Purchase system (not implemented)
6. **pagamento_pix** - PIX payment (not implemented)
7. **grupo_*** tables - Group functionality (partially implemented)
8. **produto_*** tables - Product catalog (not fully implemented)
9. **endereco** / **usuario_endereco** / **grupo_endereco** - Address system

### Schema Alignment Issues Found
1. ✅ `usuario_password` - Fixed in userService
2. ✅ `sessao` hashing - Fixed in sessionServiceSecure
3. ⚠️ `post_*` temporal tables - Needs verification in postService
4. ⚠️ `two_factor_attempt` - May need implementation in twoFactorService

---

## 📋 Refactoring Priority Order

### Phase 1: Critical (Blocks Core Functionality)
**Timeline:** Immediate

1. **spacesService** - Required for image uploads
   - Verify environment variables
   - Test S3 connection
   - Test upload/delete operations
   
2. **imageService** - Image management
   - Fix spacesService integration
   - Test image upload
   - Test image-post linking
   
3. **postService** - Post CRUD operations
   - Fix temporal table handling (post_nome, post_descricao, post_preco)
   - Verify post creation workflow
   - Test post retrieval with latest temporal data

**Estimated Effort:** 4-6 hours

---

### Phase 2: Important (Advanced Features)
**Timeline:** Short-term

4. **moderationService** - Content safety
   - Integrate with contentModerationService
   - Implement image flagging
   - Implement post flagging

5. **twoFactorService** - Security enhancement
   - Fix 2FA setup flow
   - Verify TOTP validation
   - Test backup codes

**Estimated Effort:** 3-4 hours

---

### Phase 3: Enhancements (Nice to Have)
**Timeline:** Medium-term

6. **activityLogService** - Logging & analytics
   - Create comprehensive tests
   - Verify activity logging
   - Implement suspicious activity detection

7. **sessionCleanupService** - Maintenance
   - Verify cleanup jobs
   - Add scheduling
   - Test transaction handling

8. **userService** - Edge cases
   - Fix remaining 13 auth test failures
   - Implement password history
   - Fix soft delete edge cases

**Estimated Effort:** 4-6 hours

---

## 🎯 Detailed Task Breakdown

### Task 1: Fix spacesService
**File:** `src/services/spacesService.ts`
**Priority:** P0
**Estimated Time:** 1 hour

**Sub-tasks:**
- [ ] Create `.env` entry for DigitalOcean Spaces credentials
- [ ] Verify S3 client configuration
- [ ] Test upload() method
- [ ] Test delete() method
- [ ] Test getUrl() method
- [ ] Add error handling for network failures
- [ ] Create basic unit tests

**Environment Setup:**
```bash
# Add to .env
SPACES_ENDPOINT=nyc3.digitaloceanspaces.com
SPACES_KEY=your_key_here
SPACES_SECRET=your_secret_here
SPACES_BUCKET=your_bucket_name
SPACES_REGION=nyc3
```

**Validation:**
```bash
npm test -- tests/images.test.ts
```

---

### Task 2: Fix imageService
**File:** `src/services/imageService.ts`
**Priority:** P0
**Estimated Time:** 2 hours

**Sub-tasks:**
- [ ] Update upload method to use spacesService
- [ ] Fix createImagem database insertion
- [ ] Implement linkImageToPost (post_imagem table)
- [ ] Implement linkImageToUser (usuario_imagem table)
- [ ] Test image retrieval with URLs
- [ ] Add image moderation checks
- [ ] Handle file type validation

**Database Operations:**
```typescript
// Create image record
await prisma.imagem.create({
  data: {
    url: fullUrl,
    s3_key: s3Key,
    uploaded_by: userId,
    uploaded_at: new Date()
  }
});

// Link to post
await prisma.postImagem.create({
  data: {
    post_id: postId,
    imagem_id: imagemId,
    created_at: new Date()
  }
});
```

**Validation:**
```bash
npm test -- tests/images.test.ts
npm test -- tests/imageModeration.test.ts
```

---

### Task 3: Fix postService
**File:** `src/services/postService.ts`
**Priority:** P0
**Estimated Time:** 3 hours

**Sub-tasks:**
- [ ] Fix createPost to handle temporal tables correctly
- [ ] Implement addPostNome (post_nome table)
- [ ] Implement addPostDescricao (post_descricao table)
- [ ] Implement addPostPreco (post_preco table)
- [ ] Fix getPost to return latest temporal data
- [ ] Implement post approval workflow
- [ ] Handle post_unidade foreign key
- [ ] Test post-image linking

**Database Operations:**
```typescript
// Create post
const post = await prisma.post.create({
  data: {
    produto_id: produtoId,
    usuario_vendedor_id: userId,
    quantidade: quantidade,
    unidade_id: unidadeId,
    a_venda: true,
    reprovado: false
  }
});

// Add temporal attributes
await prisma.postNome.create({
  data: {
    post_id: post.id,
    nome: nome,
    named_by: userId,
    named_at: new Date()
  }
});

// Get post with latest temporal data
const post = await prisma.post.findUnique({
  where: { id: postId },
  include: {
    post_nome: {
      orderBy: { named_at: 'desc' },
      take: 1
    },
    post_descricao: {
      orderBy: { described_at: 'desc' },
      take: 1
    },
    post_preco: {
      orderBy: { modified_at: 'desc' },
      take: 1
    }
  }
});
```

**Validation:**
```bash
npm test -- tests/posts.test.ts
npm test -- tests/posts-basic.test.ts
npm test -- tests/postTemporal.test.ts
npm test -- tests/postApproval.test.ts
```

---

### Task 4: Fix moderationService
**File:** `src/services/moderationService.ts`
**Priority:** P1
**Estimated Time:** 1.5 hours

**Sub-tasks:**
- [ ] Integrate with contentModerationService for text checking
- [ ] Implement flagImage method
- [ ] Implement flagPost method
- [ ] Add flag_reason_id handling
- [ ] Test moderation workflow

**Validation:**
```bash
npm test -- tests/imageModeration.test.ts
```

---

### Task 5: Fix twoFactorService
**File:** `src/services/twoFactorService.ts`
**Priority:** P1
**Estimated Time:** 2 hours

**Sub-tasks:**
- [ ] Verify speakeasy library usage
- [ ] Fix QR code generation
- [ ] Test TOTP validation
- [ ] Fix backup code generation
- [ ] Implement backup code verification
- [ ] Log attempts to two_factor_attempt table

**Validation:**
```bash
npm test -- tests/twoFactor.test.ts
```

---

### Task 6: Fix userService Edge Cases
**File:** `src/services/userService.ts`
**Priority:** P2
**Estimated Time:** 2 hours

**Sub-tasks:**
- [ ] Implement password history tracking
- [ ] Fix soft delete login prevention
- [ ] Fix deleted_at checks
- [ ] Improve error messages
- [ ] Test edge cases

**Validation:**
```bash
npm test -- tests/auth.test.ts
npm test -- tests/users.test.ts
npm test -- tests/userController.test.ts
```

---

## 📊 Success Metrics

### Target Metrics
- [ ] Test Suites: 7/19 → 17/19 (89%)
- [ ] Individual Tests: 171/355 → 300+/355 (85%+)
- [ ] All P0 services working (imageService, postService, spacesService)
- [ ] Core features operational (posts, images, 2FA)

### Definition of Done
- [ ] All P0 tasks completed
- [ ] All P1 tasks completed
- [ ] Test coverage >80% for refactored services
- [ ] Documentation updated
- [ ] No regression in currently passing tests

---

## 🔄 Implementation Process

### For Each Service:
1. **Analyze**
   - Review test failures
   - Check database schema alignment
   - Review service code

2. **Plan**
   - List required changes
   - Identify dependencies
   - Estimate effort

3. **Implement**
   - Make minimal necessary changes
   - Follow existing patterns
   - Add error handling

4. **Test**
   - Run service-specific tests
   - Run integration tests
   - Verify no regressions

5. **Document**
   - Update inline comments
   - Update README if needed
   - Note any breaking changes

---

## 📝 Notes

### General Refactoring Principles
1. **Minimal Changes** - Only fix what's broken
2. **Schema First** - Always check database schema alignment
3. **Test Driven** - Let tests guide the fixes
4. **Incremental** - Fix one service at a time
5. **No Regressions** - Maintain passing tests

### Common Issues to Watch For
1. **UUID vs String** - Ensure UUID types are handled correctly
2. **Timestamps** - Use `TIMESTAMP(3)` for millisecond precision
3. **Foreign Keys** - Verify all FK relationships exist
4. **Nullable Fields** - Check NULL handling
5. **Temporal Data** - Get latest record from temporal tables

---

## ✅ Completion Checklist

### Phase 1 (Critical)
- [ ] spacesService environment configured
- [ ] spacesService upload/delete working
- [ ] imageService tests passing
- [ ] postService temporal tables working
- [ ] postService tests passing

### Phase 2 (Important)
- [ ] moderationService flagging working
- [ ] twoFactorService setup working
- [ ] twoFactorService tests passing

### Phase 3 (Enhancements)
- [ ] activityLogService tests created
- [ ] sessionCleanupService verified
- [ ] userService edge cases fixed
- [ ] All auth tests passing

### Final
- [ ] Full test suite run
- [ ] Documentation updated
- [ ] Deployment guide updated
- [ ] Team notified of changes

---

**Total Estimated Effort:** 12-16 hours
**Recommended Timeline:** 2-3 days
**Team Members Needed:** 1-2 developers

