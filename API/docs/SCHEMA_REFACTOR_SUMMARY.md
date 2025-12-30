# Database Schema Refactoring Summary

## Changes Made

### 1. Modified `sessao` Table
**Removed Fields:**
- ❌ `device_type`
- ❌ `device_platform`
- ❌ `device_name`
- ❌ `browser_name`

**Kept Fields:**
- ✅ `id` (TEXT, Primary Key)
- ✅ `usuario_id` (INTEGER, FK to usuario)
- ✅ `token` (VARCHAR(255), UNIQUE)
- ✅ `expires_at` (TIMESTAMP)
- ✅ `created_at` (TIMESTAMP)
- ✅ `last_used_at` (TIMESTAMP)
- ✅ `marked_for_deletion` (BOOLEAN)

### 2. Created `sessao_detail` Table
**Purpose:** Detailed session tracking with device and location information

**Fields:**
- `id` (BIGSERIAL, Primary Key)
- `sessao_id` (TEXT, FK to sessao)
- `usuario_id` (INTEGER, FK to usuario)
- `ip_country` (VARCHAR(100))
- `ip_region` (VARCHAR(100))
- `ip_city` (VARCHAR(100))
- `device_type` (VARCHAR(100))
- `browser_family` (VARCHAR(100))
- `operating_system` (VARCHAR(100))
- `login_time` (TIMESTAMP, default NOW)
- `logout_time` (TIMESTAMP, nullable)
- `last_activity_time` (TIMESTAMP, nullable)
- `session_duration_seconds` (INTEGER, nullable)

**Indexes:**
- `idx_sessao_detail_sessao_id`
- `idx_sessao_detail_usuario_id`
- `idx_sessao_detail_login_time`

### 3. Created `user_activity_log` Table
**Purpose:** Granular activity tracking for audit and compliance

**Fields:**
- `id` (BIGSERIAL, Primary Key)
- `sessao_detail_id` (BIGINT, FK to sessao_detail, nullable)
- `usuario_id` (INTEGER, FK to usuario)
- `timestamp` (TIMESTAMP, default NOW)
- `action_type` (VARCHAR(100)) - LOGIN, LOGOUT, CREATE, READ, UPDATE, DELETE
- `resource_type` (VARCHAR(100)) - post, usuario, imagem, cep, etc.
- `resource_id` (INTEGER, nullable)
- `description` (TEXT, nullable)
- `url_path` (VARCHAR(500), nullable)
- `http_method` (VARCHAR(10)) - GET, POST, PUT, DELETE
- `status_code` (INTEGER, nullable)

**Indexes:**
- `idx_activity_log_sessao_detail_id`
- `idx_activity_log_usuario_id`
- `idx_activity_log_timestamp`
- `idx_activity_log_action_type`
- `idx_activity_log_resource` (composite: resource_type, resource_id)

---

## Files Modified

### Database Schema Files
1. ✅ `banco_de_dados/criacao_das_tabelas.sql`
   - Updated `sessao` table definition
   - Added `sessao_detail` table
   - Added `user_activity_log` table

2. ✅ `banco_de_dados/tabelas_para_diagramas.sql`
   - Updated `sessao` table DBML
   - Added `sessao_detail` table DBML
   - Added `user_activity_log` table DBML
   - Added foreign key relationships

3. ✅ `prisma/schema.prisma`
   - Updated `Sessao` model (removed device fields)
   - Added `SessaoDetail` model
   - Added `UserActivityLog` model
   - Updated `Usuario` model with new relations

### Migration Files
4. ✅ `migrations/refactor_session_tracking.sql`
   - Creates new tables
   - Drops device columns from sessao
   - Adds indexes

### Documentation
5. ✅ `docs/SESSION_DETAIL_ACTIVITY_LOG.md`
   - Complete documentation of new system
   - Use cases and examples
   - Migration guide
   - Performance considerations

6. ✅ Prisma Client Generated
   - New types available in code

---

## Breaking Changes

### Code That Will Break

#### 1. SessionService (src/services/sessionService.ts)
**Before:**
```typescript
await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: sessionToken,
    device_type: deviceInfo?.deviceType || null,
    device_platform: deviceInfo?.devicePlatform || null,
    device_name: deviceInfo?.deviceName || null,
    browser_name: deviceInfo?.browserName || null
  }
});
```

**After:**
```typescript
// Create session (no device fields)
await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: sessionToken,
    expires_at: expiresAt,
    created_at: now,
    last_used_at: now
  }
});

// Optionally create session detail
await prisma.sessaoDetail.create({
  data: {
    sessao_id: session.id,
    usuario_id: userId,
    device_type: deviceInfo?.deviceType,
    browser_family: deviceInfo?.browserFamily,
    operating_system: deviceInfo?.operatingSystem
  }
});
```

#### 2. Tests
All tests that check for device fields on `sessao` will fail:
- `tests/sessionService.test.ts` - ❌ 15 tests checking device fields
- `tests/auth.test.ts` - ❌ Test "should capture device information during login"
- `tests/setup.ts` - ❌ `createTestSession()` helper

---

## Test Failures

### Current Status
```
Test Suites: 7 failed, 4 passed, 11 total
Tests:       67 failed, 1 skipped, 67 passed, 135 total
```

### Failed Test Suites
1. ❌ `auth.test.ts` - Device tracking test
2. ❌ `error-handling.test.ts` - Unknown reason
3. ❌ `posts.test.ts` - Unknown reason
4. ❌ `users.test.ts` - Unknown reason
5. ❌ `sessionService.test.ts` - All device field tests
6. ❌ `images.test.ts` - Unknown reason  
7. ❌ `posts-basic.test.ts` - Unknown reason

---

## Required Code Updates

### 1. Update SessionService
File: `src/services/sessionService.ts`

**Remove:**
- All references to `device_type`, `device_platform`, `device_name`, `browser_name`

**Keep:**
- Session creation without device fields
- Session validation
- Session deletion

**New (Optional):**
- Create separate service for `sessao_detail` management

### 2. Update Device Info Utility
File: `src/utils/deviceInfo.ts`

**Current:**
- Returns `DeviceInfo` with `deviceType`, `devicePlatform`, `deviceName`, `browserName`, `browserFamily`

**Needed for new system:**
- Keep `browserFamily` (used in `sessao_detail`)
- Add `operatingSystem` extraction
- Remove `devicePlatform` and `deviceName` (or map to `operating_system`)

### 3. Update Tests

#### tests/setup.ts
```typescript
// OLD
export async function createTestSession(userId: number, token: string) {
  return await prisma.sessao.create({
    data: {
      usuario_id: userId,
      token,
      device_type: 'desktop',      // ❌ Remove
      device_platform: 'Linux',     // ❌ Remove
      browser_name: 'Chrome',       // ❌ Remove
      device_name: 'Test Device',   // ❌ Remove
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });
}

// NEW
export async function createTestSession(userId: number, token: string) {
  return await prisma.sessao.create({
    data: {
      usuario_id: userId,
      token,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      created_at: new Date(),
      last_used_at: new Date()
    }
  });
}
```

#### tests/sessionService.test.ts
- Remove all device field assertions
- Or update to create/check `sessao_detail` records instead

#### tests/auth.test.ts
```typescript
// OLD TEST
it('should capture device information during login', async () => {
  // ...
  const session = await prisma.sessao.findUnique({
    where: { token: response.body.sessionToken }
  });
  
  expect(session?.device_type).toBe('mobile');        // ❌ Remove
  expect(session?.device_platform).toBe('iOS');       // ❌ Remove
  expect(session?.browser_name).toBe('Safari');       // ❌ Remove
  expect(session?.device_name).toContain('iPhone');   // ❌ Remove
});

// NEW TEST (optional)
it('should create session detail with device information', async () => {
  // ...
  const sessionDetail = await prisma.sessaoDetail.findFirst({
    where: { sessao_id: session.id }
  });
  
  expect(sessionDetail?.device_type).toBe('mobile');
  expect(sessionDetail?.browser_family).toBe('WebKit');
  expect(sessionDetail?.operating_system).toBe('iOS');
});
```

---

## Migration Steps

### For Development
```bash
# 1. Run the migration
psql -U your_user -d your_database -f migrations/refactor_session_tracking.sql

# 2. Generate Prisma client (already done)
npx prisma generate

# 3. Update code
# - Remove device fields from SessionService
# - Update tests

# 4. Run tests
npm test
```

### For Production
```bash
# 1. Backup database
pg_dump -U your_user your_database > backup_before_session_refactor.sql

# 2. Run migration during maintenance window
psql -U your_user -d your_database -f migrations/refactor_session_tracking.sql

# 3. Deploy updated code
# - Ensure SessionService doesn't reference device fields
# - Deploy new services for sessao_detail if implemented

# 4. Verify
# - Check existing sessions still work
# - Monitor logs for errors
```

---

## Rollback Plan

If issues occur:

```sql
-- Add columns back to sessao table
ALTER TABLE sessao ADD COLUMN device_type VARCHAR(100);
ALTER TABLE sessao ADD COLUMN device_platform VARCHAR(100);
ALTER TABLE sessao ADD COLUMN device_name VARCHAR(255);
ALTER TABLE sessao ADD COLUMN browser_name VARCHAR(100);

-- Drop new tables
DROP TABLE IF EXISTS user_activity_log CASCADE;
DROP TABLE IF EXISTS sessao_detail CASCADE;

-- Restore from backup if needed
psql -U your_user -d your_database < backup_before_session_refactor.sql
```

---

## Next Steps

1. **Update SessionService** - Remove device field references
2. **Create SessionDetailService** (Optional) - For detailed tracking
3. **Update Tests** - Fix all failing tests
4. **Create Activity Logger Middleware** (Optional) - Auto-log actions
5. **Test Migration** - On development database
6. **Document API Changes** - If any endpoints change
7. **Plan Production Deployment** - Schedule maintenance window

---

## Benefits of This Refactoring

✅ **Performance** - Lighter `sessao` table for faster auth  
✅ **Flexibility** - Optional detailed tracking when needed  
✅ **Scalability** - Activity logs can be partitioned/archived  
✅ **Security** - Better audit trail with `user_activity_log`  
✅ **Compliance** - GDPR-friendly data structure  
✅ **Analytics** - Rich data for user behavior analysis

---

## Questions to Decide

1. **Should we migrate existing session device data?**
   - Current: No migration in the SQL
   - Option: Add data migration query

2. **Should SessionService create sessao_detail automatically?**
   - Option A: Always create detail (comprehensive tracking)
   - Option B: Only create when needed (lightweight)
   - **Recommendation**: Option B

3. **Should we implement activity logging immediately?**
   - Current: Tables created but no middleware
   - Option: Add activity logger middleware
   - **Recommendation**: Add in next iteration

4. **How long to keep activity logs?**
   - **Recommendation**: 1 year, then archive to cold storage

---

## Related Documentation
- `docs/SESSION_DETAIL_ACTIVITY_LOG.md` - Complete guide
- `docs/DEVICE_INFO.md` - Device detection utility
- `migrations/refactor_session_tracking.sql` - Migration script
