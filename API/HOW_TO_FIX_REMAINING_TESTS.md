# Quick Reference: How to Fix Remaining Tests

**Last Updated:** 2026-01-17

---

## 🎯 Priority Order

1. **ActivityLog Tests** (3-4 hours) → +28 tests passing
2. **Test Infrastructure** (8-12 hours) → +50 tests passing  
3. **Misc Fixes** (2-3 hours) → +20 tests passing

---

## 1. ActivityLog Tests Fix

**File:** `tests/activityLog.test.ts`  
**Problem:** Schema mismatch - tests expect old field names

### Field Mapping:
```typescript
// Old → New
action_type  → (removed, was for logging actions like 'CREATE', 'VIEW')
resource_type → table_name
resource_id  → table_id  
url_path     → endpoint
description  → (removed)
```

### What to Change:

1. **Update test expectations:**
```typescript
// OLD
expect(activity.action_type).toBe('CREATE');
expect(activity.resource_type).toBe('post');
expect(activity.resource_id).toBe('123');

// NEW
expect(activity.table_name).toBe('post');
expect(activity.table_id).toBe('123');
expect(activity.endpoint).toBe('/api/posts');
```

2. **Update where clauses:**
```typescript
// OLD
where: { action_type: 'VIEW' }

// NEW  
where: { table_name: 'post' }
```

3. **Remove description checks:**
```typescript
// REMOVE
expect(activity.description).toBe('User created a post');
```

4. **Update actionType parameter usage:**
The service interface still accepts `actionType` but doesn't store it. Either:
- Remove it from tests
- Or understand it's just for interface compatibility

---

## 2. Test Infrastructure Fix

**Problem:** `test-app.ts` doesn't implement many routes

### Option A: Expand test-app.ts (Recommended)

Add missing routes to `tests/test-app.ts`:

```typescript
// Add these endpoints:
app.get('/auth/me', authMiddleware, (req, res) => {
  // Implementation
});

app.get('/posts', (req, res) => {
  // Implementation
});

app.get('/posts/:id', (req, res) => {
  // Implementation  
});

// etc...
```

**Files that need endpoints:**
- sessionAuth.test.ts → `/auth/me`
- ownership.test.ts → various post/image endpoints
- posts.test.ts → POST/PUT/DELETE endpoints
- images.test.ts → image endpoints

### Option B: Use Full App

Replace `test-app.ts` with full `src/index.ts` app:

```typescript
// In test files, change:
import { app } from './test-app';

// To:
import { app } from '../src/index';
```

**Pros:** All endpoints available  
**Cons:** Heavier, more dependencies

---

## 3. Misc Fixes

### Common Patterns:

#### Pattern 1: Schema Field Changes
```typescript
// If test fails with "property doesn't exist":
// 1. Check actual database schema
// 2. Check Prisma schema matches
// 3. Update test to use correct field name
```

#### Pattern 2: Missing Includes
```typescript
// If test expects related data:
const result = await prisma.usuario.findMany({
  include: {
    usuario_nomes: true,  // Add includes
    sessoes: true
  }
});
```

#### Pattern 3: UUID vs Number
```typescript
// Always use string for IDs:
const userId: string = 'uuid-here';  // ✅
const userId: number = 123;           // ❌
```

---

## 🔧 Quick Fixes by Error Type

### Error: "Property X does not exist"
→ Check Prisma schema, field may have been renamed/removed

### Error: "Type 'number' is not assignable to 'string'"  
→ Change to string (UUID)

### Error: "expected 401, got 501"
→ Endpoint not implemented in test-app.ts

### Error: "Cannot find name 'bcrypt'"
→ Import createUserWithPassword helper instead

### Error: "Property 'senha' does not exist on type Usuario"
→ Use usuario_password table:
```typescript
const user = await prisma.usuario.findUnique({
  where: { id },
  include: { password: true }
});
const hash = user.password.senha_hash;
```

---

## 📋 Checklist for Each Test File

When fixing a test file:

- [ ] Update imports (use helpers)
- [ ] Check all `prisma.usuario.create` → use `createUserWithPassword`
- [ ] Check field names match schema
- [ ] Check IDs are strings (UUIDs)
- [ ] Add type assertions for includes: `as any[]`
- [ ] Test compiles (no TypeScript errors)
- [ ] Test runs (may still fail, but runs)

---

## 🎓 Helper Functions Available

### For User Creation:
```typescript
import { createUserWithPassword } from './helpers/testHelpers';

const user = await createUserWithPassword({
  email: 'test@example.com',
  senha: 'password',
  email_validado: true
});
```

### For Password Updates:
```typescript
import { updateUserPassword } from './helpers/testHelpers';

await updateUserPassword(userId, 'newPassword');
```

### For Test Data:
```typescript
import { TestSetup } from './setup';

const testData = await TestSetup.seedTestData();
const user = testData.users[0];
```

---

## 📊 Test File Status

| File | Status | Priority | Time |
|------|--------|----------|------|
| activityLog.test.ts | ⚠️ Schema mismatch | HIGH | 3-4h |
| sessionAuth.test.ts | ⚠️ Missing endpoints | MEDIUM | 2-3h |
| ownership.test.ts | ⚠️ Missing endpoints | MEDIUM | 2-3h |
| posts.test.ts | ⚠️ Missing endpoints | LOW | 2h |
| images.test.ts | ⚠️ Missing endpoints | LOW | 2h |
| Others | ⚠️ Various | LOW | 1-2h each |

---

## 🚦 Testing Strategy

### Before Starting:
1. ✅ Read TEST_FIX_FINAL_SUMMARY.md
2. ✅ Understand schema changes (PRISMA_SCHEMA_SYNC_COMPLETE.md)
3. ✅ Review helper functions (testHelpers.ts)

### While Fixing:
1. Run single test file: `npm test -- filename.test.ts`
2. Fix one test at a time
3. Commit after each file is fixed
4. Document any new patterns found

### After Fixing:
1. Run full test suite: `npm test`
2. Update progress in TEST_FIX_FINAL_SUMMARY.md
3. Document any issues for next person

---

**Remember:** The UUID migration is complete. These are just test maintenance issues from schema evolution over time.
