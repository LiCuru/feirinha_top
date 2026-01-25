# Automated TypeScript Type Mismatch Fixer

## Problem
When the database schema changes but the TypeScript code isn't updated, you get hundreds of compilation errors like:
- `Type 'string' is not assignable to type 'number'`
- `Property 'xyz' does not exist on type...`
- Model name mismatches (singular vs plural)

## Solution
Automated scripts that sync Prisma schema with database and fix common code patterns.

## Scripts

### 1. `fix-types.js` (Recommended)
Advanced Node.js script that intelligently fixes type mismatches.

**What it does:**
- Pulls latest schema from database
- Regenerates Prisma Client
- Fixes model name pluralization (e.g., `prisma.twoFactorAttempt` → `prisma.twoFactorAttempts`)
- Removes references to non-existent fields
- Reports remaining issues

**Usage:**
```bash
# Inside Docker container (recommended)
./run-fix-in-docker.sh

# Or manually inside container
docker-compose exec api node fix-types.js
```

### 2. `fix-type-mismatches.sh`
Bash script using sed for quick pattern-based fixes.

**Usage:**
```bash
# Inside Docker container
docker-compose exec api ./fix-type-mismatches.sh
```

### 3. `run-fix-in-docker.sh`
Wrapper to run fix-types.js inside Docker where DATABASE_URL is available.

**Usage:**
```bash
./run-fix-in-docker.sh
```

## Common Fixes Applied

### Model Name Corrections
```typescript
// Before
prisma.twoFactorAttempt.create(...)
prisma.loginAttempt.findMany(...)
prisma.deviceDetail.findUnique(...)

// After
prisma.twoFactorAttempts.create(...)
prisma.loginAttempts.findMany(...)
prisma.deviceDetails.findUnique(...)
```

### Removed Field References
Automatically removes references to fields that no longer exist:
- `cpf`, `password`, `endpoint`, `token`
- `named_at`, `modified_at`, `described_at`
- `usuario_vendedor`, `device_detail`
- And many more deprecated fields

### Example
```typescript
// Before (broken)
const user = await prisma.usuario.findUnique({
  where: { id },
  select: {
    id: true,
    email: true,
    password: true,  // ❌ Doesn't exist
    cpf: true,        // ❌ Doesn't exist
  }
});

// After (fixed)
const user = await prisma.usuario.findUnique({
  where: { id },
  select: {
    id: true,
    email: true,
    // Removed non-existent fields
  }
});
```

## Manual Fixes Still Needed

Some issues require manual intervention:

### 1. ID Type Mismatches
```typescript
// If database uses INT but code expects STRING
const userId: string = req.user.id; // May need to change to number
```

### 2. Renamed Relations
```typescript
// Check Prisma schema for correct relation names
include: {
  usuario: true,  // Verify this relation exists
}
```

### 3. Changed Field Types
```typescript
// bigint fields from database
sessao_detail_id: bigint  // May need special handling
```

## Workflow

1. **Make database schema changes** in SQL files
2. **Apply migrations** to database
3. **Run fixer script:**
   ```bash
   ./run-fix-in-docker.sh
   ```
4. **Check results:**
   ```bash
   docker-compose exec api npm run build
   ```
5. **Fix remaining errors manually** (if any)
6. **Run tests:**
   ```bash
   docker-compose exec api npm test
   ```

## Verification

After running the fixer:

```bash
# Check for remaining errors
docker-compose exec api npx tsc --noEmit

# Count errors
docker-compose exec api npx tsc --noEmit 2>&1 | grep -c "error TS"

# See first 20 errors
docker-compose exec api npx tsc --noEmit 2>&1 | grep "error TS" | head -20
```

## Prevention

To avoid type mismatches in the future:

1. **Always regenerate Prisma Client** after schema changes:
   ```bash
   npx prisma db pull
   npx prisma generate
   ```

2. **Use Prisma types** in TypeScript:
   ```typescript
   import { Usuario, Prisma } from '@prisma/client';
   ```

3. **Run type check** before committing:
   ```bash
   npm run build
   ```

4. **Keep SQL and Prisma in sync** - update both when changing schema

## Troubleshooting

### "Environment variable not found: DATABASE_URL"
**Solution:** Run inside Docker container where env vars are loaded:
```bash
./run-fix-in-docker.sh
```

### "Still getting 257 errors"
**Solution:** Some fixes require manual intervention. Check:
1. ID type mismatches (string vs number)
2. Removed relations in includes
3. Changed field names

### "Script changed files but errors remain"
**Solution:** Run the script multiple times - some fixes enable others:
```bash
./run-fix-in-docker.sh
./run-fix-in-docker.sh  # Run again
```

## Contributing

To add new automatic fixes, edit `fix-types.js`:

```javascript
const fixes = {
  modelPlurals: [
    { wrong: 'oldName', correct: 'newName' }
  ],
  removedFields: [
    'deprecatedField1', 'deprecatedField2'
  ]
};
```

## See Also

- [Prisma Schema Reference](https://www.prisma.io/docs/reference/api-reference/prisma-schema-reference)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
- Project documentation in `/docs`
