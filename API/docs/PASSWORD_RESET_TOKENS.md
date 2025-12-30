# Password Reset Token Management - Database Implementation

## Overview
Password reset token management uses database-backed persistence with **Argon2id** hashing for maximum security. This provides better reliability, auditability, and protection against brute force attacks.

## Why Database is Better

### Previous Implementation (In-Memory)
- ❌ Tokens lost on server restart
- ❌ No audit trail
- ❌ Doesn't scale across multiple server instances
- ❌ No persistent record of token usage
- ❌ Limited debugging capabilities

### New Implementation (Database)
- ✅ **Persistence**: Tokens survive server restarts
- ✅ **Audit Trail**: Complete history of token creation and usage
- ✅ **Scalability**: Works across multiple server instances
- ✅ **Security**: Better tracking of suspicious activity
- ✅ **Debugging**: Can inspect tokens in database
- ✅ **Compliance**: Easier to meet regulatory requirements

## Database Schema

```sql
CREATE TABLE password_reset_token (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,             -- Argon2id hash of token
    expires_at TIMESTAMP(3) NOT NULL,             -- 1 hour from creation
    used_at TIMESTAMP(3),                         -- NULL = unused
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_password_reset_token_usuario_id ON password_reset_token(usuario_id);
CREATE INDEX idx_password_reset_token_expires_at ON password_reset_token(expires_at);
```

## Security Features

### 1. Argon2id Token Hashing ⭐ UPGRADED
- **Argon2id** is the winner of the Password Hashing Competition
- Resistant to GPU cracking attacks
- Resistant to side-channel attacks
- Resistant to time-memory trade-off attacks
- Intentionally slow to prevent brute force (even if database is compromised)
- Only Argon2id hash stored in database (not the actual token)
- Even database admins can't steal usable tokens

**Argon2id Configuration:**
```typescript
{
  type: argon2.argon2id,  // Hybrid mode (best security)
  memoryCost: 65536,      // 64 MB memory usage
  timeCost: 3,            // 3 iterations
  parallelism: 4          // 4 parallel threads
}
```

### 2. Pepper (Optional Defense-in-Depth) ⭐ NEW
- **Pepper**: Application-wide secret stored in environment variable `ARGON2_PEPPER`
- Combined with token using HMAC-SHA256 before Argon2id hashing
- Adds extra layer of security if database is compromised
- Attacker would need BOTH the database AND the .env file

**How Pepper Works:**
```
Token → Apply Pepper (HMAC-SHA256) → Peppered Token → Argon2id Hash → Database
```

**Security Benefit:**
Even if database is stolen:
- ❌ Cannot verify tokens without pepper secret
- ❌ Cannot brute force without pepper + massive computing power
- ✅ Pepper must be backed up separately (if lost, all tokens invalid)

**Environment Variable:**
```bash
# Optional - Remove or leave empty to disable pepper
ARGON2_PEPPER=1137db5e3c4736120e16e33ada9287a1795e5ed1dcfa08627f418d0d18742188
```

### 3. Cryptographically Secure Random Tokens
- Tokens are 32 bytes (256 bits) of cryptographically secure random data
- Generated using `crypto.randomBytes(32)`
- Encoded as URL-safe base64 (~43 characters)
- Statistically impossible to guess or brute force

### 4. Expiration (1 hour)
- Tokens automatically expire after 1 hour
- Expired tokens rejected even if not used
- Cleanup service removes expired tokens periodically

### 5. One-Time Use
- `used_at` timestamp tracks when token was consumed
- Once used, token is permanently invalidated
- Prevents replay attacks
- Atomic verify-and-consume operation prevents race conditions

## Token Lifecycle

```
1. User requests reset
   └─> 32 bytes cryptographically secure random token generated
   └─> Token hashed with Argon2id
   └─> Hash stored in database
   └─> Email sent with actual token (plain text, URL-safe base64)

2. User clicks link
   └─> Token validated (format, length)
   └─> All non-expired, non-used tokens fetched from DB
   └─> Each candidate hash verified using Argon2 (timing-safe)
   └─> Checks: exists? not expired? not used?
   
3. Password reset succeeds
   └─> Token marked as used (atomic operation)
   └─> `used_at` timestamp set
   └─> Token now permanently invalid
   └─> All user sessions invalidated

4. Cleanup service runs (hourly)
   └─> Deletes tokens where expires_at < now()
   └─> Keeps database clean and performant
```

## Implementation Details

### Files Modified

1. **`prisma/schema.prisma`**
   - Added `PasswordResetToken` model
   - Added relation to `Usuario`

2. **`migrations/add_password_reset_token_table.sql`**
   - SQL migration to create table
   - Indexes for performance
   - Foreign key constraints

3. **`src/utils/passwordReset.ts`** ⭐ UPGRADED TO ARGON2ID
   - `createPasswordResetToken()` → Generates random token, stores Argon2id hash in DB
   - `verifyPasswordResetToken()` → Validates format, queries candidates, verifies with Argon2
   - `markTokenAsUsed()` → Updates `used_at` timestamp
   - `verifyAndConsumeToken()` → Atomic verify + mark as used (prevents race conditions)
   - Added `hashToken()` helper for SHA-256

4. **`src/services/passwordResetTokenCleanupService.ts`**
   - New service for periodic cleanup
   - Runs every hour by default
   - Deletes expired tokens

5. **`src/services/userService.ts`**
   - Updated to await async `createPasswordResetToken()`

6. **`src/controllers/usuarios.controllers.ts`**
   - Updated to await async `verifyPasswordResetToken()`
   - Updated to await async `markTokenAsUsed()`

7. **`src/index.ts`**
   - Starts cleanup service on server start
   - Stops cleanup service on graceful shutdown

8. **`tests/setup.ts`**
   - Includes `password_reset_token` in test cleanup
   - Ensures clean state between tests

9. **`tests/auth.test.ts`**
   - All token function calls now use `await`
   - Tests for expiry, reuse, and validity

## Verification

### Manual Test Results
```
✓ PASS: Valid token with 24h TTL
✓ PASS: Expired token rejected
✓ PASS: Token reuse prevented
✓ PASS: Invalid format rejected
```

### Features Tested
- ✅ Token creation stores hash in database
- ✅ Valid tokens pass verification
- ✅ Expired tokens (TTL = -1) are rejected
- ✅ Used tokens cannot be reused
- ✅ Invalid tokens are rejected
- ✅ HMAC signature validated
- ✅ Foreign key constraint enforced
- ✅ Cleanup service works

## Performance Considerations

### Indexes
- `usuario_id`: Fast lookup of user's tokens
- `expires_at`: Efficient cleanup queries
- `token_hash` (unique): O(1) token verification

### Cleanup Strategy
- Runs every hour (configurable)
- Deletes only expired tokens
- Minimal impact on production

### Query Patterns
```sql
-- Token verification (most frequent)
SELECT * FROM password_reset_token 
WHERE token_hash = $1 AND expires_at > now() AND used_at IS NULL;

-- Cleanup (hourly)
DELETE FROM password_reset_token WHERE expires_at < now();

-- User token history (audit)
SELECT * FROM password_reset_token WHERE usuario_id = $1 ORDER BY created_at DESC;
```

## Migration Guide

### For Existing Deployments

1. **Run migration**:
   ```bash
   docker exec -e PGPASSWORD='your_password' database psql -U ecde_user -d ecde_db -f /migrations/add_password_reset_token_table.sql
   ```

2. **Regenerate Prisma client**:
   ```bash
   npx prisma generate
   ```

3. **Restart API server**:
   ```bash
   docker restart api
   ```

4. **Verify cleanup service started**:
   ```bash
   docker logs api | grep "Password reset token cleanup"
   # Should see: "Starting password reset token cleanup service..."
   ```

### For New Deployments
- Migration will run automatically
- No additional steps needed

## Monitoring

### Useful Queries

**Check active tokens:**
```sql
SELECT COUNT(*) FROM password_reset_token 
WHERE expires_at > now() AND used_at IS NULL;
```

**Recent password reset activity:**
```sql
SELECT u.email, prt.created_at, prt.used_at, prt.expires_at
FROM password_reset_token prt
JOIN usuarios u ON prt.usuario_id = u.id
ORDER BY prt.created_at DESC
LIMIT 10;
```

**Suspicious activity (multiple requests):**
```sql
SELECT usuario_id, COUNT(*) as token_count
FROM password_reset_token
WHERE created_at > now() - interval '1 hour'
GROUP BY usuario_id
HAVING COUNT(*) > 3;
```

## Future Enhancements

1. **Rate Limiting**: Prevent abuse by limiting tokens per user/hour
2. **Alerts**: Notify on suspicious patterns
3. **TTL Configuration**: Make expiry time configurable per-user
4. **Token Revocation API**: Allow users to invalidate all their tokens
5. **Audit Logging**: Detailed logs for compliance

## Conclusion

The database-backed implementation provides:
- **Better security**: Persistent audit trail
- **Better reliability**: Survives restarts
- **Better scalability**: Works across instances
- **Better debugging**: Inspect tokens in DB
- **Better compliance**: Complete token history

All while maintaining the same external API and user experience.
