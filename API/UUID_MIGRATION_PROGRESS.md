# UUID Type Migration Progress Report

**Date:** 2026-01-18  
**Task:** Update all controllers to use UUID (string) instead of number  
**Status:** Partial completion - Core fixes done, some remaining

---

## ✅ Completed Fixes

### 1. Password Reset Utils (src/utils/passwordReset.ts)
**Fixed:**
- `verifyPasswordResetToken()` return type: `userId?: string` (was `number`)
- `verifyAndConsumeToken()` return type: `userId?: string` (was `number`)
- `markTokenAsUsed()` parameter: `tokenId: string` (was `number`)

**Impact:** Password reset flow now uses UUIDs correctly

### 2. Images Controller (src/controllers/imagens.controllers.ts)
**Fixed 4 locations:**
- `getImagensByUserId()` - Removed `parseInt`, now uses UUID string
- `deleteImagem()` - Removed `parseInt`, now uses UUID string  
- `disapproveImagem()` - Removed `parseInt`, now uses UUID string
- `approveImagem()` - Removed `parseInt`, now uses UUID string

**Impact:** All image operations now use UUIDs correctly

### 3. Posts Controller (src/controllers/posts.controllers.ts)
**Fixed 4 locations:**
- `getPostById()` - Removed `parseInt` and validation, uses UUID string
- `updatePost()` - Removed `parseInt` and validation, uses UUID string
- `deletePost()` - Removed `parseInt` and validation, uses UUID string
- `getPostApprovalStatus()` - Removed `parseInt` and validation, uses UUID string

**Impact:** All post CRUD operations now use UUIDs correctly

### 4. Users Controller (src/controllers/usuarios.controllers.ts)
**Fixed:**
- `getUsuarioById()` - Removed `parseInt`, now uses UUID string

### 5. User Service (src/services/userService.ts)
**Fixed 6 social action functions:**
- `followUsuario()` - Parameters now `string` instead of `number`
- `unfollowUsuario()` - Parameters now `string` instead of `number`
- `blockUsuario()` - Parameters now `string` instead of `number`
- `unblockUsuario()` - Parameters now `string` instead of `number`
- `muteUsuario()` - Parameters now `string` instead of `number`
- `unmuteUsuario()` - Parameters now `string` instead of `number`

**Impact:** All social interactions now use UUIDs correctly

---

## ⚠️ Remaining Issues

### 1. PostTemporal Controller (20+ errors)
**File:** `src/controllers/postTemporal.controllers.ts`

**Issues:**
a) **parseInt calls** - Lines 36, 63, 107, 134, 178, 254, 276, 299, 300, 343
   - Need to remove `parseInt(postId)` calls
   - Use `postId` directly as UUID string

b) **Non-existent Post fields** - Lines 48, 119, 190, 266, 355
   - Code references `post.created_by` - doesn't exist
   - Code references `post.usuario_id` - should be `post.usuario_vendedor_id`
   - Need ownership check update

c) **Wrong Prisma model name** - Line 210
   - `prisma.postPreco` doesn't exist
   - Should be `prisma.postPrecoFinal` or `prisma.postPrecoProdutor`

**Fix Pattern:**
```typescript
// OLD (❌)
const postId = parseInt(req.params.postId);
if (post.created_by !== req.user.id && post.usuario_id !== req.user.id) {

// NEW (✅)
const postId = req.params.postId; // Already UUID string
if (post.usuario_vendedor_id !== req.user.id && post.usuario_fornecedor_id !== req.user.id) {
```

**Estimated Time:** 1-2 hours

### 2. Missing Functions in Auth Controller
**File:** `src/controllers/auth.controllers.ts`

**Issues:** Controller references UserService methods that don't exist:
- `UserService.login()` - Line 77
- `UserService.getUserProfile()` - Line 195
- `UserService.verifyEmail()` - Line 225
- `UserService.changePassword()` - Line 257
- `UserService.generatePasswordResetToken()` - Line 278
- `UserService.deleteUser()` - Line 326

These are NOT UUID issues - these are missing implementations.

**Options:**
a) Implement these methods in UserService
b) Move logic directly into controller
c) Use existing functions with different names

**Estimated Time:** 2-3 hours

### 3. Password Schema References
**File:** `src/controllers/auth.controllers.ts`

**Issues:**
- Line 577: `senha: true` in select (field doesn't exist)
- Line 585: `user.senha` (property doesn't exist)

**Fix:** Use password relation:
```typescript
// OLD (❌)
select: { senha: true }
if (await bcrypt.compare(password, user.senha)) {

// NEW (✅)
include: { password: true }
if (await bcrypt.compare(password, user.password.senha_hash)) {
```

**Estimated Time:** 30 minutes

### 4. Prisma Model Name Typos
**Files:** Various

**Issues:**
- `prisma.twoFactorAttempts` → should be `twoFactorAttempt` (5 locations)
- `prisma.passwordHistory` → doesn't exist in schema
- `prisma.postPreco` → should be `postPrecoFinal` or `postPrecoProdutor`

**Estimated Time:** 30 minutes

### 5. Missing CEP Functions
**File:** `src/index.ts`

**Issue:** Lines 13-15 import functions that don't exist:
```typescript
import { addCep, getCep, getMyCeps } from './controllers/usuarios.controllers';
```

**Options:**
a) Remove these imports and related routes
b) Implement these functions

**Estimated Time:** 1 hour (if implementing) or 10 minutes (if removing)

---

## 📊 Error Count Summary

**Before fixes:** 172 TypeScript errors  
**After core fixes:** ~120 remaining (estimate)

### Breakdown by Category:
- ✅ UUID type errors in routes: **FIXED** (15+ errors)
- ✅ Password reset UUID types: **FIXED** (3 errors)
- ✅ Social action UUID types: **FIXED** (6 errors)
- ⚠️ PostTemporal UUID + field issues: **20+ errors**
- ⚠️ Missing UserService methods: **6 errors**
- ⚠️ Password schema references: **2 errors**
- ⚠️ Prisma model typos: **8 errors**
- ⚠️ Missing CEP functions: **3 errors**
- ⚠️ Other misc errors: **~70 errors**

---

## 🎯 Next Steps (Priority Order)

### High Priority (Blocks compilation):
1. **Fix PostTemporal controller** (1-2 hours)
   - Remove parseInt calls
   - Fix ownership checks
   - Fix Prisma model names

2. **Remove/fix CEP imports** (10 minutes)
   - Quick win to reduce errors

3. **Fix Prisma model name typos** (30 minutes)
   - twoFactorAttempts → twoFactorAttempt
   - Find correct names for other models

### Medium Priority (Blocks auth):
4. **Fix password schema references** (30 minutes)
   - Update select/include statements
   - Fix password comparison logic

5. **Fix/implement UserService methods** (2-3 hours)
   - Either implement missing methods
   - Or refactor controller to not need them

### Low Priority (Clean up):
6. **Review remaining errors** (1-2 hours)
   - Check for other field name mismatches
   - Verify all UUID conversions complete

---

## 💡 Patterns for Remaining Fixes

### Pattern 1: Remove parseInt for UUIDs
```typescript
// Before
const id = parseInt(req.params.id);
if (isNaN(id) || id <= 0) { ... }

// After
const id = req.params.id; // Already UUID string
// No validation needed - UUID format validated by route
```

### Pattern 2: Fix Post Ownership Checks
```typescript
// Before (WRONG - fields don't exist)
if (post.created_by !== userId && post.usuario_id !== userId)

// After (CORRECT - use actual fields)
if (post.usuario_vendedor_id !== userId && post.usuario_fornecedor_id !== userId)
```

### Pattern 3: Fix Prisma Model Names
```typescript
// Before (WRONG - typo)
await prisma.twoFactorAttempts.create(...)

// After (CORRECT - singular)
await prisma.twoFactorAttempt.create(...)
```

### Pattern 4: Fix Password Schema
```typescript
// Before (WRONG - field doesn't exist)
const user = await prisma.usuario.findUnique({
  where: { id },
  select: { senha: true }
});
const valid = await bcrypt.compare(password, user.senha);

// After (CORRECT - use relation)
const user = await prisma.usuario.findUnique({
  where: { id },
  include: { password: true }
});
const valid = await bcrypt.compare(password, user.password.senha_hash);
```

---

## ✅ Verification Steps

After each fix:
```bash
# Check remaining errors
npm run build 2>&1 | grep "error TS" | wc -l

# Check specific file
npm run build 2>&1 | grep "filename.ts"

# Run tests after all fixes
npm test
```

---

**Current Status:** Core UUID fixes complete ✅  
**Remaining Work:** ~3-8 hours depending on approach  
**Biggest Blocker:** PostTemporal controller (20+ errors)  
**Quick Win:** Remove CEP imports (10 minutes, -3 errors)

---

**Next Developer:** Start with postTemporal.controllers.ts - it has the most errors and fixing it will make the biggest dent in the error count.
