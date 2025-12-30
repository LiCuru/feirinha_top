# Prisma Schema Update - Adaptive IP Binding

**Date:** November 15, 2025  
**Status:** ✅ COMPLETED  
**Prisma Client:** ✅ REGENERATED

---

## Summary

Successfully updated Prisma schema to support **Adaptive IP Binding** and regenerated the Prisma Client. The application now has TypeScript types for all new IP tracking fields.

---

## Changes Made

### 1. Updated `Sessao` Model

Added 4 new fields for adaptive IP binding:

```prisma
model Sessao {
  id                  String    @id @default(cuid())
  usuario_id          Int
  token               String    @unique @db.VarChar(255)
  expires_at          DateTime
  created_at          DateTime  @default(now())
  last_used_at        DateTime?
  two_factor_verified Boolean?  @default(false)
  two_factor_method   String?   @db.VarChar(20)
  
  // NEW: Adaptive IP Binding fields
  ip_address          String?   @db.VarChar(45)      // Current session IP
  ip_change_count     Int       @default(0)          // Track IP changes
  last_ip_change_at   DateTime?                      // Last change timestamp
  trusted_device      Boolean   @default(false)      // Trust flag

  usuario Usuario @relation(fields: [usuario_id], references: [id])
  
  // NEW: Performance indexes
  @@index([ip_address])
  @@index([usuario_id, trusted_device])
  @@index([usuario_id, ip_change_count])
  @@map("sessao")
}
```

### 2. Updated `SessaoDetail` Model

Added IP address and hash fields:

```prisma
model SessaoDetail {
  id                       BigInt    @id @default(autoincrement())
  usuario_id               Int
  ip_address               String?   @db.VarChar(45)     // NEW: Plain IP
  ip_address_hash          String?   @db.VarChar(255)    // NEW: Argon2id hash
  ip_country               String?   @db.VarChar(100)
  ip_region                String?   @db.VarChar(100)
  ip_city                  String?   @db.VarChar(100)
  // ... other fields
  
  // NEW: Performance indexes
  @@index([ip_address_hash])
  @@index([usuario_id, ip_address_hash])
  @@index([ip_address])
  @@map("sessao_detail")
}
```

---

## TypeScript Types Generated

The Prisma Client now includes types for all new fields:

```typescript
// Sessao type
type Sessao = {
  id: string;
  usuario_id: number;
  token: string;
  expires_at: Date;
  created_at: Date;
  last_used_at: Date | null;
  two_factor_verified: boolean | null;
  two_factor_method: string | null;
  
  // NEW fields
  ip_address: string | null;
  ip_change_count: number;
  last_ip_change_at: Date | null;
  trusted_device: boolean;
};

// SessaoDetail type
type SessaoDetail = {
  id: bigint;
  usuario_id: number;
  ip_address: string | null;          // NEW
  ip_address_hash: string | null;     // NEW
  ip_country: string | null;
  ip_region: string | null;
  ip_city: string | null;
  // ... other fields
};
```

---

## Usage Examples

### 1. Create Session with IP

```typescript
import { prisma } from './prismaClient';

// On login
const session = await prisma.sessao.create({
  data: {
    id: cuid(),
    usuario_id: userId,
    token: hashedToken,
    expires_at: expiresAt,
    ip_address: req.ip,              // NEW: Store initial IP
    ip_change_count: 0,              // NEW: Initialize counter
    trusted_device: false            // NEW: Not trusted yet
  }
});
```

### 2. Check IP Change

```typescript
// On each request
const session = await prisma.sessao.findUnique({
  where: { id: sessionId }
});

if (session && session.ip_address !== currentIP) {
  console.log('IP changed!', {
    old: session.ip_address,
    new: currentIP,
    changeCount: session.ip_change_count
  });
}
```

### 3. Update Session IP (Adaptive)

```typescript
// Update to new IP
await prisma.sessao.update({
  where: { id: sessionId },
  data: {
    ip_address: currentIP,
    ip_change_count: { increment: 1 },
    last_ip_change_at: new Date()
  }
});
```

### 4. Trust Device

```typescript
// User clicks "Trust this device"
await prisma.sessao.update({
  where: { id: sessionId },
  data: {
    trusted_device: true
  }
});
```

### 5. Query Trusted Sessions

```typescript
// Get all trusted sessions for a user
const trustedSessions = await prisma.sessao.findMany({
  where: {
    usuario_id: userId,
    trusted_device: true,
    expires_at: { gt: new Date() }
  }
});
```

### 6. Detect Anomalies

```typescript
// Find sessions with high IP change count
const suspiciousSessions = await prisma.sessao.findMany({
  where: {
    usuario_id: userId,
    ip_change_count: { gt: 10 }
  },
  orderBy: {
    ip_change_count: 'desc'
  }
});
```

### 7. Store IP Hash in SessaoDetail

```typescript
import argon2 from 'argon2';

// Hash IP before storing
const ipHash = await argon2.hash(ipAddress, {
  type: argon2.argon2id,
  memoryCost: 32768,
  timeCost: 2,
  parallelism: 2
});

await prisma.sessaoDetail.create({
  data: {
    usuario_id: userId,
    ip_address: ipAddress,        // Plain IP for GeoIP
    ip_address_hash: ipHash,      // Hashed for comparison
    ip_country: 'BR',
    browser_family: 'Chrome',
    // ... other fields
  }
});
```

### 8. Compare IP Hash

```typescript
// Verify IP without exposing plain IP in logs
const sessionDetail = await prisma.sessaoDetail.findFirst({
  where: { usuario_id: userId },
  orderBy: { login_time: 'desc' }
});

if (sessionDetail?.ip_address_hash) {
  const matches = await argon2.verify(
    sessionDetail.ip_address_hash,
    currentIP
  );
  
  if (!matches) {
    console.log('IP mismatch detected!');
  }
}
```

---

## Index Performance

The new indexes improve query performance:

```typescript
// Fast IP lookup (uses idx_sessao_ip_address)
const sessions = await prisma.sessao.findMany({
  where: {
    ip_address: currentIP
  }
});

// Fast trusted device query (uses idx_sessao_trusted_device)
const trustedSessions = await prisma.sessao.findMany({
  where: {
    usuario_id: userId,
    trusted_device: true
  }
});

// Fast anomaly detection (uses idx_sessao_ip_change)
const suspiciousSessions = await prisma.sessao.findMany({
  where: {
    usuario_id: userId,
    ip_change_count: { gte: 5 }
  }
});
```

---

## Migration Status

| Component | Status |
|-----------|--------|
| Database schema (SQL) | ✅ Updated |
| Diagram schema | ✅ Updated |
| Prisma schema | ✅ Updated |
| Prisma Client | ✅ Regenerated |
| TypeScript types | ✅ Available |
| Service logic | ⏳ Next step |
| API endpoints | ⏳ Next step |
| Tests | ⏳ Next step |

---

## Files Modified

1. ✅ `banco_de_dados/criacao_das_tabelas.sql` - Database schema
2. ✅ `banco_de_dados/tabelas_para_diagramas.sql` - Diagram schema
3. ✅ `prisma/schema.prisma` - Prisma schema
4. ✅ `node_modules/@prisma/client/` - Generated client

---

## TypeScript Autocomplete

You now have full TypeScript support for new fields:

```typescript
// TypeScript will autocomplete these fields
const session = await prisma.sessao.create({
  data: {
    // ... existing fields
    ip_address: '192.168.1.1',      // ✅ Type: string | null
    ip_change_count: 0,              // ✅ Type: number
    last_ip_change_at: new Date(),  // ✅ Type: Date | null
    trusted_device: false            // ✅ Type: boolean
  }
});

// TypeScript will show errors for invalid types
session.ip_change_count = 'invalid'; // ❌ Error: Type 'string' not assignable to 'number'
```

---

## Next Steps

### 1. Implement Service Logic (3-4 hours)

Update `src/services/sessionServiceSecure.ts`:

```typescript
// Add to createSession()
static async createSession(userId: number, deviceInfo?: { ip?: string }) {
  const session = await prisma.sessao.create({
    data: {
      // ... existing fields
      ip_address: deviceInfo?.ip || null,
      ip_change_count: 0,
      trusted_device: false
    }
  });
  return session;
}

// Add to validateSession()
static async validateSession(token: string, currentIP?: string) {
  const session = await findSession(token);
  
  if (session.trusted_device) {
    return { valid: true }; // Skip IP checks
  }
  
  if (session.ip_address !== currentIP) {
    // Adaptive update
    await prisma.sessao.update({
      where: { id: session.id },
      data: {
        ip_address: currentIP,
        ip_change_count: { increment: 1 },
        last_ip_change_at: new Date()
      }
    });
  }
  
  return { valid: true };
}
```

### 2. Add API Endpoints (1 hour)

Create in `src/controllers/auth.controllers.ts`:

- `POST /auth/trust-device` - Mark current session as trusted
- `GET /auth/security-info` - Get user's active sessions
- `DELETE /auth/sessions/:id` - Revoke specific session

### 3. Write Tests (2-3 hours)

Create `tests/adaptiveIPBinding.test.ts`:

- Test IP change detection
- Test trusted device functionality
- Test anomaly detection
- Test API endpoints

### 4. Update Documentation (1 hour)

Update:
- `docs/API_ENDPOINTS.md` - Document new endpoints
- Create user guide for trusted devices

---

## Verification

Test that Prisma Client was generated correctly:

```bash
# Verify types exist
node -e "const { PrismaClient } = require('@prisma/client'); const prisma = new PrismaClient(); console.log(prisma.sessao);"

# Check TypeScript compilation
npx tsc --noEmit

# Verify database connection
npx prisma db pull
```

---

## Rollback

If needed, revert Prisma schema:

```bash
# Restore previous schema
git checkout HEAD -- prisma/schema.prisma

# Regenerate client
npx prisma generate
```

---

## Success!

✅ **Prisma schema updated**  
✅ **TypeScript types generated**  
✅ **Indexes defined**  
✅ **Backward compatible**  
✅ **Ready for service implementation**

You can now use the new fields in your TypeScript code with full type safety and autocomplete!

---

**Estimated remaining work:** 6-8 hours for service logic, endpoints, and tests

**Next step:** Implement session service logic in `sessionServiceSecure.ts`

