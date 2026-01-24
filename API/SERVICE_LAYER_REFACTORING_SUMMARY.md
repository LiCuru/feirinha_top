# Service Layer Refactoring Summary
**Date:** 2026-01-24
**Task:** Test Analysis & Service Layer Refactoring Needs

---

## 🎯 OVERALL STATUS

**Tests Run:** 19 test suites  
**Tests Passed:** 1 test  
**Tests Failed:** 18 test suites (1 runtime failure, 17 compilation failures)  
**Compilation Status:** ❌ 63-70 TypeScript errors remaining  
**Database:** ⚠️ Schema mismatch detected  

---

## 📊 CRITICAL ISSUES BY PRIORITY

### Priority 1: DATABASE SCHEMA MISMATCH (BLOCKS ALL TESTS)

**Issue:** UsuarioNome table structure doesn't match Prisma schema  
**Error:** `The column 'id' does not exist in the current database`

**Impact:** Cannot run any tests that seed data

**Fix Required:**
```bash
# Option 1: Run migration to sync database with schema
npx prisma migrate dev

# Option 2: Update schema to match actual database
npx prisma db pull

# Recommended: Check which is correct - SQL file or current DB
```

**Root Cause:** The regenerated Prisma schema from SQL may not match the actual running database.

---

### Priority 2: FIELD NAME MISMATCHES (17 FILES)

#### A. **PasswordResetToken** (`passwordResetService.ts`)
- ❌ `candidate.token_hash` → ✅ Should be `candidate.token`
- **Files:** `src/services/passwordResetService.ts:131`
- **Fix:** Change property access from `token_hash` to `token`

#### B. **PostImagem** (Tests and Services)
- ❌ `modified_by` doesn't exist in schema
- ❌ `timestamp` field doesn't exist for ordering
- **Files:** 
  - `tests/imageModeration.test.ts` (5 occurrences)
  - Service files using PostImagem
- **Fix:** 
  - Remove `modified_by` field references
  - Replace `orderBy: { timestamp }` with `orderBy: { id }`

#### C. **Imagem** (Tests)
- ❌ `imagem_url` → ✅ Should be `url`
- ❌ `approved` → ✅ Use `!flagged` instead
- ❌ `reason_disapproved` → doesn't exist
- **Files:** `tests/imageModeration.test.ts`
- **Fix:** Update all Imagem field references

#### D. **ModerationResult** Type (Tests)
- ❌ `result.approved` property doesn't exist
- **Files:** `tests/contentModeration.test.ts`
- **Fix:** Update ModerationResult type definition or adjust test expectations

---

### Priority 3: SERVICE LAYER REFACTORING NEEDS

Based on test failures and schema analysis, here are services that need refactoring:

#### 1. **passwordResetService.ts** ⚠️ CRITICAL
**Issues:**
- Uses `token_hash` instead of `token`
- Line 131: Property access error

**Refactoring Needed:**
```typescript
// BEFORE:
const matches = await verifyToken(candidate.token_hash, token);

// AFTER:
const matches = await verifyToken(candidate.token, token);
```

**Status:** ❌ Breaking tests  
**Effort:** Low (1 line change)

---

#### 2. **activityLogService.ts** ⚠️ MODERATE
**Issues:**
- Uses old UserActivityLog fields (`table_name`, `timestamp`)
- Incorrect orderBy for UsuarioNome (uses `created_at` instead of `named_at`)
- Type mismatches in forEach callbacks

**Refactoring Needed:**
- Map `timestamp` → `created_at` for UserActivityLog
- Map UsuarioNome orderBy to use `named_at`
- Remove references to `table_name`, `http_method`, `status_code`
- Update type definitions for activity log objects

**Status:** ❌ Breaking compilation  
**Effort:** Medium (multiple file changes)

---

#### 3. **deviceDetailService.ts** ⚠️ MODERATE
**Issues:**
- Uses `ip_address` field in DeviceDetail (doesn't exist)
- Uses `device_detail_id` in UsuarioBlacklistedDevice (should use `device_fingerprint`)

**Refactoring Needed:**
```typescript
// DeviceDetail doesn't have ip_address field
// UsuarioBlacklistedDevice queries by device_fingerprint, not device_detail_id

// BEFORE:
where: { device_detail_id: deviceDetailId }

// AFTER:
where: { device_fingerprint: fingerprint }
```

**Status:** ❌ Breaking compilation  
**Effort:** Medium

---

#### 4. **contentModerationService.ts** ⚠️ LOW
**Issues:**
- Type syntax error: `!` at start of type
- ModerationResult type doesn't have `approved` property

**Refactoring Needed:**
- Fix type definition (line 152)
- Add `approved` property to ModerationResult or change return type

**Status:** ❌ Breaking compilation  
**Effort:** Low

---

#### 5. **imageService.ts** ✅ PARTIALLY FIXED
**Issues:**
- Uses `approved` instead of `flagged`
- References to `file_size`, `mime_type` (don't exist)
- Uses `deleted` field (doesn't exist)

**Refactoring Needed:**
- Map `approved` → `!flagged`
- Remove file_size and mime_type references
- Remove deleted field logic

**Status:** ⚠️ Partially applied with sed scripts  
**Effort:** Low (verify fixes)

---

#### 6. **postService.ts** ⚠️ MODERATE
**Issues:**
- PostImagem temporal queries use `timestamp` ordering
- UsuarioNome orderBy issues
- Post `usuario_vendedor` relation access without proper include

**Refactoring Needed:**
- Fix all PostImagem orderBy to use `id` instead of `timestamp`
- Add proper includes for relations
- Fix UsuarioNome ordering to use `named_at`

**Status:** ❌ Breaking compilation  
**Effort:** Medium

---

#### 7. **sessionServiceSecure.ts** ✅ FIXED
**Issues:**
- DeviceInfo type was missing fields

**Status:** ✅ Fixed (added missing fields to inline type)  
**Effort:** Complete

---

#### 8. **moderationService.ts** ⚠️ LOW
**Issues:**
- PostImagem ordering by `timestamp`
- Imagem field references

**Refactoring Needed:**
- Fix orderBy statements
- Update Imagem field access patterns

**Status:** ❌ Breaking compilation  
**Effort:** Low

---

## 🧪 TEST FILE ISSUES

### Tests Requiring Updates:

#### 1. **tests/setup.ts** ⚠️ CRITICAL
**Issues:**
- Creates records with `modification_type` (doesn't exist)
- Uses `tipo_id` instead of `produto_tipo_id`
- Uses `named_by` instead of `modified_by`

**Status:** ✅ Partially Fixed (some fields corrected)  
**Remaining:** Verify especie creation works

---

#### 2. **tests/imageModeration.test.ts** ⚠️ HIGH
**Issues:**
- 11 TypeScript errors
- Uses `modified_by` in PostImagem
- Uses `timestamp` for ordering
- Uses `imagem_url` instead of `url`
- References `approved` and `reason_disapproved`

**Fix Required:** Complete rewrite of image-related test assertions

---

#### 3. **tests/contentModeration.test.ts** ⚠️ MODERATE
**Issues:**
- ModerationResult.approved property doesn't exist

**Fix Required:** Update test expectations or ModerationResult type

---

## 📋 REFACTORING CHECKLIST

### Immediate (Required for Tests to Run):
- [ ] Fix database schema mismatch (Prisma migrate or db pull)
- [ ] Fix `passwordResetService.ts` token_hash → token
- [ ] Fix `tests/imageModeration.test.ts` field names
- [ ] Fix `tests/contentModeration.test.ts` type expectations

### Short Term (Required for Compilation):
- [ ] Fix `activityLogService.ts` field mappings
- [ ] Fix `deviceDetailService.ts` field names
- [ ] Fix `contentModerationService.ts` type syntax
- [ ] Fix `postService.ts` temporal queries
- [ ] Fix `moderationService.ts` ordering

### Medium Term (Code Quality):
- [ ] Review all services for schema alignment
- [ ] Update all tests to match new schema
- [ ] Add type guards where needed
- [ ] Document schema changes in API docs

### Long Term (Architecture):
- [ ] Consider adding missing fields to schema if needed
- [ ] Implement proper migration strategy
- [ ] Add schema validation tests
- [ ] Create service layer integration tests

---

## 🔧 QUICK FIX SCRIPT

```bash
# Fix passwordResetService
sed -i 's/candidate\.token_hash/candidate.token/g' src/services/passwordResetService.ts

# Fix PostImagem modified_by in tests
sed -i '/modified_by.*PostImagem/d' tests/*.test.ts

# Fix PostImagem timestamp ordering
find tests -name "*.test.ts" -exec sed -i 's/orderBy:.*timestamp/orderBy: { id/g' {} \;

# Fix Imagem fields in tests
sed -i 's/imagem_url:/url:/g' tests/imageModeration.test.ts
sed -i 's/\.approved/.flagged/g' tests/imageModeration.test.ts
sed -i '/reason_disapproved/d' tests/imageModeration.test.ts
```

---

## 📈 ESTIMATED EFFORT

| Task | Effort | Impact |
|------|--------|--------|
| Database schema sync | 30 min | HIGH |
| Field name fixes | 2 hours | HIGH |
| Test updates | 3 hours | HIGH |
| Service refactoring | 4 hours | MEDIUM |
| Type definitions | 1 hour | LOW |
| Documentation | 1 hour | LOW |
| **TOTAL** | **~11 hours** | - |

---

## 🎯 RECOMMENDED APPROACH

1. **First:** Sync database schema with Prisma
   ```bash
   npx prisma migrate dev --name sync_schema
   ```

2. **Second:** Apply quick fixes for field names
   ```bash
   bash quick_fix_script.sh
   ```

3. **Third:** Run tests to see remaining failures
   ```bash
   npm test 2>&1 | tee test_results.log
   ```

4. **Fourth:** Address service layer issues one by one
   - Start with passwordResetService (critical)
   - Then activityLogService (most errors)
   - Then remaining services

5. **Fifth:** Update tests to match new schema

6. **Sixth:** Verify all tests pass

---

## ✅ COMPLETED SO FAR

- ✅ Downgraded to Prisma 6 (from 7)
- ✅ Regenerated Prisma schema from SQL
- ✅ Fixed major field name changes (successful, lockout_until, etc.)
- ✅ Fixed sessionServiceSecure DeviceInfo type
- ✅ Fixed tests/setup.ts temporal table fields
- ✅ Fixed testPrismaClient.ts for Prisma 6
- ✅ Removed ~87 non-existent field references

---

**Next Steps:** Fix database schema sync, then apply field name fixes systematically.
