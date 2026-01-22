# Quick Fix Guide - Phase 1 Services

## Issue: Prisma Schema Mismatch

The services were written based on the SQL schema in `criacao_das_tabelas.sql`, but the Prisma schema has different field names.

## Option 1: Fix Services (Quick Fix - Recommended)

Update the services to match the existing Prisma schema:

### LoginAttemptService Changes:

```typescript
// In recordLoginAttempt:
return await prisma.loginAttempt.create({
  data: {
    usuario_id: data.usuario_id,
    // device_detail_id: data.device_detail_id, // Remove if not in schema
    login_successful: data.success, // Change from 'success'
    failure_reason: data.failure_reason,
    ip_address: data.ip_address, // Add if in schema
    user_agent: data.user_agent   // Add if in schema
  }
});

// In getFailedAttemptCount:
const count = await prisma.loginAttempt.count({
  where: {
    usuario_id: userId,
    login_successful: false, // Change from 'success: false'
    created_at: {            // Change from 'attempt_time'
      gte: cutoffTime
    }
  }
});

// Update other methods similarly
```

### Check for UsuarioLockoutHistory:

```bash
# Check if this model exists
grep "model Usuario.*Lockout" prisma/schema.prisma
```

If it's `UsuarioLockoutHistory`, update all references:
- `prisma.usuarioLockout` → `prisma.usuarioLockoutHistory`

### Check for Blacklisted Device Model:

```bash
# Find the actual model name
grep -i "blacklist" prisma/schema.prisma
```

Update accordingly in `deviceDetailService.ts`.

## Option 2: Update Prisma Schema (Long-term Fix)

Add/modify the Prisma schema to match the SQL:

```prisma
model LoginAttempt {
  id                String   @id @default(uuid()) @db.Uuid
  usuario_id        String   @db.Uuid
  device_detail_id  String?  @db.Uuid
  success           Boolean  // Instead of login_successful
  attempt_time      DateTime @default(now()) // Instead of created_at
  failure_reason    String?
  
  usuario       Usuario      @relation(fields: [usuario_id], references: [id])
  device_detail DeviceDetail? @relation(fields: [device_detail_id], references: [id])
  
  @@map("login_attempt")
}

model UsuarioLockout {
  id                    String   @id @default(uuid()) @db.Uuid
  usuario_id            String   @db.Uuid
  locked_at             DateTime @default(now())
  lockout_until         DateTime
  failed_attempts_count Int?
  device_detail_id      String?  @db.Uuid
  
  usuario       Usuario       @relation(fields: [usuario_id], references: [id])
  device_detail DeviceDetail? @relation(fields: [device_detail_id], references: [id])
  
  @@map("usuario_lockout")
}

model UsuarioBlacklistedDevice {
  id               String   @id @default(uuid()) @db.Uuid
  usuario_id       String   @db.Uuid
  device_detail_id String   @db.Uuid
  timestamp        DateTime @default(now())
  
  usuario       Usuario      @relation(fields: [usuario_id], references: [id])
  device_detail DeviceDetail @relation(fields: [device_detail_id], references: [id])
  
  @@map("usuario_blacklisted_device")
}
```

Then regenerate:
```bash
npx prisma generate
```

## Quick Command to Check Current Schema:

```bash
# Check LoginAttempt model
npx prisma format && grep -A 20 "model LoginAttempt" prisma/schema.prisma

# Check for lockout models
grep -i "lockout" prisma/schema.prisma

# Check for blacklist models  
grep -i "blacklist" prisma/schema.prisma
```

## After Fixing:

Run the tests:
```bash
npm test -- tests/services/
```

All 68 tests should pass once the schema is aligned!
