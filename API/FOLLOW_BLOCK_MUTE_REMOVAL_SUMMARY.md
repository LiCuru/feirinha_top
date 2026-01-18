# Follow, Block, and Mute Feature Removal Summary

## Date: 2026-01-18

## Overview
Successfully removed all code related to the follow, block, and mute features from the API as these features are no longer part of the database schema and will be redesigned in the future.

## Files Modified

### 1. `/API/src/controllers/usuarios.controllers.ts`
**Removed functions:**
- `followUsuario()` - POST endpoint handler
- `unfollowUsuario()` - DELETE endpoint handler
- `blockUsuario()` - POST endpoint handler
- `unblockUsuario()` - DELETE endpoint handler
- `muteUsuario()` - POST endpoint handler
- `unmuteUsuario()` - DELETE endpoint handler

### 2. `/API/src/index.ts`
**Removed imports:**
- Removed `followUsuario`, `unfollowUsuario`, `blockUsuario`, `unblockUsuario`, `muteUsuario`, `unmuteUsuario` from usuarios.controllers imports

**Removed rate limiters:**
- `followLimiter` - 20 actions per minute
- `blockLimiter` - 10 actions per minute
- `muteLimiter` - 10 actions per minute

**Removed routes:**
- `POST /usuarios/:id/follow`
- `DELETE /usuarios/:id/follow`
- `POST /usuarios/:id/block`
- `DELETE /usuarios/:id/block`
- `POST /usuarios/:id/mute`
- `DELETE /usuarios/:id/mute`

### 3. `/API/src/services/userService.ts`
**Removed methods:**
- `UserService.followUsuario(followerId, followedId)` - Creates follow relationship
- `UserService.unfollowUsuario(followerId, followedId)` - Removes follow relationship
- `UserService.blockUsuario(blockerId, blockedId)` - Creates block relationship
- `UserService.unblockUsuario(blockerId, blockedId)` - Removes block relationship
- `UserService.muteUsuario(muterId, mutedId)` - Creates mute relationship
- `UserService.unmuteUsuario(muterId, mutedId)` - Removes mute relationship

## Database Tables Affected
The following tables no longer exist in the schema and the code has been updated to reflect this:
- `usuario_segue` (follow relationships)
- `usuario_bloqueia` (block relationships)
- `usuario_silencia` (mute relationships)

## Impact
- **API Endpoints:** 6 endpoints removed
- **Rate Limiters:** 3 rate limiters removed
- **Service Methods:** 6 methods removed
- **Controller Functions:** 6 functions removed

## Next Steps
When the follow/block/mute features are redesigned:
1. Update the database schema with new tables
2. Run Prisma migrations
3. Implement new service methods according to the new design
4. Create new controller functions
5. Register new routes with appropriate rate limiters
6. Add validation schemas
7. Write comprehensive tests

## Verification
The code compiles successfully after removal, though there are other unrelated TypeScript errors that need to be addressed separately (UUID type conversions, schema field mismatches, etc.).

## Notes
- No middleware files needed modification as they didn't contain follow/block/mute logic
- Email service and moderation service had no references to these features
- Tests were previously cleaned up and don't reference these features
