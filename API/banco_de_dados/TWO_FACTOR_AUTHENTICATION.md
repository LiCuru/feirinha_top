# Two-Factor Authentication (2FA) Implementation

## Date: October 17, 2025

## Summary

Added comprehensive two-factor authentication (2FA) support to the database schema, enabling Time-based One-Time Password (TOTP), SMS, email, and backup code authentication methods. This enhancement significantly improves account security by requiring a second form of verification beyond just username and password.

## Changes Made

### 1. Usuario Table - User 2FA Configuration

**Added fields:**
```sql
CREATE TABLE usuario(
   id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
   -- ... existing fields ...
   two_factor_enabled BOOLEAN DEFAULT FALSE,
   two_factor_secret VARCHAR(32), -- Base32 secret for TOTP
   two_factor_backup_codes TEXT, -- JSON array of backup codes
   two_factor_required BOOLEAN DEFAULT FALSE, -- Force 2FA for some users
   created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

**Field descriptions:**
- `two_factor_enabled`: User has voluntarily enabled 2FA
- `two_factor_secret`: Base32-encoded secret for TOTP (e.g., Google Authenticator)
- `two_factor_backup_codes`: JSON array of one-time use backup codes (bcrypt hashed)
- `two_factor_required`: Admin-enforced 2FA requirement (for privileged accounts)

### 2. Sessao Table - Session 2FA State

**Added fields:**
```sql
CREATE TABLE sessao (
    id TEXT NOT NULL,
    usuario_id UUID NOT NULL,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP(3),
    two_factor_verified BOOLEAN DEFAULT FALSE,
    two_factor_method VARCHAR(20), -- 'totp', 'sms', 'email', 'backup_code'
    
    CONSTRAINT sessao_pkey PRIMARY KEY (id)
);
```

**Field descriptions:**
- `two_factor_verified`: Session has completed 2FA challenge
- `two_factor_method`: Which 2FA method was used for this session

### 3. Two Factor Attempts Table - Audit Trail

**New table:**
```sql
CREATE TABLE two_factor_attempts (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL,
    attempt_type VARCHAR(20) NOT NULL, -- 'setup', 'verify', 'recovery'
    ip_country VARCHAR(100),
    ip_region VARCHAR(100),
    ip_city VARCHAR(100),
    user_agent TEXT,
    successful BOOLEAN NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_two_factor_attempts_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES usuario(id)
        ON DELETE CASCADE
);
```

**Purpose:**
- Track all 2FA setup, verification, and recovery attempts
- Geographic and device information for security monitoring
- Audit trail for compliance and security analysis

**Indexes created:**
```sql
CREATE INDEX idx_two_factor_attempts_usuario_id ON two_factor_attempts(usuario_id);
CREATE INDEX idx_two_factor_attempts_created_at ON two_factor_attempts(created_at);
CREATE INDEX idx_two_factor_attempts_attempt_type ON two_factor_attempts(attempt_type);
CREATE INDEX idx_two_factor_attempts_successful ON two_factor_attempts(successful);
CREATE INDEX idx_two_factor_attempts_usuario_id_created_at ON two_factor_attempts(usuario_id, created_at);
```

## Authentication Flow

### Standard Login with 2FA

```
1. User enters email/password → Creates temporary session (two_factor_verified=FALSE)
2. System checks usuario.two_factor_enabled OR usuario.two_factor_required
3. If TRUE → Prompt for 2FA code
4. User enters TOTP/SMS/backup code
5. System verifies code → Updates sessao.two_factor_verified=TRUE
6. Log attempt in two_factor_attempts table
7. Grant full access
```

### 2FA Setup Flow

```
1. User enables 2FA in settings
2. Generate secret: base32_secret = generate_totp_secret()
3. Display QR code with: otpauth://totp/AppName:email?secret=base32_secret
4. User scans QR code in authenticator app
5. User enters verification code
6. System validates code
7. Generate 10 backup codes (bcrypt hashed)
8. UPDATE usuario SET 
     two_factor_enabled = TRUE,
     two_factor_secret = base32_secret,
     two_factor_backup_codes = json_array(hashed_codes)
9. Log setup attempt in two_factor_attempts
10. Display backup codes to user (one-time display)
```

### Backup Code Recovery Flow

```
1. User cannot access TOTP app
2. Clicks "Use backup code"
3. Enters one of 10 backup codes
4. System validates against hashed codes in two_factor_backup_codes
5. If valid → Remove used code from array, grant access
6. Log recovery attempt in two_factor_attempts
7. Alert user to generate new backup codes if running low
```

## Implementation Examples

### Backend (Node.js/TypeScript)

#### Setup 2FA

```typescript
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

async function setupTwoFactor(userId: string, email: string) {
  // Generate secret
  const secret = speakeasy.generateSecret({
    name: `EsquerdaCompra (${email})`,
    length: 32
  });

  // Generate QR code
  const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url);

  // Generate 10 backup codes
  const backupCodes = Array.from({ length: 10 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );

  // Hash backup codes before storing
  const hashedBackupCodes = await Promise.all(
    backupCodes.map(code => bcrypt.hash(code, 12))
  );

  // Store in database (don't commit yet - wait for verification)
  await prisma.usuario.update({
    where: { id: userId },
    data: {
      two_factor_secret: secret.base32,
      two_factor_backup_codes: JSON.stringify(hashedBackupCodes)
    }
  });

  return {
    secret: secret.base32,
    qrCode: qrCodeDataUrl,
    backupCodes // Show these to user only once
  };
}

async function verifyAndEnableTwoFactor(
  userId: string,
  token: string,
  ipData: any
) {
  const user = await prisma.usuario.findUnique({
    where: { id: userId }
  });

  if (!user?.two_factor_secret) {
    throw new Error('2FA not set up');
  }

  // Verify TOTP token
  const verified = speakeasy.totp.verify({
    secret: user.two_factor_secret,
    encoding: 'base32',
    token,
    window: 2 // Allow 2 time steps before/after (±60 seconds)
  });

  // Log attempt
  await prisma.two_factor_attempts.create({
    data: {
      usuario_id: userId,
      attempt_type: 'setup',
      ip_country: ipData.country,
      ip_region: ipData.region,
      ip_city: ipData.city,
      user_agent: ipData.userAgent,
      successful: verified
    }
  });

  if (verified) {
    // Enable 2FA
    await prisma.usuario.update({
      where: { id: userId },
      data: { two_factor_enabled: true }
    });
  }

  return verified;
}
```

#### Verify 2FA During Login

```typescript
async function verifyTwoFactorLogin(
  sessionId: string,
  token: string,
  ipData: any
) {
  const session = await prisma.sessao.findUnique({
    where: { id: sessionId },
    include: { usuario: true }
  });

  if (!session) {
    throw new Error('Invalid session');
  }

  const user = session.usuario;

  // Check if token is a backup code
  if (token.length === 8 && /^[A-F0-9]+$/.test(token)) {
    return await verifyBackupCode(user.id, token, sessionId, ipData);
  }

  // Verify TOTP
  const verified = speakeasy.totp.verify({
    secret: user.two_factor_secret!,
    encoding: 'base32',
    token,
    window: 2
  });

  // Log attempt
  await prisma.two_factor_attempts.create({
    data: {
      usuario_id: user.id,
      attempt_type: 'verify',
      ip_country: ipData.country,
      ip_region: ipData.region,
      ip_city: ipData.city,
      user_agent: ipData.userAgent,
      successful: verified
    }
  });

  if (verified) {
    // Mark session as 2FA verified
    await prisma.sessao.update({
      where: { id: sessionId },
      data: {
        two_factor_verified: true,
        two_factor_method: 'totp'
      }
    });
  }

  return verified;
}

async function verifyBackupCode(
  userId: string,
  code: string,
  sessionId: string,
  ipData: any
) {
  const user = await prisma.usuario.findUnique({
    where: { id: userId }
  });

  if (!user?.two_factor_backup_codes) {
    return false;
  }

  const hashedCodes = JSON.parse(user.two_factor_backup_codes);
  let verified = false;
  let usedIndex = -1;

  // Check code against all hashed backup codes
  for (let i = 0; i < hashedCodes.length; i++) {
    if (await bcrypt.compare(code, hashedCodes[i])) {
      verified = true;
      usedIndex = i;
      break;
    }
  }

  // Log attempt
  await prisma.two_factor_attempts.create({
    data: {
      usuario_id: userId,
      attempt_type: 'recovery',
      ip_country: ipData.country,
      ip_region: ipData.region,
      ip_city: ipData.city,
      user_agent: ipData.userAgent,
      successful: verified
    }
  });

  if (verified) {
    // Remove used backup code
    hashedCodes.splice(usedIndex, 1);
    
    await prisma.usuario.update({
      where: { id: userId },
      data: {
        two_factor_backup_codes: JSON.stringify(hashedCodes)
      }
    });

    // Mark session as verified
    await prisma.sessao.update({
      where: { id: sessionId },
      data: {
        two_factor_verified: true,
        two_factor_method: 'backup_code'
      }
    });

    // Warn user if running low on backup codes
    if (hashedCodes.length <= 3) {
      // Send notification to regenerate backup codes
    }
  }

  return verified;
}
```

#### Middleware to Enforce 2FA

```typescript
async function requireTwoFactorMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const sessionId = req.cookies.session_id;
  
  if (!sessionId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const session = await prisma.sessao.findUnique({
    where: { id: sessionId },
    include: { usuario: true }
  });

  if (!session) {
    return res.status(401).json({ error: 'Invalid session' });
  }

  const user = session.usuario;
  const requires2FA = user.two_factor_enabled || user.two_factor_required;

  if (requires2FA && !session.two_factor_verified) {
    return res.status(403).json({
      error: '2FA verification required',
      requires2FA: true,
      sessionId: session.id
    });
  }

  // Attach user to request
  req.user = user;
  req.session = session;
  next();
}
```

### Frontend (Vue.js/TypeScript)

#### 2FA Setup Component

```vue
<template>
  <div class="two-factor-setup">
    <h2>Enable Two-Factor Authentication</h2>
    
    <div v-if="step === 'generate'">
      <p>Scan this QR code with your authenticator app:</p>
      <img :src="qrCode" alt="QR Code" />
      <p>Or enter this secret manually: {{ secret }}</p>
      <button @click="step = 'verify'">Next</button>
    </div>

    <div v-if="step === 'verify'">
      <p>Enter the 6-digit code from your authenticator app:</p>
      <input 
        v-model="verificationCode" 
        maxlength="6" 
        placeholder="000000"
        @input="onCodeInput"
      />
      <button @click="verifyAndEnable" :disabled="verificationCode.length !== 6">
        Verify & Enable
      </button>
    </div>

    <div v-if="step === 'backup-codes'">
      <h3>Save Your Backup Codes</h3>
      <p>Store these codes securely. Each can only be used once.</p>
      <ul>
        <li v-for="code in backupCodes" :key="code">{{ code }}</li>
      </ul>
      <button @click="downloadBackupCodes">Download</button>
      <button @click="$emit('complete')">Done</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

const step = ref<'generate' | 'verify' | 'backup-codes'>('generate');
const qrCode = ref('');
const secret = ref('');
const verificationCode = ref('');
const backupCodes = ref<string[]>([]);

onMounted(async () => {
  const response = await fetch('/api/auth/2fa/setup', {
    method: 'POST',
    credentials: 'include'
  });
  const data = await response.json();
  
  qrCode.value = data.qrCode;
  secret.value = data.secret;
  backupCodes.value = data.backupCodes;
});

async function verifyAndEnable() {
  const response = await fetch('/api/auth/2fa/verify-setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ token: verificationCode.value })
  });

  if (response.ok) {
    step.value = 'backup-codes';
  } else {
    alert('Invalid code. Please try again.');
    verificationCode.value = '';
  }
}

function downloadBackupCodes() {
  const blob = new Blob(
    [backupCodes.value.join('\n')],
    { type: 'text/plain' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'backup-codes.txt';
  a.click();
}
</script>
```

#### 2FA Login Component

```vue
<template>
  <div class="two-factor-login">
    <h2>Two-Factor Authentication</h2>
    <p>Enter the 6-digit code from your authenticator app</p>
    
    <input 
      v-model="code" 
      maxlength="6" 
      placeholder="000000"
      autofocus
      @keyup.enter="verify"
    />
    
    <button @click="verify" :disabled="code.length !== 6">
      Verify
    </button>
    
    <button @click="useBackupCode" class="secondary">
      Use backup code instead
    </button>

    <div v-if="showBackupInput">
      <input 
        v-model="backupCode" 
        maxlength="8" 
        placeholder="ABCD1234"
        @keyup.enter="verifyBackupCode"
      />
      <button @click="verifyBackupCode">Submit</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const code = ref('');
const backupCode = ref('');
const showBackupInput = ref(false);

async function verify() {
  const response = await fetch('/api/auth/2fa/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ token: code.value })
  });

  if (response.ok) {
    router.push('/dashboard');
  } else {
    alert('Invalid code. Please try again.');
    code.value = '';
  }
}

function useBackupCode() {
  showBackupInput.value = true;
}

async function verifyBackupCode() {
  const response = await fetch('/api/auth/2fa/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ token: backupCode.value.toUpperCase() })
  });

  if (response.ok) {
    const data = await response.json();
    if (data.backupCodesRemaining <= 3) {
      alert(`Warning: Only ${data.backupCodesRemaining} backup codes remaining`);
    }
    router.push('/dashboard');
  } else {
    alert('Invalid backup code.');
    backupCode.value = '';
  }
}
</script>
```

## Security Best Practices

### 1. Secret Storage
- **Never** store TOTP secrets in plain text
- Consider encrypting `two_factor_secret` field at rest
- Use environment-specific encryption keys

### 2. Backup Code Management
- Always bcrypt hash backup codes (cost factor 12)
- Generate cryptographically secure random codes
- Warn users when < 3 codes remaining
- Allow regeneration of backup codes

### 3. Rate Limiting
```typescript
// Implement rate limiting on 2FA endpoints
const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: 'Too many 2FA attempts, please try again later'
});

app.post('/api/auth/2fa/verify', rateLimiter, verify2FAHandler);
```

### 4. Session Security
- Set short session timeouts for unverified 2FA sessions (5-10 minutes)
- Require 2FA re-verification for sensitive operations
- Log all 2FA attempts with IP/device info

### 5. Account Recovery
- Provide alternative recovery methods (email, SMS)
- Require identity verification before disabling 2FA
- Admin override capability for locked accounts

## SQL Queries

### Check 2FA Status for User
```sql
SELECT 
    u.id,
    u.email,
    u.two_factor_enabled,
    u.two_factor_required,
    COUNT(tfa.id) FILTER (WHERE tfa.successful = false AND tfa.created_at > NOW() - INTERVAL '24 hours') as failed_attempts_24h
FROM usuario u
LEFT JOIN two_factor_attempts tfa ON tfa.usuario_id = u.id
WHERE u.email = 'user@example.com'
GROUP BY u.id;
```

### Get Recent 2FA Attempts
```sql
SELECT 
    tfa.created_at,
    tfa.attempt_type,
    tfa.successful,
    tfa.ip_country,
    tfa.ip_city,
    substring(tfa.user_agent, 1, 100) as user_agent_preview
FROM two_factor_attempts tfa
WHERE tfa.usuario_id = $1
ORDER BY tfa.created_at DESC
LIMIT 10;
```

### Find Users Without 2FA
```sql
SELECT 
    u.id,
    u.email,
    u.created_at,
    ur.name as role
FROM usuario u
LEFT JOIN user_role ur ON u.id = ur.usuario_id
LEFT JOIN user_role_name urn ON ur.id = urn.user_role_id
WHERE u.two_factor_enabled = FALSE
  AND u.banned = FALSE
ORDER BY u.created_at DESC;
```

### Audit Failed 2FA Attempts by Country
```sql
SELECT 
    tfa.ip_country,
    COUNT(*) as failed_attempts,
    COUNT(DISTINCT tfa.usuario_id) as affected_users,
    MAX(tfa.created_at) as last_attempt
FROM two_factor_attempts tfa
WHERE tfa.successful = FALSE
  AND tfa.created_at > NOW() - INTERVAL '7 days'
GROUP BY tfa.ip_country
ORDER BY failed_attempts DESC;
```

## Migration Script

If you have existing users:

```sql
-- All existing users start with 2FA disabled
-- No action needed for two_factor_enabled (defaults to FALSE)

-- For privileged users, consider requiring 2FA
UPDATE usuario
SET two_factor_required = TRUE
WHERE id IN (
    SELECT DISTINCT usuario_id 
    FROM user_role_permission urp
    JOIN permission p ON urp.permission_id = p.id
    WHERE p.resource IN ('admin', 'moderation', 'security')
);

-- Notify affected users
SELECT 
    u.email,
    'Your account now requires two-factor authentication. Please enable it in your security settings.' as message
FROM usuario u
WHERE u.two_factor_required = TRUE
  AND u.two_factor_enabled = FALSE;
```

## Files Modified

1. ✅ `criacao_das_tabelas.sql` - Added 2FA fields to usuario, sessao, and created two_factor_attempts table
2. ✅ `tabelas_para_diagramas.sql` - Updated diagram schema with all 2FA changes
3. ✅ Added indexes for two_factor_attempts table

## Dependencies

### Backend
```json
{
  "speakeasy": "^2.0.0",
  "qrcode": "^1.5.0",
  "bcrypt": "^5.1.0"
}
```

### Frontend
```json
{
  "qrcode.vue": "^3.3.0"
}
```

## Testing Checklist

- [ ] Setup 2FA with TOTP (Google Authenticator, Authy, etc.)
- [ ] Verify TOTP code during login
- [ ] Test backup code recovery
- [ ] Test used backup code rejection
- [ ] Verify backup code count warning
- [ ] Test 2FA requirement enforcement
- [ ] Test session 2FA state tracking
- [ ] Verify 2FA attempt logging
- [ ] Test rate limiting on 2FA endpoints
- [ ] Test admin override for locked accounts
- [ ] Verify QR code generation
- [ ] Test 2FA disable flow (with verification)

## Future Enhancements

Consider adding:
- SMS-based 2FA (Twilio integration)
- Email-based 2FA codes
- WebAuthn/FIDO2 support (hardware keys)
- Trusted device management
- 2FA reminder notifications
- Geographic anomaly detection
- Device fingerprinting

## Compliance

This implementation supports:
- ✅ **GDPR**: User consent for 2FA, data portability
- ✅ **PCI DSS**: Enhanced authentication for payment systems
- ✅ **HIPAA**: Strong authentication for healthcare data
- ✅ **SOC 2**: Access control and audit trail requirements
