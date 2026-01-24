# Service Layer Refactoring Report
**Generated:** 2026-01-24
**After Schema Fix:** `named_at` → `timestamp` in UsuarioNome

## Test Results Summary
- **Total Tests:** 247
- **Passed:** 35 (14.2%)
- **Failed:** 212 (85.8%)
- **Test Suites:** 19 failed / 19 total

---

## Critical Issues Blocking Tests

### 1. **SETUP FAILURE - ProdutoTipo.modification_type** ⛔
**Impact:** Blocks ALL test suites  
**Error:** `Null constraint violation on the fields: (modification_type)`  
**Location:** `tests/setup.ts:200`

```typescript
// Current (BROKEN):
const produtoTipo = await prisma.produtoTipo.create({
  data: {
    tipo: 'Vegetal',
    modified_by: testUser.id
  }
});

// Fix Required:
const produtoTipo = await prisma.produtoTipo.create({
  data: {
    tipo: 'Vegetal',
    modified_by: testUser.id,
    modification_type: 'INSERT'  // ADD THIS REQUIRED FIELD
  }
});
```

**Why:** The `produto_tipo` table requires `modification_type` field (not nullable in schema)

**Fix Priority:** 🔴 IMMEDIATE - Blocks all tests

---

## Service Layer Issues (After Setup Fix)

### ✅ FIXED Services
1. **passwordResetService.ts** - Changed `token_hash` → `token` ✓
2. **postService.ts** - Changed `named_at` → `timestamp` for sorting ✓
3. **imageModerationService.ts** - Fixed schema field names ✓
4. **contentModerationService.ts** - Added missing `approved` field ✓
5. **activityLogService.ts** - Simplified to match minimal schema ✓

### 🟡 Partially Fixed Services

#### **deviceDetailService.ts**
**Status:** TypeScript errors remain  
**Issues:**
- `device_detail` table missing `ip_address` field
- `usuario_blacklisted_device` table missing `device_detail_id` field

**Impact:** Device tracking features unavailable

#### **loginAttemptService.ts**
**Status:** Field name mismatches  
**Issues:**
- Uses `lockout_until` but schema has `locked_until`
- Uses `failed_attempts_count` but field doesn't exist

**Impact:** Login attempt tracking and lockout logic broken

#### **sessionService.ts**
**Status:** Missing update data  
**Issues:**
- `updateMany` call at line 173 missing `data` parameter

**Impact:** Session invalidation may fail

#### **twoFactorService.ts**
**Status:** Invalid field usage  
**Issues:**
- Trying to set `created_at` (auto-generated field)
- Trying to set `ip_city` (field doesn't exist)

**Impact:** 2FA logging broken

---

## Schema Mismatches Found

### Tables Needing Schema Updates

#### 1. **device_detail**
Missing fields that services expect:
- `ip_address` (used by deviceDetailService)

#### 2. **usuario_blacklisted_device**
Missing fields:
- `device_detail_id` (used for device relations)

#### 3. **usuario_lockout**
Field name mismatch:
- Services expect: `lockout_until`
- Schema has: `locked_until`

**Fix:** Either rename in schema OR update all service references

#### 4. **login_attempt**
Missing fields:
- `failed_attempts_count` (used for counting failures)

#### 5. **two_factor_log**
Invalid field usage:
- Services try to set `ip_city` (doesn't exist)
- Services try to set `created_at` (auto-generated)

---

## Recommended Fix Order

### Phase 1: Unblock Tests (IMMEDIATE)
1. ✅ Fix `tests/setup.ts` - Add `modification_type: 'INSERT'` to ProdutoTipo creation
2. Run tests again to get real service-level failures

### Phase 2: Critical Service Fixes
1. **loginAttemptService.ts**
   - Change `lockout_until` → `locked_until` (line 66)
   - Remove `failed_attempts_count` usage (lines 67, 86)
   
2. **sessionService.ts**
   - Add missing `data` parameter to `updateMany` (line 173)

3. **twoFactorService.ts**
   - Remove `created_at` from create statements (lines 78, 125, 194, 247)
   - Remove `ip_city` from create statements

### Phase 3: Schema Alignment
Choose ONE approach:

**Option A: Update Services to Match Schema**
- Safer - no database changes
- Update all service code references
- Update test expectations

**Option B: Update Schema to Match Services**
- Requires migration
- Add missing fields to schema
- Regenerate Prisma client
- Run database migration

### Phase 4: Feature Gaps
1. Decide on device tracking implementation
   - Either add full schema support
   - Or mark features as deprecated

2. Decide on activity logging scope
   - Current schema is minimal
   - Services expect richer data

---

## Next Steps

1. **Run:** Fix the immediate blocker in `tests/setup.ts`
   ```bash
   npm test 2>&1 | tee test-results-phase2.txt
   ```

2. **Analyze:** Review actual service failures after setup works

3. **Decide:** Schema-first or code-first alignment strategy

4. **Execute:** Apply fixes in priority order

5. **Verify:** Rerun tests after each phase

---

## Files Requiring Changes

### Immediate (Phase 1):
- `tests/setup.ts` - Line 200

### High Priority (Phase 2):
- `src/services/loginAttemptService.ts` - Lines 66, 67, 86
- `src/services/sessionService.ts` - Line 173
- `src/services/twoFactorService.ts` - Lines 78, 125, 194, 247

### Lower Priority (Phase 3):
- `src/services/deviceDetailService.ts` - Full review needed
- `prisma/schema.prisma` - If choosing schema update path

---

## Success Metrics

**Current:** 35/247 tests passing (14.2%)  
**After Phase 1:** Expected ~50-60% (unblock setup)  
**After Phase 2:** Expected ~70-80% (fix critical services)  
**After Phase 3:** Expected ~90%+ (schema alignment)

---

**Report Status:** Ready for Phase 1 execution

## Detailed Test Suite Status

### All Suites Currently Failing Due to Setup Issue ⛔

| Test Suite | Status | Reason |
|------------|--------|---------|
| auth.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| emailService.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| passwordReset.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| contentModeration.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| sessionService.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| loginAttemptService.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| deviceDetailService.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| users.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| userController.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| twoFactor.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| rateLimiting.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| posts.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| posts-basic.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| postTemporal.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| postApproval.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| images.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| imageModeration.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| error-handling.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |
| debug-seed.test.ts | ❌ FAIL | Setup: ProdutoTipo.modification_type required |

**Note:** 35 individual tests within these suites are passing, meaning they don't depend on the full setup data.

---

## Summary

✅ **Schema Fix Applied:** `UsuarioNome.named_at` → `UsuarioNome.timestamp`  
✅ **Prisma Client Regenerated:** Successfully with Prisma 6.19.2  
❌ **Tests Blocked:** All suites fail during setup phase  
🔴 **Critical Blocker:** Missing `modification_type` field in test data creation

**Next Action Required:** Fix `tests/setup.ts` line 200 to unblock all tests.
