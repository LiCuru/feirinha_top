# Two-Factor Authentication (2FA) Implementation Guide

## Overview

This application now supports Two-Factor Authentication (2FA) using Time-based One-Time Password (TOTP) with backup codes. This provides an additional layer of security beyond passwords.

## Database Schema

### New Fields in `usuario` Table
- `two_factor_enabled`: BOOLEAN - Whether 2FA is enabled for the user
- `two_factor_secret`: VARCHAR(32) - Base32 secret for TOTP generation
- `two_factor_backup_codes`: TEXT - JSON array of hashed backup codes
- `two_factor_required`: BOOLEAN - Force 2FA for certain users (admins, moderators)

### New Fields in `sessao` Table
- `two_factor_verified`: BOOLEAN - Whether current session passed 2FA verification
- `two_factor_method`: VARCHAR(20) - Method used ('totp', 'backup_code', 'none')

### New Table: `two_factor_attempts`
Tracks all 2FA attempts for security monitoring:
- `id`: BIGSERIAL PRIMARY KEY
- `usuario_id`: INT - User who attempted
- `attempt_type`: VARCHAR(20) - 'setup', 'verify', 'recovery'
- `ip_country`, `ip_region`, `ip_city`: Geographic tracking
- `user_agent`: TEXT - Device/browser information
- `successful`: BOOLEAN - Whether attempt succeeded
- `created_at`: TIMESTAMP - When attempt occurred

## API Endpoints

### 1. Setup 2FA
**POST** `/api/auth/2fa/setup`

**Authentication:** Required (Bearer token)

**Response:**
```json
{
  "message": "2FA configurado com sucesso. Escaneie o QR code e verifique com um código.",
  "secret": "BASE32SECRET",
  "qrCodeUrl": "data:image/png;base64,...",
  "backupCodes": [
    "ABCD1234",
    "EFGH5678",
    ...
  ]
}
```

**Important:** Save the backup codes! They cannot be retrieved again.

### 2. Verify Setup and Enable 2FA
**POST** `/api/auth/2fa/verify-setup`

**Authentication:** Required

**Body:**
```json
{
  "token": "123456"
}
```

**Response:**
```json
{
  "message": "2FA ativado com sucesso!"
}
```

### 3. Login Flow with 2FA

#### Step 1: Initial Login
**POST** `/api/auth/login`

**Body:**
```json
{
  "email": "user@example.com",
  "senha": "password123"
}
```

**Response (2FA Enabled):**
```json
{
  "message": "Login realizado com sucesso",
  "requiresTwoFactor": true,
  "email": "user@example.com",
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

**Response (2FA Disabled):**
```json
{
  "message": "Login realizado com sucesso",
  "requiresTwoFactor": false,
  "sessionToken": "...",
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

#### Step 2: Verify 2FA Token
**POST** `/api/auth/2fa/verify-login`

**Body:**
```json
{
  "email": "user@example.com",
  "token": "123456"
}
```

**Response:**
```json
{
  "message": "2FA verificado com sucesso!",
  "sessionToken": "...",
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

### 4. Disable 2FA
**POST** `/api/auth/2fa/disable`

**Authentication:** Required

**Body:**
```json
{
  "senha": "currentPassword"
}
```

**Response:**
```json
{
  "message": "2FA desativado com sucesso"
}
```

### 5. Regenerate Backup Codes
**POST** `/api/auth/2fa/regenerate-backup-codes`

**Authentication:** Required

**Response:**
```json
{
  "message": "Novos códigos de backup gerados com sucesso",
  "backupCodes": [
    "NEWCODE1",
    "NEWCODE2",
    ...
  ]
}
```

### 6. Get 2FA Status
**GET** `/api/auth/2fa/status`

**Authentication:** Required

**Response:**
```json
{
  "enabled": true,
  "required": false,
  "backupCodesRemaining": 8
}
```

## Frontend Implementation

### 1. Setup 2FA Page (Vue.js Example)

```vue
<template>
  <div class="setup-2fa">
    <h2>Configurar Autenticação de Dois Fatores</h2>
    
    <!-- Step 1: Show QR Code -->
    <div v-if="step === 1">
      <p>1. Escaneie este QR code com seu aplicativo autenticador:</p>
      <img :src="qrCodeUrl" alt="QR Code" />
      
      <p>2. Ou digite manualmente este código:</p>
      <code>{{ secret }}</code>
      
      <p>3. Salve seus códigos de backup (use-os se perder seu dispositivo):</p>
      <ul>
        <li v-for="code in backupCodes" :key="code">
          <code>{{ code }}</code>
        </li>
      </ul>
      
      <button @click="step = 2">Próximo</button>
    </div>
    
    <!-- Step 2: Verify Token -->
    <div v-if="step === 2">
      <p>Digite o código de 6 dígitos do seu aplicativo:</p>
      <input 
        v-model="verificationToken" 
        type="text" 
        maxlength="6" 
        placeholder="123456"
      />
      <button @click="verifySetup">Verificar e Ativar</button>
    </div>
  </div>
</template>

<script>
export default {
  data() {
    return {
      step: 0,
      secret: '',
      qrCodeUrl: '',
      backupCodes: [],
      verificationToken: ''
    };
  },
  async mounted() {
    await this.initSetup();
  },
  methods: {
    async initSetup() {
      try {
        const response = await fetch('/api/auth/2fa/setup', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.sessionToken}`,
            'Content-Type': 'application/json'
          }
        });
        
        const data = await response.json();
        this.secret = data.secret;
        this.qrCodeUrl = data.qrCodeUrl;
        this.backupCodes = data.backupCodes;
        this.step = 1;
      } catch (error) {
        console.error('Erro ao configurar 2FA:', error);
      }
    },
    
    async verifySetup() {
      try {
        const response = await fetch('/api/auth/2fa/verify-setup', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.sessionToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            token: this.verificationToken
          })
        });
        
        if (response.ok) {
          alert('2FA ativado com sucesso!');
          this.$router.push('/profile');
        } else {
          alert('Código inválido. Tente novamente.');
        }
      } catch (error) {
        console.error('Erro ao verificar 2FA:', error);
      }
    }
  }
};
</script>
```

### 2. Login with 2FA (Vue.js Example)

```vue
<template>
  <div class="login">
    <!-- Step 1: Email/Password -->
    <div v-if="!requires2FA">
      <input v-model="email" type="email" placeholder="Email" />
      <input v-model="password" type="password" placeholder="Senha" />
      <button @click="login">Entrar</button>
    </div>
    
    <!-- Step 2: 2FA Token -->
    <div v-else>
      <p>Digite o código do seu aplicativo autenticador:</p>
      <input 
        v-model="twoFactorToken" 
        type="text" 
        maxlength="6" 
        placeholder="123456"
      />
      <p>Ou use um código de backup:</p>
      <input 
        v-model="backupCode" 
        type="text" 
        maxlength="8" 
        placeholder="ABCD1234"
      />
      <button @click="verify2FA">Verificar</button>
    </div>
  </div>
</template>

<script>
export default {
  data() {
    return {
      email: '',
      password: '',
      requires2FA: false,
      twoFactorToken: '',
      backupCode: ''
    };
  },
  methods: {
    async login() {
      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: this.email,
            senha: this.password
          })
        });
        
        const data = await response.json();
        
        if (data.requiresTwoFactor) {
          this.requires2FA = true;
        } else {
          // Login complete
          localStorage.setItem('sessionToken', data.sessionToken);
          this.$router.push('/dashboard');
        }
      } catch (error) {
        console.error('Erro no login:', error);
      }
    },
    
    async verify2FA() {
      const token = this.twoFactorToken || this.backupCode;
      
      try {
        const response = await fetch('/api/auth/2fa/verify-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: this.email,
            token: token
          })
        });
        
        const data = await response.json();
        
        if (response.ok) {
          localStorage.setItem('sessionToken', data.sessionToken);
          this.$router.push('/dashboard');
        } else {
          alert('Código inválido');
        }
      } catch (error) {
        console.error('Erro na verificação 2FA:', error);
      }
    }
  }
};
</script>
```

## Security Best Practices

### Rate Limiting
- Implement rate limiting on `/auth/2fa/verify-login` to prevent brute force attacks
- Limit to 5 attempts per 15 minutes per user

### Backup Codes
- Generate 10 backup codes
- Store as bcrypt hashes (never plain text)
- Each code can only be used once
- Automatically removed after use
- Users should download and store securely

### Secret Storage
- Secrets stored in database as Base32 strings
- Never expose secrets in logs
- Rotate secrets if compromised

### Session Management
- Mark sessions with `two_factor_verified` flag
- Sessions without 2FA verification have limited access
- Force 2FA verification on sensitive operations

### Monitoring
- Track all 2FA attempts in `two_factor_attempts` table
- Monitor for suspicious patterns:
  - Multiple failed attempts from same IP
  - Attempts from unusual geographic locations
  - Rapid succession of attempts

## Recommended Authenticator Apps

Users can use any TOTP-compatible app:
- **Google Authenticator** (iOS, Android)
- **Microsoft Authenticator** (iOS, Android)
- **Authy** (iOS, Android, Desktop)
- **1Password** (with paid subscription)
- **Bitwarden** (free)

## Recovery Process

If user loses their device:

1. User attempts login with email/password
2. User selects "I lost my device"
3. User enters one of their backup codes
4. Login succeeds, backup code is consumed
5. Recommend user to regenerate backup codes or reconfigure 2FA

## Testing Checklist

- [ ] Setup 2FA and scan QR code
- [ ] Verify setup with valid token
- [ ] Verify setup fails with invalid token
- [ ] Login with 2FA enabled
- [ ] Verify login with valid TOTP token
- [ ] Verify login with backup code
- [ ] Backup code is removed after use
- [ ] Login fails with invalid token
- [ ] Disable 2FA
- [ ] Login without 2FA after disabling
- [ ] Regenerate backup codes
- [ ] Check 2FA status
- [ ] View 2FA attempts in database

## Future Enhancements

1. **SMS 2FA**: Send codes via SMS as alternative
2. **Email 2FA**: Send codes via email as alternative
3. **WebAuthn/FIDO2**: Hardware security keys support
4. **Trusted Devices**: Remember devices for 30 days
5. **Emergency Recovery**: Admin-assisted recovery process
6. **Push Notifications**: Approve login from another device

## Troubleshooting

### "Time sync error"
- TOTP codes are time-based
- Ensure server and user device clocks are synced
- Allow ±2 time steps (window parameter in code)

### "Backup code not working"
- Codes are case-sensitive
- Each code can only be used once
- Check if code was already used

### "Can't scan QR code"
- Provide manual entry option with secret key
- Ensure QR code image is generated correctly

## Compliance Notes

This implementation helps meet:
- **GDPR**: Enhanced user account security
- **PCI DSS**: Multi-factor authentication requirement
- **HIPAA**: Access control safeguards
- **SOC 2**: Security controls for customer data

---

**Last Updated:** October 17, 2025
**Version:** 1.0.0
