# Remove Usuario Direita Column - Changelog

**Date:** November 20, 2025  
**Version:** 2.2.0  
**Type:** Breaking Change  
**Status:** ✅ Complete

---

## 📝 Summary

Removed the `direita` (right-wing) column from the `usuario` table and eliminated all associated filtering functionality. This simplifies the user model and removes political classification from user profiles.

---

## ⚠️ BREAKING CHANGES

### Removed Database Column
- **Table:** `usuario`
- **Column:** `direita BOOLEAN NOT NULL DEFAULT FALSE`
- **Impact:** Any code expecting this column will fail

### Removed API Features

#### Query Parameters (Removed)
```
GET /usuarios?excludeDireita=true
GET /usuarios?exclude_direita=true
GET /usuarios?semDireita=true
GET /usuarios?sem_direita=true
```

#### Response Field (Removed)
```json
// BEFORE
{
  "id": 1,
  "email": "user@example.com",
  "nome": "User Name",
  "direita": false  // ❌ REMOVED
}

// AFTER
{
  "id": 1,
  "email": "user@example.com",
  "nome": "User Name",
  "whatsapp": null,
  "instagram": null,
  "facebook": null
}
```

---

## 🔧 Technical Changes

### Modified Files

#### Database Schemas
1. **`banco_de_dados/criacao_das_tabelas.sql`**
   - Removed `direita BOOLEAN NOT NULL DEFAULT FALSE` from usuario table
   - Removed `direita` from INSERT statements (2 occurrences)
   - Removed `direita` from verification SELECT query

2. **`banco_de_dados/tabelas_para_diagramas.sql`**
   - Removed `direita boolean [not null, default: false]` from usuario table

#### Prisma
3. **`prisma/schema.prisma`**
   - Removed `direita Boolean @default(false)` from Usuario model
   - Regenerated Prisma client

4. **`prisma/migrations/20251120152005_remove_usuario_direita_column/`**
   - Created migration: `ALTER TABLE "usuario" DROP COLUMN "direita";`

#### Backend Code
5. **`src/controllers/usuarios.controllers.ts`**
   - Removed `excludeDireitaParam` parsing logic
   - Removed `excludeRightWing` parameter from service call
   - Simplified getAllUsers controller

6. **`src/services/userService.ts`**
   - Removed `excludeRightWing` parameter from `getAllUsers()` method
   - Removed `where.direita = false` filter logic
   - Removed `direita` from returned user objects

#### Tests
7. **`tests/setup.ts`**
   - Removed `direita: false` from test user creation (3 users)
   - Removed `direita` from user object properties (3 objects)
   - Changed test email from `direita@example.com` to `rightwing@example.com`

8. **`tests/users.test.ts`**
   - Removed `expect(user).toHaveProperty('direita')` assertion
   - Removed entire test: "should exclude right-wing users when excludeDireita=true"

#### Documentation
9. **`docs/controllers/USUARIOS_CONTROLLER.md`**
   - Removed `excludeDireita` filters section
   - Removed references to `direita` flag in responses
   - Updated endpoint descriptions

10. **`docs/controllers/README.md`**
    - Removed filter parameters from GET /usuarios description

---

## 📊 Statistics

- **Files Modified:** 10
- **Lines Removed:** ~50
- **Tests Removed:** 1
- **Tests Modified:** 1
- **Migration Created:** 1

### Test Results
- **Before:** 21 tests (2 failing due to direita checks)
- **After:** 20 tests ✅ All passing

---

## 🚀 Migration Guide

### For Backend Developers

**No action required** if you:
- Don't reference `usuario.direita` in your code
- Don't use the `excludeDireita` query parameter
- Don't expect `direita` in user response objects

**Action required** if you:
1. Query `usuario.direita` directly
   ```typescript
   // BEFORE ❌
   const users = await prisma.usuario.findMany({
     where: { direita: false }
   });
   
   // AFTER ✅
   const users = await prisma.usuario.findMany();
   ```

2. Use `excludeDireita` parameter
   ```typescript
   // BEFORE ❌
   GET /usuarios?excludeDireita=true
   
   // AFTER ✅
   GET /usuarios
   // No filtering available - handle client-side if needed
   ```

3. Expect `direita` in responses
   ```typescript
   // BEFORE ❌
   const isRightWing = user.direita;
   
   // AFTER ✅
   // Remove this check - field no longer exists
   ```

### For Frontend Developers

1. **Remove UI Elements**
   - Remove any "exclude right-wing users" toggles/filters
   - Remove ideology badges/indicators based on `direita`
   - Remove any right-wing user filtering logic

2. **Update API Calls**
   ```javascript
   // BEFORE ❌
   fetch('/usuarios?excludeDireita=true')
   
   // AFTER ✅
   fetch('/usuarios')
   ```

3. **Update Type Definitions**
   ```typescript
   // BEFORE ❌
   interface User {
     id: number;
     email: string;
     nome: string;
     direita: boolean; // Remove this
   }
   
   // AFTER ✅
   interface User {
     id: number;
     email: string;
     nome: string;
     whatsapp: string | null;
     instagram: string | null;
     facebook: string | null;
   }
   ```

### For Database Administrators

**Apply Migration:**
```bash
cd API
npx prisma migrate deploy
```

**Verify:**
```sql
-- Check column was removed
\d usuario

-- Should NOT show 'direita' column
```

---

## 🔒 Security Implications

### Positive
- ✅ Removes political classification system
- ✅ Simplifies user privacy model
- ✅ Reduces potential for discrimination

### Neutral
- Posts still have `direita` flag (separate concern)
- No security vulnerabilities introduced or fixed

---

## 📝 Notes

### Why This Change?

1. **Simplification:** Political classification adds complexity without clear benefit
2. **Privacy:** Users shouldn't be labeled by political ideology
3. **Maintenance:** One less field to manage and validate
4. **Future-proof:** Removes potential discrimination vector

### What About Posts?

The `post` table still has a `direita` field. This is intentional:
- Posts can be flagged for content moderation
- Post filtering is separate from user classification
- May be removed in future if not needed

### Alternative Approaches

If political filtering is needed in the future, consider:
1. **User preferences:** Let users opt-in to classifications
2. **Content-based:** Filter based on post content, not user identity
3. **Tags system:** Use flexible tagging instead of boolean flags

---

## ✅ Checklist

### Implementation
- [x] Database schema updated
- [x] Prisma schema updated
- [x] Migration created
- [x] Backend code updated
- [x] Tests updated
- [x] All tests passing
- [x] TypeScript compilation successful
- [x] Prisma client regenerated

### Documentation
- [x] USUARIOS_CONTROLLER.md updated
- [x] controllers/README.md updated
- [x] Changelog created (this file)
- [ ] API changelog updated (if exists)
- [ ] Frontend team notified

### Deployment
- [ ] Migration applied to staging
- [ ] Verified in staging environment
- [ ] Migration applied to production
- [ ] Production verification complete
- [ ] Frontend deployed with compatible changes

---

## 📞 Support

### Questions?
- Check updated documentation in `docs/controllers/USUARIOS_CONTROLLER.md`
- Review test changes in `tests/users.test.ts`
- Contact backend team for migration support

### Issues?
If you encounter problems after this change:
1. Verify migration was applied: `\d usuario` should NOT show `direita`
2. Check Prisma client is regenerated: `npx prisma generate`
3. Restart API server to load new code
4. Clear any API response caches

---

**Status:** ✅ Complete and Ready for Deployment  
**Date:** November 20, 2025  
**Version:** 2.2.0
