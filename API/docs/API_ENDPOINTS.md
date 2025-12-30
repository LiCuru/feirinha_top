# Complete API Reference

**Last Updated**: November 2, 2024  
**Version**: 2.0.0

## Base URLs

```
Development: http://localhost:3000
Production:  https://api.feirinhadaesquina.com.br
```

## Authentication

Session-based authentication using Bearer tokens.

**Authorization Header**:
```
Authorization: Bearer <session-token>
```

---

## Endpoints Summary

| Category | Endpoint | Method | Auth | Description |
|----------|----------|--------|------|-------------|
| **Authentication** |
| | `/register` | POST | ❌ | Register new account |
| | `/auth/login` | POST | ❌ | Login with credentials |
| | `/auth/logout` | POST | ✅ | Logout current session |
| | `/auth/logout-all` | POST | ✅ | Logout all sessions |
| | `/auth/me` | GET | ✅ | Get current user info |
| | `/auth/profile` | GET | ✅ | Get full user profile |
| | `/auth/change-password` | PUT | ✅ | Change password |
| | `/auth/verify-email` | GET | ❌ | Verify email address |
| | `/auth/reset-password-request` | POST | ❌ | Request password reset |
| | `/auth/reset-password` | POST | ❌ | Reset password with token |
| | `/auth/me` | DELETE | ✅ | Delete own account |
| **Two-Factor Authentication** |
| | `/auth/2fa/setup` | POST | ✅ | Setup 2FA |
| | `/auth/2fa/verify-setup` | POST | ✅ | Verify 2FA setup |
| | `/auth/2fa/verify-login` | POST | ❌ | Verify 2FA code during login |
| | `/auth/2fa/disable` | POST | ✅ | Disable 2FA |
| | `/auth/2fa/regenerate-backup-codes` | POST | ✅ | Generate new backup codes |
| | `/auth/2fa/status` | GET | ✅ | Get 2FA status |
| **Users** |
| | `/usuarios` | POST | ❌ | Create user (admin) |
| | `/usuarios` | GET | ✅ | List all users |
| **Social** |
| | `/usuarios/:id/follow` | POST | ✅ | Follow user |
| | `/usuarios/:id/follow` | DELETE | ✅ | Unfollow user |
| | `/usuarios/:id/block` | POST | ✅ | Block user |
| | `/usuarios/:id/block` | DELETE | ✅ | Unblock user |
| | `/usuarios/:id/mute` | POST | ✅ | Mute user |
| | `/usuarios/:id/mute` | DELETE | ✅ | Unmute user |
| **Posts** |
| | `/posts` | POST | ✅ | Create post |
| | `/posts` | GET | ❌ | List all posts |
| | `/posts/:id` | GET | ❌ | Get post by ID |
| | `/posts/:id` | PUT | ✅ | Update post |
| | `/posts/:id` | DELETE | ✅ | Delete post |
| **Images** |
| | `/imagens` | POST | ✅ | Upload image |
| | `/imagens/user/:userId` | GET | ❌ | Get user images |
| | `/imagens/:id` | DELETE | ❌ | Delete image |
| **CEP** |
| | `/cep` | POST | ✅ | Add CEP to user |
| | `/cep/:cep` | GET | ❌ | Get CEP info |
| | `/cep/me` | GET | ✅ | Get my CEPs |

---

## 🔐 Authentication Endpoints

### POST `/register`
Register a new user account.

**Rate Limit**: 5 requests per 15 minutes per IP

**Request Body**:
```json
{
  "nome": "João Silva",
  "email": "joao@example.com",
  "senha": "SenhaSegura123@"
}
```

**Validation**:
- `nome`: 2-100 characters
- `email`: Valid email format, max 100 chars
- `senha`: Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char

**Response** (201):
```json
{
  "message": "Usuário registrado com sucesso",
  "user": {
    "id": 1,
    "email": "joao@example.com"
  },
  "sessionToken": "cuid_session_token"
}
```

---

### POST `/auth/login`
Login with email and password.

**Rate Limit**: 10 requests per 15 minutes per IP

**Request Body**:
```json
{
  "email": "joao@example.com",
  "senha": "SenhaSegura123@"
}
```

**Response** (200):
```json
{
  "message": "Login realizado com sucesso",
  "sessionToken": "cuid_session_token",
  "twoFactorRequired": false
}
```

**If 2FA enabled** (200):
```json
{
  "message": "Código de verificação necessário",
  "twoFactorRequired": true,
  "sessionId": "temp_session_id"
}
```

---

### POST `/auth/logout`
Logout from current session.

**Auth**: Required

**Response** (200):
```json
{
  "message": "Logout realizado com sucesso"
}
```

---

### POST `/auth/logout-all`
Logout from all sessions on all devices.

**Auth**: Required

**Response** (200):
```json
{
  "message": "Logout realizado de todos os dispositivos com sucesso"
}
```

---

### GET `/auth/me`
Get current authenticated user information.

**Auth**: Required

**Response** (200):
```json
{
  "id": 1,
  "email": "joao@example.com",
  "email_validado": true,
  "username_slug": "joaosilva",
  "two_factor_enabled": false,
  "created_at": "2024-01-01T00:00:00.000Z"
}
```

---

### PUT `/auth/change-password`
Change user password.

**Auth**: Required  
**Rate Limit**: 3 requests per hour per user

**Request Body**:
```json
{
  "senhaAtual": "SenhaAntiga123@",
  "novaSenha": "NovaSenha456@"
}
```

**Response** (200):
```json
{
  "message": "Senha alterada com sucesso"
}
```

---

### GET `/auth/verify-email`
Verify email address with token from email.

**Query Parameters**:
- `token` (string): Verification token from email

**Response** (200):
```json
{
  "message": "Email verificado com sucesso"
}
```

---

### POST `/auth/reset-password-request`
Request password reset email.

**Rate Limit**: 3 requests per hour per IP

**Request Body**:
```json
{
  "email": "joao@example.com"
}
```

**Response** (200):
```json
{
  "message": "Se o email existir, você receberá instruções de recuperação"
}
```

---

### POST `/auth/reset-password`
Reset password using token from email.

**Request Body**:
```json
{
  "token": "reset_token_from_email",
  "novaSenha": "NovaSenhaSegura123@"
}
```

**Response** (200):
```json
{
  "message": "Senha redefinida com sucesso"
}
```

---

### DELETE `/auth/me`
Delete own user account (soft delete).

**Auth**: Required

**Response** (200):
```json
{
  "message": "Conta deletada com sucesso"
}
```

---

## 🔒 Two-Factor Authentication

### POST `/auth/2fa/setup`
Initialize 2FA setup and get QR code.

**Auth**: Required

**Response** (200):
```json
{
  "qrCode": "data:image/png;base64,...",
  "secret": "JBSWY3DPEHPK3PXP",
  "backupCodes": ["12345678", "87654321", ...]
}
```

---

### POST `/auth/2fa/verify-setup`
Verify 2FA setup with TOTP code.

**Auth**: Required

**Request Body**:
```json
{
  "token": "123456"
}
```

**Response** (200):
```json
{
  "message": "2FA ativado com sucesso"
}
```

---

### POST `/auth/2fa/verify-login`
Verify 2FA code during login.

**Rate Limit**: 10 requests per 15 minutes per IP

**Request Body**:
```json
{
  "sessionId": "temp_session_id",
  "token": "123456"
}
```

**Response** (200):
```json
{
  "message": "2FA verificado com sucesso",
  "sessionToken": "full_session_token"
}
```

---

### POST `/auth/2fa/disable`
Disable 2FA for account.

**Auth**: Required

**Request Body**:
```json
{
  "senha": "MinhaSenh@Atual"
}
```

**Response** (200):
```json
{
  "message": "2FA desativado com sucesso"
}
```

---

### POST `/auth/2fa/regenerate-backup-codes`
Generate new backup codes (invalidates old ones).

**Auth**: Required

**Response** (200):
```json
{
  "backupCodes": ["87654321", "12348765", ...]
}
```

---

### GET `/auth/2fa/status`
Check 2FA status for current user.

**Auth**: Required

**Response** (200):
```json
{
  "enabled": true,
  "required": true
}
```

---

## 👥 User Management

### POST `/usuarios`
Create new user (admin endpoint).

**Rate Limit**: 5 requests per 15 minutes per user

**Request Body**:
```json
{
  "nome": "Maria Santos",
  "email": "maria@example.com",
  "senha": "SenhaSegura123@"
}
```

**Response** (201):
```json
{
  "message": "Usuario criado com sucesso",
  "usuario": {
    "id": 2,
    "email": "maria@example.com"
  }
}
```

---

### GET `/usuarios`
List all users (authenticated users only).

**Auth**: Required

**Response** (200):
```json
[
  {
    "id": 1,
    "email": "joao@example.com",
    "username_slug": "joaosilva",
    "created_at": "2024-01-01T00:00:00.000Z"
  }
]
```

---

## 🤝 Social Features

### POST `/usuarios/:id/follow`
Follow a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to follow

**Response** (200):
```json
{
  "message": "Usuário seguido com sucesso"
}
```

---

### DELETE `/usuarios/:id/follow`
Unfollow a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to unfollow

**Response** (200):
```json
{
  "message": "Deixou de seguir o usuário"
}
```

---

### POST `/usuarios/:id/block`
Block a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to block

**Response** (200):
```json
{
  "message": "Usuário bloqueado com sucesso"
}
```

---

### DELETE `/usuarios/:id/block`
Unblock a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to unblock

**Response** (200):
```json
{
  "message": "Usuário desbloqueado com sucesso"
}
```

---

### POST `/usuarios/:id/mute`
Mute a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to mute

**Response** (200):
```json
{
  "message": "Usuário silenciado com sucesso"
}
```

---

### DELETE `/usuarios/:id/mute`
Unmute a user.

**Auth**: Required  
**Parameters**: `id` (integer) - User ID to unmute

**Response** (200):
```json
{
  "message": "Usuário removido dos silenciados"
}
```

---

## �� Post Management

### POST `/posts`
Create a new post.

**Auth**: Required  
**Rate Limit**: 10 posts per minute per user

**Request Body**:
```json
{
  "nome": "Título do Post",
  "preco": 99.99,
  "descricao": "Descrição detalhada do post",
  "tipo": "produto"
}
```

**Response** (201):
```json
{
  "message": "Post criado com sucesso",
  "post": {
    "id": 1,
    "tipo": "produto",
    "usuario_id": 1,
    "created_by": 1,
    "timestamp": "2024-11-02T00:00:00.000Z"
  }
}
```

---

### GET `/posts`
List all posts (public).

**Response** (200):
```json
[
  {
    "id": 1,
    "tipo": "produto",
    "usuario_id": 1,
    "nomes": [{"nome": "Título do Post", "timestamp": "..."}],
    "precos": [{"preco": "99.99", "timestamp": "..."}],
    "descricoes": [{"descricao": "Descrição...", "timestamp": "..."}]
  }
]
```

---

### GET `/posts/:id`
Get post by ID (public).

**Parameters**: `id` (integer) - Post ID

**Response** (200):
```json
{
  "id": 1,
  "tipo": "produto",
  "usuario_id": 1,
  "nomes": [...],
  "precos": [...],
  "descricoes": [...]
}
```

---

### PUT `/posts/:id`
Update post (must be owner).

**Auth**: Required  
**Parameters**: `id` (integer) - Post ID

**Request Body**:
```json
{
  "nome": "Novo Título",
  "preco": 89.99,
  "descricao": "Nova descrição"
}
```

**Response** (200):
```json
{
  "message": "Post atualizado com sucesso"
}
```

---

### DELETE `/posts/:id`
Delete post (must be owner).

**Auth**: Required  
**Parameters**: `id` (integer) - Post ID

**Response** (200):
```json
{
  "message": "Post deletado com sucesso"
}
```

---

## 🖼️ Image Management

### POST `/imagens`
Upload image with AI moderation.

**Auth**: Required  
**Rate Limit**: 20 uploads per minute per user  
**Content-Type**: `multipart/form-data`

**Form Data**:
- `file` (file): Image file

**Supported Formats**: JPG, JPEG, PNG, GIF, WebP  
**Max Size**: 3MB

**Response** (201):
```json
{
  "message": "Imagem criada com sucesso"
}
```

**Error if moderation fails** (400):
```json
{
  "error": "Imagem rejeitada: NSFW content detected"
}
```

---

### GET `/imagens/user/:userId`
Get all images uploaded by a user.

**Parameters**: `userId` (integer) - User ID

**Response** (200):
```json
[
  {
    "id": 1,
    "uploaded_by": 1,
    "imagem_url": "https://cdn.feirinhadaesquina.com.br/imagens/img_12345.jpg",
    "uploaded_at": "2024-11-02T00:00:00.000Z",
    "file_size": "245678",
    "mime_type": "image/jpeg"
  }
]
```

---

### DELETE `/imagens/:id`
Delete image by ID.

**Parameters**: `id` (integer) - Image ID

**Response** (200):
```json
{
  "message": "Imagem deletada com sucesso"
}
```

---

## 📍 CEP (Postal Code) Management

### POST `/cep`
Add CEP to user's account.

**Auth**: Required  
**Rate Limit**: 20 requests per minute per IP

**Request Body**:
```json
{
  "cep": "01310100"
}
```

**Validation**: Must be exactly 8 digits

**Response** (201):
```json
{
  "message": "CEP adicionado com sucesso",
  "cep": {
    "cep": "01310100",
    "logradouro": "Avenida Paulista",
    "bairro": "Bela Vista",
    "localidade": "São Paulo",
    "uf": "SP",
    "estado": "São Paulo",
    "regiao": "Sudeste"
  }
}
```

---

### GET `/cep/:cep`
Get CEP information (public).

**Parameters**: `cep` (string) - 8-digit postal code

**Response** (200):
```json
{
  "cep": "01310100",
  "logradouro": "Avenida Paulista",
  "bairro": "Bela Vista",
  "localidade": "São Paulo",
  "uf": "SP",
  "estado": "São Paulo",
  "regiao": "Sudeste"
}
```

---

### GET `/cep/me`
Get all CEPs associated with current user.

**Auth**: Required

**Response** (200):
```json
[
  {
    "cep": "01310100",
    "logradouro": "Avenida Paulista",
    "localidade": "São Paulo",
    "uf": "SP"
  }
]
```

---

## ❌ Error Responses

### 400 Bad Request
```json
{
  "error": "Dados inválidos",
  "details": ["Email é obrigatório"]
}
```

### 401 Unauthorized
```json
{
  "error": "Não autenticado"
}
```

### 403 Forbidden
```json
{
  "error": "Acesso negado"
}
```

### 404 Not Found
```json
{
  "error": "Recurso não encontrado"
}
```

### 409 Conflict
```json
{
  "error": "Email já está em uso"
}
```

### 413 Payload Too Large
```json
{
  "error": "Arquivo muito grande! Tamanho máximo: 3MB"
}
```

### 429 Too Many Requests
```json
{
  "error": "Máximo 10 tentativas de login por IP a cada 15 minutos"
}
```

### 500 Internal Server Error
```json
{
  "error": "Erro interno do servidor"
}
```

---

## ⏱️ Rate Limiting

| Endpoint | Limit | Window | Scope |
|----------|-------|--------|-------|
| `/register` | 5 | 15 min | IP |
| `/auth/login` | 10 | 15 min | IP |
| `/auth/reset-password-request` | 3 | 1 hour | IP |
| `/cep` | 20 | 1 min | IP |
| `/usuarios` (POST) | 5 | 15 min | User |
| `/posts` (POST) | 10 | 1 min | User |
| `/imagens` (POST) | 20 | 1 min | User |
| `/auth/change-password` | 3 | 1 hour | User |

---

## 🔒 Security Features

### Input Validation
- Joi schema validation on all inputs
- SQL injection prevention
- XSS protection with sanitization
- CSRF protection

### File Upload Security
- MIME type validation
- File signature verification (magic numbers)
- AI content moderation via SightEngine
- Size limits (3MB max)
- Malicious pattern detection

### Authentication & Authorization
- Session-based authentication
- Bcrypt password hashing (12 rounds)
- Password history tracking (prevents reuse)
- Two-factor authentication (TOTP)
- Session expiration and cleanup
- IP and device tracking

### General Security
- Rate limiting (IP and user-based)
- Security headers (CSP, HSTS, X-Frame-Options)
- CORS configuration
- Activity logging
- Automatic session cleanup

---

## 🌐 CORS Configuration

**Allowed Origins**:
- `https://feirinhadaesquina.com.br`
- `https://www.feirinhadaesquina.com.br`
- `https://feirinhadaesquina.com.br`
- `https://www.feirinhadaesquina.com.br`
- `http://localhost:5173` (Frontend dev)
- Development: Private network ranges (192.168.x.x, 10.x.x.x) when `PERMISSIVE_DEV_CORS=true`

**Allowed Methods**: `GET`, `POST`, `PUT`, `DELETE`, `PATCH`, `OPTIONS`

**Allowed Headers**: `Content-Type`, `Authorization`

---

## 📚 Related Documentation

- [Images System](./IMAGES_SYSTEM.md) - Detailed image upload and moderation
- [Rate Limiting](./RATE_LIMITING.md) - Rate limiting configuration
- [Security](./SECURITY_USER_ENDPOINTS.md) - Security best practices
- [Database Sessions](./DATABASE_SESSIONS.md) - Session management
- [Two-Factor Authentication](./SECURITY_API_ACCESS_CONTROL.md) - 2FA implementation
- [Activity Logging](./ACTIVITY_LOG_SERVICE.md) - User activity tracking

---

**API Version**: 2.0.0  
**Last Updated**: November 2, 2024
