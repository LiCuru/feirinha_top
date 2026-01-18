# Service Errors Summary
Generated: 2026-01-18

## Test Results Overview
- **Test Suites**: 22 failed, 4 passed, 26 total
- **Tests**: 177 failed, 75 passed, 252 total
- **Time**: 91.122 s

## Critical Issues by Category

### 1. UUID Type Mismatches (HIGH PRIORITY)
**Impact**: ~80+ test failures
**Root Cause**: Services and tests using `number` instead of `string` for IDs

#### Affected Services:
- `imageService.ts` - Using number for image IDs
- `postService.ts` - Using number for post IDs  
- `activityLogService.ts` - Using number for user/entity IDs
- `groupService.ts` - Using number for group IDs
- `produtoService.ts` - Using number for product IDs

#### Affected Test Files:
- `tests/imageModeration.test.ts` - All image/post ID variables are `number`
- `tests/activityLog.test.ts` - User/entity IDs are `number`
- `tests/users.test.ts` - User IDs are `number`
- `tests/posts.test.ts` - Post IDs are `number`
- `tests/groups.test.ts` - Group IDs are `number`

#### Example Errors:
```
Type 'number' is not assignable to type 'string'
Type 'number' is not assignable to type 'string | UuidFilter<"Imagem"> | undefined'
```

### 2. Password Schema Migration (HIGH PRIORITY)
**Impact**: ~40+ test failures
**Root Cause**: Password moved from `usuario.senha` to separate `usuario_password` table

#### Issues:
- Tests still checking `usuario.senha` field
- Services need to query `usuario_password` table
- Password history logic needs updating
- Auth middleware needs password table joins

#### Affected Files:
- `src/services/userService.ts` - Password CRUD operations
- `src/controllers/auth.controllers.ts` - Login/register logic
- `tests/auth.test.ts` - Password validation tests
- `tests/users.test.ts` - User creation with password

### 3. Missing/Incorrect Route Handlers (MEDIUM PRIORITY)
**Impact**: ~30+ test failures
**Root Cause**: Routes returning 501 "Not Implemented" or missing entirely

#### Missing Implementations:
- `/auth/me` - Returns 501 instead of user data
- `/auth/validate` - Token validation endpoint
- Session token validation in middleware
- Password reset flow endpoints

#### Affected Tests:
- `tests/sessionAuth.test.ts` - All authentication tests
- `tests/auth.test.ts` - Token validation tests

### 4. Soft Delete Implementation (MEDIUM PRIORITY)
**Impact**: ~20+ test failures
**Root Cause**: Inconsistent soft delete field usage

#### Issues:
- Some models use `deleted_at`, others use `excluido_em`
- Services not filtering soft-deleted records
- Tests expecting soft-deleted records to be hidden

#### Affected Models:
- `usuario` - Uses `excluido_em`
- `post` - Uses `excluido_em`
- `grupo` - Uses `excluido_em`
- `produto` - Uses `excluido_em`

### 5. Obsolete Code References (LOW PRIORITY)
**Impact**: ~5 test failures
**Root Cause**: Tests referencing removed features

#### Removed Features Still Referenced:
- Follow/mute functionality (removed from schema)
- `post_preco_produtor` table (consolidated into `post_preco`)
- `cep` table (renamed to `endereco`)

## Service-Specific Error Breakdown

### imageService.ts
**Errors**: 40+ occurrences
- `getImageById(id: number)` → Should be `id: string`
- `deleteImage(id: number)` → Should be `id: string`
- `getPostImages(postId: number)` → Should be `postId: string`
- Return types specify `{ id: number }` → Should be `{ id: string }`

### postService.ts
**Errors**: 50+ occurrences
- `createPost(usuarioId: number, ...)` → Should be `usuarioId: string`
- `getPostById(id: number)` → Should be `id: string`
- `updatePost(id: number, ...)` → Should be `id: string`
- `deletePost(id: number, usuarioId: number)` → Both should be `string`
- Price logic still references `post_preco_produtor`

### userService.ts
**Errors**: 30+ occurrences
- `getUserById(id: number)` → Should be `id: string`
- `updateUser(id: number, ...)` → Should be `id: string`
- Password operations don't use `usuario_password` table
- Soft delete uses wrong field name

### activityLogService.ts
**Errors**: 25+ occurrences
- `logActivity(usuarioId: number, ...)` → Should be `usuarioId: string`
- `entityId: number | null` → Should be `string | null`
- `getActivityLog(usuarioId: number)` → Should be `usuarioId: string`

### groupService.ts
**Errors**: 20+ occurrences
- `createGroup(creatorId: number, ...)` → Should be `creatorId: string`
- `getGroupById(id: number)` → Should be `id: string`
- `addMember(groupId: number, userId: number)` → Both should be `string`

### produtoService.ts
**Errors**: 15+ occurrences
- `createProduto(data: { grupo_id: number, ... })` → Should be `grupo_id: string`
- `getProdutoById(id: number)` → Should be `id: string`

## Fix Priority Order

### Phase 1: Foundation (1-2 days)
1. Update all service method signatures to use `string` for IDs
2. Update all service implementations to work with UUID strings
3. Update all TypeScript interfaces/types for UUID support

### Phase 2: Password Migration (1 day)
1. Update `userService.ts` to use `usuario_password` table
2. Update auth controllers for password table
3. Update password-related tests

### Phase 3: Route Implementation (1 day)
1. Implement missing `/auth/me` endpoint
2. Fix session token validation
3. Add missing authentication routes

### Phase 4: Soft Delete (0.5 day)
1. Standardize soft delete field usage
2. Add soft delete filters to all queries
3. Update tests for soft delete behavior

### Phase 5: Cleanup (0.5 day)
1. Remove obsolete follow/mute test code
2. Update references to renamed tables
3. Clean up deprecated code

## Estimated Total Effort
- **High Priority**: 3 days
- **Medium Priority**: 1.5 days
- **Low Priority**: 0.5 days
- **Total**: 5 days (40 hours)

## Quick Win Opportunities
1. Global find/replace `number` → `string` for ID types (saves 50% of UUID errors)
2. Remove all follow/mute test code (eliminates 5+ failures immediately)
3. Standardize on `excluido_em` for soft deletes (fixes 20+ query issues)
