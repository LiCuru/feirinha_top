# UUID Migration Status

## Completed ✅

### 1. Database Schema
- ✅ Prisma schema synced with SQL (`criacao_das_tabelas.sql`)
- ✅ All ID fields are UUID strings
- ✅ Removed `post_preco_produtor` table
- ✅ Renamed `post_preco_final` to `post_preco`
- ✅ Renamed `cep` to `endereco`
- ✅ Password moved to separate `usuario_password` table

### 2. Middleware
- ✅ `sessionAuth.ts` - Updated to use UUID strings
- ✅ `requireAdmin.ts` - Updated user ID type to string
- ✅ `requireDeviceFingerprint.ts` - Updated user ID type to string
- ✅ `checkPostTemporalApproval.ts` - Updated ID types

### 3. Services (Partially Updated)
- ✅ `userService.ts` - Updated method signatures and logic
- ✅ `sessionServiceSecure.ts` - Updated to use UUID strings
- ✅ `postService.ts` - Partially updated (needs more work)
- ✅ `imageService.ts` - Partially updated

### 4. Controllers (Partially Updated)
- ✅ `auth.controllers.ts` - Updated to work with new middleware
- ✅ `usuarios.controllers.ts` - Updated to work with new middleware
- ✅ `postTemporal.controllers.ts` - Updated to work with new middleware

### 5. Test Infrastructure
- ✅ `testUUIDs.ts` helper created for consistent test UUIDs
- ✅ `test-app.ts` exists (minimal version for image tests)
- ✅ `setup.ts` already uses UUIDs correctly via Prisma

## In Progress 🚧

### Services Needing UUID Updates
The following services still have `number` types that need to be changed to `string`:

#### postService.ts
- Methods with `usuario_id: number` → should be `string`
- Methods with `post_id: number` → should be `string`
- Specific methods needing updates:
  - `getUserById()`
  - `getPostById()`
  - `getAllPosts()`
  - `getPostsForApproval()`
  - `approvePost()`
  - `rejectPost()`
  - `hidePost()`
  - `deletePost()`

#### imageService.ts
- Methods with `userId: number` → should be `string`
- Methods with `imageId: number` → should be `string`
- Specific methods needing updates:
  - `uploadImage()`
  - `getImageById()`
  - `getImagesByUser()`
  - `approveImage()`
  - `disapproveImage()`
  - `deleteImage()`

#### activityLogService.ts
- Methods with `usuario_id: number` → should be `string`
- Update all log methods to use UUID strings

#### blockService.ts
- Methods with `blocker_id: number` → should be `string`
- Methods with `blocked_id: number` → should be `string`

#### reportService.ts
- Methods with `reporter_id: number` → should be `string`
- Methods with `reported_id: number` → should be `string`

### Controllers Needing Updates
All controllers that call the services above need to be updated:
- `posts.controllers.ts`
- `images.controllers.ts`
- `blocks.controllers.ts`
- `reports.controllers.ts`
- Any other controllers using numeric IDs

## Not Started ⏸️

### Tests Needing UUID Updates
Most test files still use numeric IDs and need to be updated:
- `auth.test.ts` ⚠️ (imports test-app but likely works)
- `users.test.ts` ⚠️
- `posts.test.ts` ⚠️
- `posts-basic.test.ts`
- `images.test.ts`
- `ownership.test.ts`
- `ownership-enhanced.test.ts`
- `postTemporal.test.ts`
- `contentModeration.test.ts`
- `imageModeration.test.ts` (might already work)
- All security/session tests
- All other tests in `/tests/` directory

### Routes
- Need to verify all route parameters accept UUIDs
- Express `req.params.id` will be strings (good)
- Need to validate UUID format where needed

## Migration Strategy

### Correct Order:
1. ✅ Database Schema (Prisma)
2. ✅ Middleware (session validation, auth)
3. 🚧 Services (data layer)
4. ⏸️ Controllers (API layer)
5. ⏸️ Routes (if needed)
6. ⏸️ Tests

### Next Steps:
1. **Complete Service Updates** (HIGH PRIORITY)
   - Update all remaining service methods to use `string` for IDs
   - Remove any `parseInt()` calls
   - Add UUID validation where needed

2. **Update Controllers** (HIGH PRIORITY)
   - Update controllers to match service signatures
   - Ensure proper UUID validation

3. **Update Tests** (MEDIUM PRIORITY)
   - Use `testUUIDs.ts` helper for consistent test data
   - Update all test assertions to expect UUID strings
   - Update mock data to use UUIDs

4. **Run Integration Tests** (VERIFICATION)
   - Run full test suite
   - Fix any remaining issues
   - Verify all endpoints work with UUIDs

## Common Patterns to Fix

### Before:
```typescript
async getUserById(id: number): Promise<User | null> {
  return prisma.user.findUnique({
    where: { id: id }
  });
}
```

### After:
```typescript
async getUserById(id: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: { id: id }
  });
}
```

### In Controllers:
```typescript
// Before
const userId = parseInt(req.params.id);

// After
const userId = req.params.id; // Already a string
```

### In Tests:
```typescript
// Before
const testUserId = 1;

// After
import { TEST_UUIDS } from './testUUIDs';
const testUserId = TEST_UUIDS.USER_1;
```

## Known Issues

1. **hasPrecoFinal/hasPrecoProdutor** → Should just be `hasPreco`
2. **CEP table** → Renamed to `endereco`
3. **Password storage** → Moved to separate table `usuario_password`
4. **Soft deletes** → May need `deleted_at` fields
5. **Test-app.ts** → Minimal version exists, tests might need full version

## Validation Needed

After completing service/controller updates, verify:
- [ ] All Prisma queries use correct field names
- [ ] No `parseInt()` calls on UUIDs remain
- [ ] UUID validation added where needed
- [ ] All foreign key references use correct types
- [ ] Tests pass with UUID data
- [ ] API endpoints accept and return UUIDs correctly
