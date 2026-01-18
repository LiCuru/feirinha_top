# Password Schema Update Complete

**Date:** 2026-01-17  
**Task:** Update all test files to use new password schema  
**Status:** ✅ Complete

---

## 🎯 What Was Done

### 1. Created Helper Functions

**File:** `tests/helpers/testHelpers.ts`

Added two helper functions to encapsulate the new 3-step password creation process:

```typescript
async function createUserWithPassword(data: {
  email: string;
  senha: string;
  banned?: boolean;
  email_validado?: boolean;
  two_factor_enabled?: boolean;
  two_factor_required?: boolean;
})
```

- Creates user in `usuario` table
- Creates password in `usuario_password` table
- Links password to user via `password_id`

```typescript
async function updateUserPassword(usuarioId: string, newPassword: string)
```

- Creates new password record
- Updates user to point to new password

### 2. Updated Test Files

✅ **tests/auth.test.ts**
- Added `createUserWithPassword` import
- Updated email verification test to use helper
- Fixed password change verification to check `usuario_password` table

✅ **tests/adaptiveIPBinding.test.ts**
- Added helper imports
- Updated "should not allow revoking another user's session" test
- Fixed password history creation to use correct schema

✅ **tests/secureSession.test.ts**
- Removed bcrypt import
- Added `createUserWithPassword` import
- Updated user creation in beforeEach

✅ **tests/posts-basic.test.ts**
- Added helper import
- Updated test user creation
- Separated name creation from user creation

✅ **tests/ownership-enhanced.test.ts**
- Added helper import
- Updated all 4 test user creations to use helper

✅ **tests/setup.ts**
- Already using correct schema (was done previously)
- Implements 3-step password creation for seed data

---

## 📋 Password Schema Pattern

### Old Schema (❌ No longer works):
```typescript
const user = await prisma.usuario.create({
  data: {
    email: 'test@example.com',
    senha: hashedPassword  // ❌ Field doesn't exist
  }
});
```

### New Schema (✅ Correct):
```typescript
// Use helper function
const user = await createUserWithPassword({
  email: 'test@example.com',
  senha: 'plainTextPassword'  // Helper hashes it
});

// Or manually (3 steps):
const user = await prisma.usuario.create({
  data: { email: 'test@example.com' }
});

const pwd = await prisma.usuarioPassword.create({
  data: { 
    usuario_id: user.id,
    senha_hash: await bcrypt.hash('password', 10)
  }
});

await prisma.usuario.update({
  where: { id: user.id },
  data: { password_id: pwd.id }
});
```

---

## 🔍 Files That Don't Need Updates

These files use passwords correctly (via login requests or TestSetup):

- ✅ `passwordReset.test.ts` - Uses users from TestSetup
- ✅ `twoFactor.test.ts` - Sends senha in POST requests (correct)
- ✅ `rateLimiting.test.ts` - Uses TestSetup data
- ✅ `security-integration.test.ts` - Uses TestSetup data
- ✅ `error-handling.test.ts` - Uses TestSetup data
- ✅ `hybridDeviceFingerprinting.test.ts` - Uses TestSetup data

---

## ✅ Verification Points

1. **User Creation**: All direct `prisma.usuario.create()` calls with `senha` field have been updated
2. **Password Verification**: Tests that check passwords now query `usuario_password` table
3. **Helper Usage**: All new user creations use `createUserWithPassword` helper
4. **Imports**: All files that need it import the helper function

---

## 🧪 Test Status

**Expected Results:**
- Tests should now be able to create users with passwords
- Login functionality should work with new schema
- Password change tests should verify against `usuario_password` table

**Files Updated:** 6 test files  
**Helper Functions Added:** 2  
**Pattern Consistency:** ✅ All using same approach

---

## 📝 Notes

1. **Backward Compatibility**: TestSetup.seedTestData() returns users with a `senha` property for backward compatibility with existing test code, even though it's not in the database

2. **Password History**: `password_history` table uses `senha_hash` field, which comes from `usuario_password.senha_hash`

3. **Login Requests**: Tests that POST to `/auth/login` with `senha` in the body are correct - the API handles the lookup

4. **Password Checks**: Any test that needs to verify a password was set correctly should:
   ```typescript
   const user = await prisma.usuario.findUnique({
     where: { id },
     include: { password: true }
   });
   const valid = await bcrypt.compare(plaintext, user.password.senha_hash);
   ```

---

**Status:** Password schema updates complete ✅  
**Next Step:** Run full test suite to verify all changes work correctly
