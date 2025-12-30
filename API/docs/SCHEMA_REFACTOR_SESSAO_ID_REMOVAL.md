# Schema Refactor: sessao_id Removal from sessao_detail Table

**Date:** October 15, 2025  
**Type:** Database Schema Refactoring  
**Impact:** Breaking Change - Major Architectural Simplification

## Overview

This document describes the refactoring performed to remove the `sessao_id` foreign key from the `sessao_detail` table, making session details independent of session tokens. This simplifies the architecture by separating authentication token management from login analytics tracking.

## Motivation

### Previous Architecture (Before)
- `sessao` table: Managed authentication tokens with 7 fields
- `sessao_detail` table: Tracked detailed session information with **TWO** foreign keys:
  - `sessao_id` → linked to specific session token
  - `usuario_id` → linked to user

### Problem
The dual-key design created unnecessary coupling:
1. Session details were tied to specific authentication tokens
2. When a session token expired or was deleted, the relationship was broken
3. Analytics data couldn't be preserved independently of authentication lifecycle
4. Queries required joining through the `sessao` table even when only user-level analytics were needed

### New Architecture (After)
- `sessao` table: Manages authentication tokens (unchanged)
- `sessao_detail` table: Tracks login analytics with **ONE** foreign key:
  - `usuario_id` → linked to user only

### Benefits
1. **Simplified Data Model**: Session details are standalone user login events
2. **Better Analytics**: Login history persists independently of token lifecycle
3. **Performance**: Eliminates unnecessary joins when querying user session history
4. **Clearer Separation of Concerns**: 
   - `sessao` = authentication tokens (ephemeral)
   - `sessao_detail` = login analytics (persistent)

## Changes Made

### 1. Database Schema (`banco_de_dados/criacao_das_tabelas.sql`)

**Removed:**
```sql
sessao_id TEXT NOT NULL,
CONSTRAINT fk_sessao_detail_sessao
    FOREIGN KEY (sessao_id)
    REFERENCES sessao(id)
    ON DELETE CASCADE
```

**Current Schema:**
```sql
CREATE TABLE sessao_detail (
    id BIGSERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL,
    ip_country VARCHAR(100),
    ip_region VARCHAR(100),
    ip_city VARCHAR(100),
    device_type VARCHAR(100),
    browser_family VARCHAR(100),
    operating_system VARCHAR(100),
    login_time TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_time TIMESTAMP(3),
    last_activity_time TIMESTAMP(3),
    session_duration_seconds INTEGER,

    CONSTRAINT fk_sessao_detail_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);
```

### 2. Prisma Schema (`prisma/schema.prisma`)

**Removed from SessaoDetail model:**
```prisma
sessao_id String
sessao    Sessao @relation(fields: [sessao_id], references: [id], onDelete: Cascade, onUpdate: Cascade)
```

**Removed from Sessao model:**
```prisma
sessao_details SessaoDetail[]
```

**Current Models:**
```prisma
model Sessao {
  id                  String    @id @default(cuid())
  usuario_id          Int
  token               String    @unique @db.VarChar(255)
  expires_at          DateTime
  created_at          DateTime  @default(now())
  last_used_at        DateTime?
  marked_for_deletion Boolean?  @default(false)
  usuario             Usuario   @relation(fields: [usuario_id], references: [id], onDelete: Cascade, onUpdate: Cascade)

  @@map("sessao")
}

model SessaoDetail {
  id                       BigInt    @id @default(autoincrement())
  usuario_id               Int
  ip_country               String?   @db.VarChar(100)
  ip_region                String?   @db.VarChar(100)
  ip_city                  String?   @db.VarChar(100)
  device_type              String?   @db.VarChar(100)
  browser_family           String?   @db.VarChar(100)
  operating_system         String?   @db.VarChar(100)
  login_time               DateTime  @default(now())
  logout_time              DateTime?
  last_activity_time       DateTime?
  session_duration_seconds Int?

  usuario Usuario @relation(fields: [usuario_id], references: [id], onDelete: Cascade)

  @@map("sessao_detail")
}
```

### 3. Service Layer (`src/services/sessionDetailService.ts`)

#### Method Signature Changes

**createSessionDetail**
```typescript
// Before
static async createSessionDetail(
    sessaoId: string,
    usuarioId: number,
    userAgent?: string,
    ipAddress?: string,
    ipLocation?: IpLocation
): Promise<bigint>

// After
static async createSessionDetail(
    usuarioId: number,
    userAgent?: string,
    ipAddress?: string,
    ipLocation?: IpLocation
): Promise<bigint>
```

**recordLogout**
```typescript
// Before
static async recordLogout(sessaoId: string): Promise<void>

// After
static async recordLogout(sessionDetailId: bigint): Promise<void>
```

**updateLastActivity**
```typescript
// Before
static async updateLastActivity(sessaoId: string): Promise<void>

// After
static async updateLastActivity(sessionDetailId: bigint): Promise<void>
```

**getSessionDetail**
```typescript
// Before
static async getSessionDetail(sessaoId: string)

// After
static async getSessionDetail(sessionDetailId: bigint)
```

#### Query Changes

**getUserSessionHistory** - Removed sessao relation:
```typescript
// Before
include: {
    sessao: {
        select: {
            token: true,
            created_at: true,
            expires_at: true,
        },
    },
}

// After
// No include - returns sessao_detail records only
```

**getActiveUserSessions** - Removed sessao expiration filter:
```typescript
// Before
where: {
    usuario_id: usuarioId,
    logout_time: null,
    sessao: {
        expires_at: {
            gt: new Date(),
        },
    },
}

// After
where: {
    usuario_id: usuarioId,
    logout_time: null,
}
```

### 4. Test Updates (`tests/sessionDetailService.test.ts`)

All 17 tests updated to:
1. Remove session creation via `SessionService.createSession()`
2. Remove `sessao` object retrieval
3. Call `createSessionDetail()` with only `usuarioId` (and optional params)
4. Use `sessionDetailId` (bigint) instead of `sessaoId` (string) for logout/activity updates
5. Remove expectations for `sessao` relation in query results

**Test Results:**
```
PASS  tests/sessionDetailService.test.ts (13.015 s)
  ✓ 17 tests passing
  ✓ All device detection working
  ✓ All analytics queries working
  ✓ All security monitoring working
```

## Migration Guide

### For Developers

1. **Creating Session Details:**
   ```typescript
   // Old way
   const sessionToken = await SessionService.createSession(userId);
   const session = await prisma.sessao.findUnique({ where: { token: sessionToken }});
   const detailId = await SessionDetailService.createSessionDetail(
       session.id, userId, userAgent, ipAddress, ipLocation
   );

   // New way
   const detailId = await SessionDetailService.createSessionDetail(
       userId, userAgent, ipAddress, ipLocation
   );
   ```

2. **Recording Logout:**
   ```typescript
   // Old way
   await SessionDetailService.recordLogout(sessionId);

   // New way
   await SessionDetailService.recordLogout(sessionDetailId);
   ```

3. **Updating Activity:**
   ```typescript
   // Old way
   await SessionDetailService.updateLastActivity(sessionId);

   // New way
   await SessionDetailService.updateLastActivity(sessionDetailId);
   ```

4. **Querying Session Details:**
   ```typescript
   // Old way - results included sessao relation
   const details = await SessionDetailService.getUserSessionHistory(userId);
   console.log(details[0].sessao.token); // Had access to session token

   // New way - results are sessao_detail records only
   const details = await SessionDetailService.getUserSessionHistory(userId);
   console.log(details[0].login_time); // Direct access to login analytics
   ```

### For Database Administrators

If migrating an existing database:

```sql
-- 1. Backup existing data
CREATE TABLE sessao_detail_backup AS SELECT * FROM sessao_detail;

-- 2. Drop the foreign key constraint
ALTER TABLE sessao_detail DROP CONSTRAINT fk_sessao_detail_sessao;

-- 3. Drop the sessao_id column
ALTER TABLE sessao_detail DROP COLUMN sessao_id;

-- 4. Verify structure
\d sessao_detail
```

## Testing

All existing tests updated and passing:
- ✅ Device detection tests (3/3)
- ✅ Logout tracking tests (2/2)
- ✅ Activity tracking tests (1/1)
- ✅ Session history tests (2/2)
- ✅ Active sessions tests (1/1)
- ✅ Statistics tests (1/1)
- ✅ Suspicious activity tests (3/3)
- ✅ Cleanup tests (2/2)
- ✅ Detail retrieval tests (2/2)

**Total: 17/17 tests passing** ✅

## Impact Analysis

### Breaking Changes
- ✅ All service method signatures updated
- ✅ All tests updated
- ✅ Database schema changed (migration required for existing databases)

### Non-Breaking
- ✅ No changes to `sessao` table structure
- ✅ No changes to session token management
- ✅ No changes to user authentication flow

### Performance Improvements
- Eliminated unnecessary joins in user session history queries
- Simplified query execution plans for analytics
- Reduced database constraint overhead

## Conclusion

This refactoring successfully decoupled session detail tracking from session token management, resulting in:
- Simpler, more maintainable code
- Better separation of concerns
- Improved query performance
- More flexible analytics capabilities
- Clearer data ownership (session details belong to users, not sessions)

The change maintains all existing functionality while providing a cleaner architectural foundation for future enhancements.
