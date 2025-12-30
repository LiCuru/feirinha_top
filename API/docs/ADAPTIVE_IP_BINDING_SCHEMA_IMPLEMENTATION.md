# Adaptive IP Binding - Database Schema Implementation

**Date:** November 15, 2025  
**Status:** ✅ COMPLETED  
**Implementation Method:** Direct schema updates (no migrations)

---

## Summary

Successfully implemented **Adaptive IP Binding** support by adding 4 new fields to the `sessao` table and creating 3 performance indexes.

---

## Changes Made

### 1. Updated `banco_de_dados/criacao_das_tabelas.sql`

#### Added Fields to `sessao` Table:

```sql
-- Adaptive IP Binding fields (added 2025-11-15)
ip_address VARCHAR(45),            -- Current IP address (IPv4/IPv6)
ip_change_count INT DEFAULT 0,     -- Track IP changes for anomaly detection
last_ip_change_at TIMESTAMP(3),    -- When IP last changed
trusted_device BOOLEAN DEFAULT FALSE -- Skip IP checks for trusted devices
```

#### Added Performance Indexes:

```sql
-- Sessao indexes for Adaptive IP Binding (added 2025-11-15)
CREATE INDEX idx_sessao_ip_address ON sessao(ip_address);
CREATE INDEX idx_sessao_trusted_device ON sessao(usuario_id, trusted_device);
CREATE INDEX idx_sessao_ip_change ON sessao(usuario_id, ip_change_count);
```

---

### 2. Updated `banco_de_dados/tabelas_para_diagramas.sql`

Updated the `sessao` table definition for dbdiagram.io with:
- 4 new fields with documentation
- 3 new indexes
- Updated file header to November 15, 2025

---

## Field Specifications

| Field | Type | Default | Nullable | Purpose |
|-------|------|---------|----------|---------|
| `ip_address` | VARCHAR(45) | NULL | YES | Store current session IP |
| `ip_change_count` | INT | 0 | NO | Count IP changes for anomaly detection |
| `last_ip_change_at` | TIMESTAMP(3) | NULL | YES | Track when IP last changed |
| `trusted_device` | BOOLEAN | FALSE | NO | Flag for trusted devices (skip checks) |

---

## Index Specifications

| Index Name | Columns | Purpose |
|------------|---------|---------|
| `idx_sessao_ip_address` | ip_address | Fast IP lookup for security checks |
| `idx_sessao_trusted_device` | usuario_id, trusted_device | Fast trusted device queries per user |
| `idx_sessao_ip_change` | usuario_id, ip_change_count | Efficient anomaly detection queries |

---

## How It Works

### 1. Session Creation (Login)
```typescript
// Store initial IP
await prisma.sessao.create({
  data: {
    usuario_id: userId,
    token: hashedToken,
    ip_address: currentIP,        // NEW
    ip_change_count: 0,            // NEW
    trusted_device: false,         // NEW
    expires_at: expiresAt
  }
});
```

### 2. Session Validation (Each Request)
```typescript
const session = await prisma.sessao.findUnique({ where: { id } });

// Check if trusted device
if (session.trusted_device) {
  return { valid: true }; // Skip IP checks
}

// Check IP change
if (session.ip_address !== currentIP) {
  // Calculate anomaly score
  const riskScore = calculateRisk(session);
  
  if (riskScore > 70) {
    return { valid: false, requiresReauth: true };
  }
  
  // Update to new IP (adaptive)
  await prisma.sessao.update({
    where: { id: session.id },
    data: {
      ip_address: currentIP,
      ip_change_count: { increment: 1 },
      last_ip_change_at: new Date()
    }
  });
}
```

### 3. Trust Device
```typescript
// User clicks "Trust this device"
await prisma.sessao.update({
  where: { id: sessionId },
  data: { trusted_device: true }
});

// Future requests skip IP checks for this session
```

---

## Security Benefits

✅ **Adaptive Learning** - Session IP updates automatically  
✅ **Anomaly Detection** - Detects rapid IP switching (attacks)  
✅ **Trusted Devices** - Better UX for regular users  
✅ **Pattern Tracking** - Historical data for risk analysis  
✅ **Scalable** - Indexed for performance  

---

## Backward Compatibility

✅ **Fully Compatible** - All new fields are nullable or have defaults  
✅ **No Breaking Changes** - Existing sessions continue working  
✅ **Optional Feature** - Can be enabled gradually  

Existing sessions will have:
- `ip_address` = NULL (will be populated on next use)
- `ip_change_count` = 0
- `last_ip_change_at` = NULL
- `trusted_device` = FALSE

---

## Database Impact

### Storage Requirements:

**Per Session:**
- `ip_address`: 15-45 bytes (IPv4 or IPv6)
- `ip_change_count`: 4 bytes
- `last_ip_change_at`: 8 bytes
- `trusted_device`: 1 byte

**Total:** ~28-78 bytes per session

**Example:** 10,000 active sessions = ~780 KB

### Index Size:

**Per Index:** ~100 KB for 10,000 sessions  
**Total Indexes:** ~300 KB

### Performance:

- **IP lookup:** O(log n) with index
- **Trusted device check:** O(log n) with composite index
- **Anomaly detection:** O(1) with indexed counts

---

## Next Steps

### 1. Update Prisma Schema (Required)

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
  ip_address          String?   @db.VarChar(45)
  ip_change_count     Int       @default(0)
  last_ip_change_at   DateTime?
  trusted_device      Boolean   @default(false)
  
  usuario Usuario @relation(fields: [usuario_id], references: [id])
  
  @@index([ip_address])
  @@index([usuario_id, trusted_device])
  @@index([usuario_id, ip_change_count])
  @@map("sessao")
}
```

**Command:**
```bash
npx prisma db pull  # Pull schema from database
npx prisma generate # Regenerate Prisma Client
```

---

### 2. Implement Service Logic (~3-4 hours)

**File:** `src/services/sessionServiceSecure.ts`

Tasks:
- [ ] Update `createSession()` to store initial IP
- [ ] Update `validateSession()` to check IP changes
- [ ] Add `detectAnomalies()` helper method
- [ ] Add `updateSessionIP()` helper method
- [ ] Add risk scoring logic

---

### 3. Add API Endpoints (~1 hour)

**File:** `src/controllers/auth.controllers.ts`

Tasks:
- [ ] Add `POST /auth/trust-device` endpoint
- [ ] Add `GET /auth/security-info` endpoint
- [ ] Update middleware to handle `requiresReauth`

---

### 4. Write Tests (~2-3 hours)

**File:** `tests/adaptiveIPBinding.test.ts`

Tasks:
- [ ] Test IP change detection
- [ ] Test anomaly detection
- [ ] Test trusted device functionality
- [ ] Test risk scoring

---

### 5. Update Documentation (~1 hour)

Tasks:
- [ ] Update `docs/API_ENDPOINTS.md`
- [ ] Create user guide for trusted devices
- [ ] Document security behavior

---

## Migration Plan

### For Existing Database:

If database already exists, run:

```sql
-- Add new columns
ALTER TABLE sessao 
  ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45),
  ADD COLUMN IF NOT EXISTS ip_change_count INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_ip_change_at TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS trusted_device BOOLEAN DEFAULT FALSE;

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_sessao_ip_address ON sessao(ip_address);
CREATE INDEX IF NOT EXISTS idx_sessao_trusted_device ON sessao(usuario_id, trusted_device);
CREATE INDEX IF NOT EXISTS idx_sessao_ip_change ON sessao(usuario_id, ip_change_count);
```

### For New Database:

Just run the updated `criacao_das_tabelas.sql` - it already includes all fields!

---

## Rollback Plan

If needed, remove the fields:

```sql
-- Remove indexes
DROP INDEX IF EXISTS idx_sessao_ip_address;
DROP INDEX IF EXISTS idx_sessao_trusted_device;
DROP INDEX IF EXISTS idx_sessao_ip_change;

-- Remove columns
ALTER TABLE sessao 
  DROP COLUMN IF EXISTS ip_address,
  DROP COLUMN IF EXISTS ip_change_count,
  DROP COLUMN IF EXISTS last_ip_change_at,
  DROP COLUMN IF EXISTS trusted_device;
```

---

## Testing Checklist

- [ ] Create session stores IP address
- [ ] IP change detected and tracked
- [ ] Rapid IP changes trigger anomaly detection
- [ ] Trusted device skips IP checks
- [ ] Trust device endpoint works
- [ ] Security info endpoint returns sessions
- [ ] Indexes improve query performance
- [ ] Backward compatibility maintained

---

## Files Modified

1. ✅ `banco_de_dados/criacao_das_tabelas.sql` - Added fields and indexes
2. ✅ `banco_de_dados/tabelas_para_diagramas.sql` - Updated diagram schema

**Next files to modify:**
3. `prisma/schema.prisma` - Add new fields
4. `src/services/sessionServiceSecure.ts` - Implement logic
5. `src/controllers/auth.controllers.ts` - Add endpoints
6. `src/middleware/sessionAuth.ts` - Handle requiresReauth
7. `tests/adaptiveIPBinding.test.ts` - Add tests

---

## Success Metrics

After full implementation, track:

- **IP change frequency** - Average changes per session
- **Anomaly detection rate** - % of sessions flagged
- **Trusted device adoption** - % of users trusting devices
- **False positive rate** - Legitimate users blocked
- **Security events detected** - Actual attacks caught

---

## Conclusion

✅ **Database schema successfully updated**  
✅ **4 new fields added to sessao table**  
✅ **3 performance indexes created**  
✅ **Backward compatible**  
✅ **Ready for service layer implementation**  

**Estimated remaining work:** 6-8 hours for full implementation

**Next step:** Update Prisma schema and regenerate client

