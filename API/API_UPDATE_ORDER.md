# API Update Order - Bottom-Up Migration Strategy

## Correct Order for Database Schema Changes

When updating the API to match a new database schema, follow this **bottom-up** approach:

### 📊 Architecture Layers (Bottom to Top)

```
┌─────────────────────────────────────┐
│         ROUTES (index.ts)           │  ← 6. Last
├─────────────────────────────────────┤
│         CONTROLLERS                 │  ← 5. Fifth
├─────────────────────────────────────┤
│          SERVICES                   │  ← 4. Fourth
├─────────────────────────────────────┤
│        MIDDLEWARE                   │  ← 2. Second
├─────────────────────────────────────┤
│       UTILS / HELPERS               │  ← 3. Third
├─────────────────────────────────────┤
│       PRISMA SCHEMA                 │  ← 1. First (Foundation)
└─────────────────────────────────────┘
```

---

## 🎯 Correct Update Order

### **Phase 1: Foundation (Schema & Database)**
**Time:** 30 minutes

1. **Update SQL Files** ✅ (Already done)
   - `banco_de_dados/criacao_das_tabelas.sql`
   - `banco_de_dados/tabelas_para_diagramas.sql`

2. **Update Prisma Schema** ✅ (Already done)
   - `prisma/schema.prisma`
   - Must match SQL exactly

3. **Regenerate Prisma Client** ✅ (Already done)
   ```bash
   npx prisma generate
   ```

**Why First?** Everything else depends on these types.

---

### **Phase 2: Middleware (Direct DB Access)**
**Time:** 1-2 hours  
**Why Second?** Middleware validates requests and authenticates users using database queries directly.

#### Files to Update (Priority Order):

1. **`middleware/sessionAuth.ts`** (CRITICAL - Used everywhere)
   - Validates JWT tokens
   - Loads user from database
   - Sets `req.user` for all authenticated routes
   - **Fields:** `usuario.id`, `usuario.email`, `usuario.email_validado`

2. **`middleware/adminAuth.ts`** (HIGH)
   - Checks admin privileges
   - Queries `usuario` table
   - **Fields:** `usuario.id`, admin role check

3. **`middleware/ownership.ts`** (HIGH)
   - Verifies resource ownership
   - Queries posts, images, etc.
   - **Fields:** Post ownership fields changed

4. **`middleware/activityLogger.ts`** (MEDIUM)
   - Logs user actions
   - Creates `activity_log` records
   - **Fields:** `usuario_id` (UUID string)

5. **`middleware/apiKeyAuth.ts`** (LOW)
   - API key validation
   - Less critical for core functionality

6. **`middleware/validation.ts`** (LOW)
   - Request validation
   - May need UUID validation updates

---

### **Phase 3: Utils / Helpers**
**Time:** 30-60 minutes  
**Why Third?** Middleware and services depend on utils.

#### Files to Update:

1. **`utils/passwordReset.ts`** ✅ (Already done)
   - UUID types
   - Password reset token generation

2. **`utils/emailVerification.ts`**
   - Email verification tokens
   - UUID user IDs

3. **`utils/deviceInfo.ts`**
   - Device fingerprinting
   - Session management

4. **`utils/errorHandler.ts`**
   - May need updates if error handling changed

---

### **Phase 4: Services (Business Logic)**
**Time:** 2-3 hours  
**Why Fourth?** Services use middleware (via req.user) and utils.

#### Files to Update (Priority Order):

1. **`services/userService.ts`** (CRITICAL)
   - User CRUD operations
   - Password management
   - Social features (follow, block, mute)
   - **Many fields changed**

2. **`services/sessionService.ts` / `sessionServiceSecure.ts`** (HIGH)
   - Session management
   - UUID user IDs
   - Secure session handling

3. **`services/twoFactorService.ts`** ✅ (Already done)
   - 2FA setup and verification
   - UUID types

4. **`services/postService.ts`** (HIGH)
   - Post CRUD
   - Ownership fields changed
   - Price schema changed

5. **`services/imageService.ts`** (MEDIUM)
   - Image management
   - UUID types

6. **`services/activityLogService.ts`** (MEDIUM)
   - Activity logging
   - UUID types

7. **`services/emailService.ts`** (LOW)
   - Email sending
   - May not need changes

8. Other services as needed

---

### **Phase 5: Controllers (API Endpoints)**
**Time:** 2-3 hours  
**Why Fifth?** Controllers orchestrate services and middleware.

#### Files to Update (Priority Order):

1. **`controllers/auth.controllers.ts`** (CRITICAL)
   - Login, register, logout
   - Password reset
   - Email verification
   - Depends on: sessionAuth, userService

2. **`controllers/usuarios.controllers.ts`** (HIGH)
   - User profile management
   - UUID types

3. **`controllers/posts.controllers.ts`** ✅ (Mostly done)
   - Post management
   - UUID types

4. **`controllers/postTemporal.controllers.ts`** ✅ (Mostly done)
   - Temporal post attributes
   - Field name fixes

5. **`controllers/imagens.controllers.ts`** ✅ (Already done)
   - Image CRUD
   - UUID types

6. **`controllers/twoFactor.controllers.ts`** (MEDIUM)
   - 2FA management
   - UUID types

---

### **Phase 6: Routes (Entry Points)**
**Time:** 30 minutes  
**Why Last?** Just wires controllers together.

1. **`src/index.ts`** (Main routes)
   - Route definitions
   - Middleware application
   - Usually minimal changes

---

## 🔧 Current Status

### ✅ Already Completed:
- [x] Prisma schema updated
- [x] SQL files updated
- [x] Prisma client regenerated
- [x] Some controllers updated (posts, images, postTemporal)
- [x] Some utils updated (passwordReset)
- [x] Some services updated (twoFactorService)

### ❌ **CRITICAL MISSING (Must Do Next):**
- [ ] **middleware/sessionAuth.ts** ← START HERE!
- [ ] **services/userService.ts** ← Do second
- [ ] **controllers/auth.controllers.ts** ← Do third

### ⚠️ **Why We Have Errors:**

The current issues are because:
1. **Middleware not updated** → `req.user` might have wrong structure
2. **UserService incomplete** → Controllers can't call needed methods
3. **Out of order updates** → Controllers updated before their dependencies

---

## 🚀 Recommended Action Plan

### Immediate Next Steps:

```bash
# 1. Update middleware (1-2 hours)
vim src/middleware/sessionAuth.ts      # CRITICAL - auth foundation
vim src/middleware/ownership.ts        # Fix ownership checks
vim src/middleware/activityLogger.ts   # UUID types

# 2. Update userService completely (1 hour)
vim src/services/userService.ts        # Complete implementation

# 3. Update auth controller (30 mins)
vim src/controllers/auth.controllers.ts # Use updated service

# 4. Test compilation
npm run build

# 5. Update remaining services/controllers as needed
```

---

## 📋 Migration Checklist

### Phase 1: Foundation ✅
- [x] Update SQL files
- [x] Update Prisma schema
- [x] Generate Prisma client

### Phase 2: Middleware (DO THIS NOW)
- [ ] Update `sessionAuth.ts` (CRITICAL)
- [ ] Update `ownership.ts`
- [ ] Update `activityLogger.ts`
- [ ] Update `adminAuth.ts`
- [ ] Update `validation.ts`
- [ ] Update `apiKeyAuth.ts`

### Phase 3: Utils
- [x] Update `passwordReset.ts`
- [ ] Update `emailVerification.ts`
- [ ] Update `deviceInfo.ts`
- [ ] Update `errorHandler.ts`

### Phase 4: Services
- [x] Update `twoFactorService.ts`
- [ ] Update `userService.ts` (IN PROGRESS)
- [ ] Update `sessionService.ts`
- [ ] Update `postService.ts`
- [ ] Update `imageService.ts`
- [ ] Update `activityLogService.ts`

### Phase 5: Controllers
- [x] Update `imagens.controllers.ts`
- [x] Update `posts.controllers.ts` (partial)
- [x] Update `postTemporal.controllers.ts` (partial)
- [ ] Update `auth.controllers.ts`
- [ ] Update `usuarios.controllers.ts`
- [ ] Update `twoFactor.controllers.ts`

### Phase 6: Routes
- [ ] Update `index.ts` (minimal changes expected)

---

## 🎓 Key Principles

1. **Bottom-Up:** Start with database, end with routes
2. **Dependencies First:** Update what others depend on
3. **Test Incrementally:** Check compilation after each phase
4. **Types Flow Up:** Prisma types flow from schema → services → controllers
5. **Middleware Critical:** Auth middleware affects everything

---

## ⏱️ Estimated Time Remaining

- **Middleware:** 1-2 hours
- **Services:** 2-3 hours  
- **Controllers:** 1-2 hours
- **Testing & Fixes:** 1-2 hours

**Total:** 5-9 hours (assuming normal pace)

---

## 🔍 Why This Order Matters

### Example: sessionAuth.ts

```typescript
// sessionAuth middleware sets req.user
// Used by EVERY authenticated route

// If not updated:
req.user.id        // ✅ Works (UUID string)
req.user.senha     // ❌ Doesn't exist anymore
req.user.password  // ✅ New relation field

// Controllers depend on this structure!
```

### Example: Dependency Chain

```
Route → Controller → Service → Middleware → Database
  ↑         ↑          ↑          ↑           ↑
Update    Update    Update    Update      Already
Last      5th       4th       2nd         Done (1st)
```

---

## 📝 Summary

**You were correct!** Middleware should be updated first (after schema).

**Correct order:**
1. Schema & Prisma ✅
2. **Middleware** ← DO NOW
3. Utils ← DO NEXT
4. Services
5. Controllers
6. Routes

**Current problem:** We updated controllers before middleware/services, causing dependency issues.

**Solution:** Go back and update middleware first, then services, then verify controllers work.
