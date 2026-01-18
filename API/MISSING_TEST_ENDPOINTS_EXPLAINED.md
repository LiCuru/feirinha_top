# Missing Test Endpoints - Detailed Explanation

**Issue:** 50+ test failures due to missing endpoints in test-app.ts  
**Error Pattern:** `expected XXX, got 501 "Not Implemented"`

---

## 🎯 The Problem

The `test-app.ts` file is a **minimal test application** that only implements a few endpoints:

### Currently Implemented (Only 3):
```typescript
GET  /health                          ✅ Working
POST /imagens/:id/disapprove         ✅ Working
POST /imagens/:id/approve            ✅ Working
GET  /posts/:id/imagens              ✅ Working

ALL  *                               ❌ Returns 501 "Not Implemented"
```

### What Tests Need (30+ endpoints):

Based on analysis of test files, here are the missing endpoints:

#### Authentication Endpoints (~12 endpoints)
```
POST   /auth/login                   - User login
POST   /register                     - User registration
GET    /auth/me                      - Get current user info
POST   /auth/logout                  - Logout current session
POST   /auth/logout-all              - Logout all sessions
PUT    /auth/change-password         - Change password
DELETE /auth/me                      - Delete account
POST   /auth/reset-password-request  - Request password reset
POST   /auth/reset-password          - Complete password reset
GET    /auth/verify-email            - Verify email with token
POST   /auth/trust-device            - Trust current device
GET    /auth/security-info           - Get security info
GET    /auth/sessions/:id            - Get session details
```

#### Two-Factor Authentication (~6 endpoints)
```
POST   /auth/2fa/setup               - Start 2FA setup
POST   /auth/2fa/verify-setup        - Verify 2FA setup
POST   /auth/2fa/verify-login        - Verify 2FA during login
GET    /auth/2fa/status              - Get 2FA status
POST   /auth/2fa/disable             - Disable 2FA
POST   /auth/2fa/regenerate-backup-codes - Generate new backup codes
```

#### Posts Endpoints (~6 endpoints)
```
GET    /posts                        - List posts
POST   /posts                        - Create post
GET    /posts/:id                    - Get specific post
PUT    /posts/:id                    - Update post
DELETE /posts/:id                    - Delete post
GET    /posts/:id/approval-status    - Get approval status
PUT    /posts/:id/nome               - Update post name
GET    /me/posts                     - Get current user's posts
```

#### Images Endpoints (~3 endpoints)
```
GET    /imagens                      - List images
POST   /imagens                      - Upload image
GET    /imagens/:id                  - Get specific image
```

#### User Endpoints (~2 endpoints)
```
GET    /usuarios                     - List users
GET    /usuarios/:id                 - Get specific user
```

#### Other Endpoints (~2 endpoints)
```
GET    /cep/:code                    - Get address from ZIP code
GET    /health                       - Health check (✅ exists)
```

---

## 📊 Impact by Test File

| Test File | Missing Endpoints | Status |
|-----------|------------------|--------|
| sessionAuth.test.ts | /auth/me, /posts, /auth/logout, /auth/change-password | ~12 failures |
| auth.test.ts | /auth/*, /register | ~8 failures |
| twoFactor.test.ts | /auth/2fa/* | ~10 failures |
| posts.test.ts | /posts, /posts/:id | ~8 failures |
| images.test.ts | /imagens, /imagens/:id | ~4 failures |
| ownership.test.ts | /me/posts, /imagens | ~3 failures |
| error-handling.test.ts | /usuarios, /posts, /register | ~5 failures |
| **TOTAL** | **~30 unique endpoints** | **~50 failures** |

---

## 💡 Why This Happened

The comment at the top of `test-app.ts` explains:

```typescript
// MINIMAL TEST APP - For image moderation tests only
// Full version backed up as test-app.ts.full
```

Someone simplified the test app to only support image moderation tests, and backed up the full version. This was likely done to:
- Speed up tests (minimal app starts faster)
- Focus on specific functionality
- Reduce complexity during development

However, **most tests still expect the full app** with all endpoints.

---

## 🔧 Two Solutions

### Option A: Expand test-app.ts (Recommended) ⏱️ 8-12 hours

**Restore and update the full test app**

**Pros:**
- Tests run faster (lightweight Express app)
- More control over test environment
- Can mock complex behavior easily
- Tests are isolated from production code

**Cons:**
- Need to implement ~30 endpoints
- Need to maintain two apps (real + test)
- Changes to real app may need test app updates

**Implementation:**
1. Check if `test-app.ts.full` exists and review it
2. Implement missing endpoints one by one:
   ```typescript
   // Example: Add /auth/me endpoint
   app.get('/auth/me', authenticateSession, async (req, res) => {
     try {
       const { prisma } = await import('../src/prismaClient');
       const user = await prisma.usuario.findUnique({
         where: { id: req.user.id },
         select: {
           id: true,
           email: true,
           email_validado: true,
           usuario_nomes: {
             orderBy: { timestamp: 'desc' },
             take: 1
           }
         }
       });
       
       if (!user) {
         return res.status(404).json({ error: 'User not found' });
       }
       
       res.json(user);
     } catch (error: any) {
       res.status(500).json({ error: error.message });
     }
   });
   ```

3. Test each endpoint as you add it
4. Group related endpoints (auth, posts, images)

**Estimated Time Breakdown:**
- Authentication endpoints: 3-4 hours (12 endpoints)
- Two-Factor endpoints: 2-3 hours (6 endpoints)
- Posts endpoints: 2 hours (6 endpoints)
- Images endpoints: 1 hour (3 endpoints)
- User/Other endpoints: 1 hour (5 endpoints)
- **Total: 9-11 hours** (+ 1-2 hours buffer = 10-13 hours)

### Option B: Use Full App (Quick Fix) ⏱️ 1-2 hours

**Point tests to the real application**

**Pros:**
- Immediate fix - all endpoints work
- Tests real application code
- No duplication of endpoint logic

**Cons:**
- Tests may be slower
- More dependencies loaded
- Tests coupled to production code
- Harder to mock specific scenarios

**Implementation:**
1. Update all test files:
   ```typescript
   // Before
   import { app } from './test-app';
   
   // After
   import { app } from '../src/index';
   ```

2. Or update test-app.ts to re-export:
   ```typescript
   // test-app.ts
   export { app } from '../src/index';
   ```

3. May need to adjust some test expectations if real app behaves differently

**Estimated Time:**
- Update imports: 30 minutes
- Fix any breaking changes: 1-2 hours
- **Total: 1.5-2.5 hours**

---

## 🎯 Recommendation

**Go with Option A** (Expand test-app.ts) because:

1. **Better test isolation** - Tests won't break if production code changes
2. **Faster test execution** - Minimal app loads faster than full app
3. **Easier debugging** - Simplified test endpoints are easier to understand
4. **Professional standard** - Most projects have separate test fixtures

**However**, if you need tests passing ASAP:
- Use **Option B** as a temporary fix
- Then gradually migrate to Option A over time

---

## 📝 Step-by-Step Guide (Option A)

### Phase 1: Authentication (Highest Priority)
```typescript
// Add these to test-app.ts
POST   /auth/login
GET    /auth/me  
POST   /register
POST   /auth/logout
PUT    /auth/change-password
```
**Impact:** +20 tests passing  
**Time:** 2-3 hours

### Phase 2: Posts (Medium Priority)
```typescript
GET    /posts
POST   /posts
GET    /posts/:id
PUT    /posts/:id
DELETE /posts/:id
```
**Impact:** +15 tests passing  
**Time:** 2 hours

### Phase 3: Two-Factor (Lower Priority)
```typescript
POST   /auth/2fa/setup
POST   /auth/2fa/verify-setup
GET    /auth/2fa/status
// etc...
```
**Impact:** +10 tests passing  
**Time:** 2-3 hours

### Phase 4: Remaining Endpoints
```typescript
GET    /imagens
POST   /imagens
GET    /usuarios
// etc...
```
**Impact:** +5 tests passing  
**Time:** 2 hours

---

## 📊 Expected Outcomes

### After Phase 1 (Auth):
- Tests passing: 75 → ~95 (52% → 52%)
- Test suites: 4 → ~7 passing
- Time: 2-3 hours

### After Phase 2 (Posts):
- Tests passing: ~95 → ~110 (52% → 60%)
- Test suites: ~7 → ~10 passing
- Time: +2 hours (total 4-5 hours)

### After All Phases:
- Tests passing: 75 → ~125 (41% → 69%)
- Test suites: 4 → ~15 passing
- Time: 8-12 hours total

---

## 🔍 How to Find What Each Endpoint Needs

For each missing endpoint:

1. **Find the test that uses it:**
   ```bash
   grep -r "/auth/me" tests/*.ts
   ```

2. **Look at what the test expects:**
   ```typescript
   expect(response.status).toBe(200);
   expect(response.body).toHaveProperty('id');
   expect(response.body).toHaveProperty('email');
   ```

3. **Implement minimal version that satisfies test:**
   ```typescript
   app.get('/auth/me', authenticateSession, async (req, res) => {
     res.json({
       id: req.user.id,
       email: req.user.email
       // Add other fields as tests require
     });
   });
   ```

4. **Run test to verify:**
   ```bash
   npm test -- sessionAuth.test.ts
   ```

---

## 💡 Pro Tips

1. **Start with most-used endpoints** - /auth/me is used by many tests
2. **Reuse authentication middleware** - Already exists in test-app.ts
3. **Keep it simple** - Don't add validation tests don't need
4. **Copy from real app** - Use actual implementation as reference
5. **Test incrementally** - Verify each endpoint works before moving on

---

**Current Status:** 50+ tests failing due to missing endpoints  
**Best Solution:** Expand test-app.ts with ~30 endpoints (8-12 hours)  
**Quick Solution:** Use real app instead (1-2 hours, less ideal)  
**Priority:** Authentication endpoints first (+20 tests)
