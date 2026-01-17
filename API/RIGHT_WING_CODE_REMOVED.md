# Right-Wing Test Code Removal

## Summary

Removed all unused "right-wing" and "direita" related test code from the API codebase.

## Changes Made

### File: `tests/setup.ts`

**Removed:**
1. ❌ `rightWingUser` - Test user with email 'rightwing@example.com'
2. ❌ `rightWingUserPassword` - Password entry for right-wing user
3. ❌ `rightWingUserWithName` - User object with name 'User Direita'
4. ❌ `produtoRightWing` - Product created by right-wing user  
5. ❌ `rightWingPost` - Post with 'Produto Direita' name
6. ❌ Post nome: 'Produto Direita'
7. ❌ Post descricao: 'Descrição direitista'
8. ❌ Post prices (777.0 final, 700.0 producer)

**Return Value Changes:**
- ❌ Removed `returnValue.rightWingUser`
- ❌ Removed `returnValue.rightWingPost`
- ✅ Updated `returnValue.posts = [basePost]` (was `[basePost, rightWingPost]`)

## Impact

- **Code Reduction:** ~90 lines of unused test setup code removed
- **Test Data:** Cleaner test fixtures with only necessary data
- **Maintenance:** Less test data to maintain
- **No Breaking Changes:** This code was not referenced anywhere else in the codebase

## Verification

```bash
# No references found
grep -rn "right.wing\|direita\|rightwing" tests/ src/ --include="*.ts" -i
# (exit code 1 = no matches)
```

## Before/After

### Before:
- 3 test users (testUser, testUser2, rightWingUser)
- 2 products (base product, right-wing product)
- 2 posts (base post, right-wing post)

### After:
- 2 test users (testUser, testUser2)
- 1 product (base product)
- 1 post (base post)

---

**All right-wing related test code has been successfully removed.**
