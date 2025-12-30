# Complete API Endpoints Reference

**Last Updated**: November 24, 2025  
**API Version**: 2.3.0

Complete reference for all API endpoints including authentication requirements, rate limits, and response formats.

---

## Table of Contents

1. [Authentication & Registration](#authentication--registration)
2. [Two-Factor Authentication (2FA)](#two-factor-authentication-2fa)
3. [Adaptive IP Binding & Security](#adaptive-ip-binding--security)
4. [User Management](#user-management)
5. [Social Features](#social-features)
6. [Posts](#posts)
7. [Post Temporal Attributes](#post-temporal-attributes)
8. [Images](#images)
9. [CEP (Address Management)](#cep-address-management)

---

## Authentication & Registration

### POST /register

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: 5 requests per 15 minutes (IP-based)

**Description**: Create a new user account and send verification email.

**Request Body**:
```json
{
  "email": "user@example.com",
  "senha": "SecurePassword123!",
  "nome": "John Doe",
  "whatsapp": "5511999999999",
  "instagram": "username",
  "facebook": "username"
}
```

**Success Response** (201):
```json
{
  "message": "Usuário registrado com sucesso. Verifique seu email para ativar sua conta."
}
```

**Note**: User ID and email are NOT included in response for privacy/security.

---

### POST /auth/login

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: 10 requests per 15 minutes (IP-based)

**Description**: Authenticate user credentials and create session.

**Request Body**:
```json
{
  "email": "user@example.com",
  "senha": "SecurePassword123!"
}
```

**Success Response - Without 2FA** (200):
```json
{
  "message": "Login bem-sucedido",
  "token": "cuid_token_here",
  "usuario": {
    "nome": "John Doe",
    "email": "user@example.com",
    "two_factor_enabled": false
  }
}
```

**Success Response - With 2FA Required** (200):
```json
{
  "message": "2FA necessário",
  "requiresTwoFactor": true,
  "sessionId": "temp_session_id",
  "methods": ["totp", "backup_code"]
}
```

**Note**: User ID is NOT included in response for privacy/security.

---

### GET /auth/verify-email

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None (single-use tokens)

**Description**: Verify user email address using token sent via email.

**Query Parameters**:
- `token` (required): Verification token from email

**Success Response** (200):
```json
{
  "message": "Email verificado com sucesso"
}
```

---

### POST /auth/reset-password-request

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: 3 requests per hour (IP-based)

**Description**: Request password reset email.

**Request Body**:
```json
{
  "email": "user@example.com"
}
```

**Success Response** (200):
```json
{
  "message": "Se o email existir no sistema, um link de recuperação será enviado."
}
```

---

### POST /auth/reset-password

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None (single-use tokens)

**Description**: Reset password using token from email.

**Request Body**:
```json
{
  "token": "reset_token_from_email",
  "senha": "NewSecurePassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "Senha alterada com sucesso"
}
```

---

### GET /auth/me

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: Get current user information.

**Success Response** (200):
```json
{
  "nome": "John Doe",
  "email": "user@example.com",
  "two_factor_enabled": false,
  "whatsapp": "5511999999999",
  "instagram": "username",
  "facebook": "username"
}
```

**Note**: User ID is NOT included in response for privacy/security.

---

### GET /auth/profile

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: Get comprehensive user profile including stats.

**Success Response** (200):
```json
{
  "usuario": {
    "nome": "John Doe",
    "email": "user@example.com",
    "whatsapp": "5511999999999",
    "instagram": "username",
    "facebook": "username"
  },
  "stats": {
    "postsCount": 10,
    "followersCount": 25,
    "followingCount": 30
  }
}
```

---

### PUT /auth/change-password

**Authentication**: ✅ Required  
**Rate Limit**: 3 requests per hour (user-based)

**Description**: Change user password.

**Request Body**:
```json
{
  "senhaAtual": "CurrentPassword123!",
  "novaSenha": "NewSecurePassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "Senha alterada com sucesso"
}
```

---

### POST /auth/logout

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Logout from current session.

**Success Response** (200):
```json
{
  "message": "Logout realizado com sucesso"
}
```

---

### POST /auth/logout-all

**Authentication**: ✅ Required  
**Rate Limit**: 3 requests per 5 minutes (user-based)

**Description**: Logout from all sessions.

**Success Response** (200):
```json
{
  "message": "Logout de todas as sessões realizado com sucesso"
}
```

---

### DELETE /auth/me

**Authentication**: ✅ Required  
**Rate Limit**: 2 requests per hour (user + 5 per IP)

**Description**: Delete user account permanently.

**Success Response** (200):
```json
{
  "message": "Conta deletada com sucesso"
}
```

---

## Two-Factor Authentication (2FA)

### POST /auth/2fa/setup

**Authentication**: ✅ Required  
**Rate Limit**: 5 requests per hour (user + 10 per IP)

**Description**: Initialize 2FA setup and get QR code.

**Success Response** (200):
```json
{
  "secret": "base32_encoded_secret",
  "qrCode": "data:image/png;base64,...",
  "backupCodes": ["CODE1", "CODE2", ...]
}
```

---

### POST /auth/2fa/verify-setup

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per hour (user + 20 per IP)

**Description**: Verify and activate 2FA with TOTP code.

**Request Body**:
```json
{
  "token": "123456"
}
```

**Success Response** (200):
```json
{
  "message": "2FA ativado com sucesso!"
}
```

**Note**: Backup codes are ONLY provided during initial setup (POST /auth/2fa/setup). They are not returned here.

---

### POST /auth/2fa/verify-login

**Authentication**: ❌ Not Required (Public - after password verification)  
**Rate Limit**: 10 requests per 15 minutes (IP-based)

**Description**: Verify 2FA code during login.

**Request Body**:
```json
{
  "sessionId": "temp_session_id",
  "token": "123456",
  "method": "totp",
  "trustDevice": false
}
```

**Success Response** (200):
```json
{
  "message": "Login bem-sucedido",
  "token": "cuid_token_here",
  "usuario": {
    "nome": "John Doe",
    "email": "user@example.com",
    "two_factor_enabled": true
  }
}
```

---

### POST /auth/2fa/disable

**Authentication**: ✅ Required  
**Rate Limit**: 3 requests per hour (user + 10 per IP)

**Description**: Disable 2FA (requires password confirmation).

**Request Body**:
```json
{
  "senha": "CurrentPassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "2FA desativado com sucesso"
}
```

---

### POST /auth/2fa/regenerate-backup-codes

**Authentication**: ✅ Required  
**Rate Limit**: 3 requests per hour (user + 10 per IP)

**Description**: Generate new backup codes (invalidates old ones).

**Success Response** (200):
```json
{
  "backupCodes": ["CODE1", "CODE2", ...]
}
```

---

### GET /auth/2fa/status

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: Get current 2FA configuration status.

**Success Response** (200):
```json
{
  "enabled": true,
  "method": "totp",
  "backupCodesRemaining": 8
}
```

---

## Adaptive IP Binding & Security

### POST /auth/trust-device

**Authentication**: ✅ Required  
**Rate Limit**: 5 requests per hour (user + 15 per IP)

**Description**: Mark current device/IP as trusted for adaptive IP binding.

**Success Response** (200):
```json
{
  "message": "Dispositivo marcado como confiável"
}
```

---

### GET /auth/security-info

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: Get security information including active sessions.

**Success Response** (200):
```json
{
  "sessions": [
    {
      "id": "session_id",
      "device": "Chrome on Windows",
      "location": "São Paulo, BR",
      "lastActive": "2025-11-24T10:00:00Z",
      "current": true
    }
  ],
  "trustedIPs": ["192.168.1.100"],
  "recentActivity": [...]
}
```

---

### DELETE /auth/sessions/:sessionId

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Revoke a specific session.

**Success Response** (200):
```json
{
  "message": "Sessão revogada com sucesso"
}
```

---

## User Management

### POST /usuarios

**Authentication**: ✅ Required  
**Rate Limit**: 5 requests per 15 minutes (user-based)

**Description**: Create a new user (administrative).

**Request Body**:
```json
{
  "email": "newuser@example.com",
  "senha": "SecurePassword123!",
  "nome": "New User",
  "whatsapp": "5511999999999"
}
```

**Success Response** (201):
```json
{
  "message": "Usuário criado com sucesso"
}
```

**Note**: User ID is NOT included in response.

---

### GET /usuarios

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: List all users (public profiles only).

**Success Response** (200):
```json
{
  "usuarios": [
    {
      "nome": "John Doe",
      "instagram": "username",
      "facebook": "username"
    }
  ]
}
```

**Note**: User IDs and emails are NOT included for privacy.

---

## Social Features

### POST /usuarios/:id/follow

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (user-based)

**Description**: Follow a user.

**Success Response** (200):
```json
{
  "message": "Usuário seguido com sucesso"
}
```

---

### DELETE /usuarios/:id/follow

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (user-based)

**Description**: Unfollow a user.

**Success Response** (200):
```json
{
  "message": "Usuário deixou de ser seguido"
}
```

---

### POST /usuarios/:id/block

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Block a user.

**Success Response** (200):
```json
{
  "message": "Usuário bloqueado com sucesso"
}
```

---

### DELETE /usuarios/:id/block

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Unblock a user.

**Success Response** (200):
```json
{
  "message": "Usuário desbloqueado com sucesso"
}
```

---

### POST /usuarios/:id/mute

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Mute a user.

**Success Response** (200):
```json
{
  "message": "Usuário silenciado com sucesso"
}
```

---

### DELETE /usuarios/:id/mute

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Unmute a user.

**Success Response** (200):
```json
{
  "message": "Usuário dessilenciado com sucesso"
}
```

---

## Posts

### POST /posts

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Create a new post.

**Request Body**:
```json
{
  "nome": "Product Name",
  "descricao": "Product description",
  "preco": 29.99,
  "cooperativa_id": 1,
  "grupo_id": null
}
```

**Success Response** (201):
```json
{
  "message": "Post criado com sucesso",
  "post": {
    "nome": "Product Name",
    "descricao": "Product description",
    "preco": 29.99,
    "aprovado": false
  }
}
```

**Note**: User ID is NOT included in response. Post ownership verified via cooperativa/grupo membership.

---

### GET /posts

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: List all approved posts (marketplace).

**Success Response** (200):
```json
{
  "posts": [
    {
      "nome": "Product Name",
      "descricao": "Product description",
      "preco": 29.99,
      "aprovado": true,
      "created_at": "2025-11-24T10:00:00Z"
    }
  ]
}
```

---

### GET /posts/:postId

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: Get post details by ID.

**Success Response** (200):
```json
{
  "post": {
    "nome": "Product Name",
    "descricao": "Product description",
    "preco": 29.99,
    "aprovado": true,
    "created_at": "2025-11-24T10:00:00Z",
    "imagens": [...]
  }
}
```

---

### PUT /posts/:postId

**Authentication**: ✅ Required  
**Rate Limit**: 15 requests per minute (user-based)

**Description**: Update post (requires ownership).

**Request Body**:
```json
{
  "nome": "Updated Name",
  "descricao": "Updated description",
  "preco": 39.99
}
```

**Success Response** (200):
```json
{
  "message": "Post atualizado com sucesso"
}
```

**Note**: Enhanced ownership verification checks cooperativa/grupo membership.

---

### DELETE /posts/:postId

**Authentication**: ✅ Required  
**Rate Limit**: 10 requests per minute (user-based)

**Description**: Delete post (requires ownership).

**Success Response** (200):
```json
{
  "message": "Post deletado com sucesso"
}
```

---

### GET /posts/:postId/approval-status

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: Check post approval status.

**Success Response** (200):
```json
{
  "aprovado": true,
  "postId": "cuid_here"
}
```

---

## Post Temporal Attributes

### POST /posts/:postId/nome

**Authentication**: ✅ Required  
**Rate Limit**: 15 requests per minute (user-based)

**Description**: Add temporal name entry for post.

**Request Body**:
```json
{
  "nome": "New Product Name"
}
```

**Success Response** (201):
```json
{
  "message": "Nome adicionado com sucesso"
}
```

---

### POST /posts/:postId/descricao

**Authentication**: ✅ Required  
**Rate Limit**: 15 requests per minute (user-based)

**Description**: Add temporal description entry for post.

**Request Body**:
```json
{
  "descricao": "New product description"
}
```

**Success Response** (201):
```json
{
  "message": "Descrição adicionada com sucesso"
}
```

---

### POST /posts/:postId/preco

**Authentication**: ✅ Required  
**Rate Limit**: 15 requests per minute (user-based)

**Description**: Add temporal price entry for post.

**Request Body**:
```json
{
  "preco": 49.99
}
```

**Success Response** (201):
```json
{
  "message": "Preço adicionado com sucesso"
}
```

---

### POST /posts/:postId/imagem

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (user-based)

**Description**: Link existing image to post.

**Request Body**:
```json
{
  "imagem_id": "existing_image_cuid"
}
```

**Success Response** (201):
```json
{
  "message": "Imagem vinculada ao post com sucesso"
}
```

---

### DELETE /posts/:postId/imagem/:imagemId

**Authentication**: ✅ Required  
**Rate Limit**: 15 requests per minute (user-based)

**Description**: Remove image from post.

**Success Response** (200):
```json
{
  "message": "Imagem removida do post com sucesso"
}
```

---

### GET /posts/:postId/imagens

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: Get all images for a post.

**Success Response** (200):
```json
{
  "imagens": [
    {
      "url": "https://...",
      "created_at": "2025-11-24T10:00:00Z"
    }
  ]
}
```

---

## Images

### POST /imagens

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (user-based)

**Description**: Upload image file.

**Request**: Multipart form data with `file` field

**Success Response** (201):
```json
{
  "message": "Imagem criada com sucesso",
  "imagem": {
    "url": "https://storage.url/image.jpg"
  }
}
```

**Note**: User ID is NOT included in response.

---

### GET /imagens/user/:userId

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: Get all images uploaded by a user.

**Success Response** (200):
```json
{
  "imagens": [
    {
      "url": "https://storage.url/image.jpg",
      "created_at": "2025-11-24T10:00:00Z"
    }
  ]
}
```

---

### DELETE /imagens/:id

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (user-based)

**Description**: Delete image (requires ownership).

**Success Response** (200):
```json
{
  "message": "Imagem deletada com sucesso"
}
```

---

## CEP (Address Management)

### POST /cep

**Authentication**: ✅ Required  
**Rate Limit**: 20 requests per minute (IP-based)

**Description**: Add CEP (postal code) to user profile.

**Request Body**:
```json
{
  "cep": "01310100"
}
```

**Success Response** (201):
```json
{
  "message": "CEP adicionado com sucesso",
  "endereco": {
    "cep": "01310100",
    "logradouro": "Avenida Paulista",
    "bairro": "Bela Vista",
    "localidade": "São Paulo",
    "uf": "SP"
  }
}
```

---

### GET /cep/:cep

**Authentication**: ❌ Not Required (Public)  
**Rate Limit**: None

**Description**: Get address information for CEP.

**Success Response** (200):
```json
{
  "cep": "01310100",
  "logradouro": "Avenida Paulista",
  "bairro": "Bela Vista",
  "localidade": "São Paulo",
  "uf": "SP"
}
```

---

### GET /me/ceps

**Authentication**: ✅ Required  
**Rate Limit**: None

**Description**: Get all CEPs for current user.

**Success Response** (200):
```json
{
  "ceps": [
    {
      "cep": "01310100",
      "logradouro": "Avenida Paulista",
      "bairro": "Bela Vista",
      "localidade": "São Paulo",
      "uf": "SP"
    }
  ]
}
```

---

## Security & Privacy Notes

### User ID Protection
User IDs are **NOT** included in any response bodies to prevent:
- User enumeration attacks
- Data scraping
- Privacy violations
- Targeted attacks

### Parameter Sanitization
All route parameters (`:postId`, `:id`, etc.) are:
- Validated against schema (CUID format)
- Sanitized to prevent injection attacks
- Checked for proper format before database queries

### Enhanced Ownership Verification
Posts are verified for ownership through:
1. Direct user ownership check
2. Cooperativa membership verification
3. Grupo membership verification

### Rate Limiting Strategy
- **IP-based**: Public endpoints (prevent brute force, DDoS)
- **User-based**: Authenticated endpoints (fair usage per user)
- **Hybrid**: Sensitive operations (both IP and user limits)

---

## Error Responses

All endpoints return consistent error formats:

### 400 Bad Request
```json
{
  "error": "Validation error message"
}
```

### 401 Unauthorized
```json
{
  "error": "Autenticação necessária"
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

### 429 Too Many Requests
```json
{
  "error": "Máximo de requisições excedido"
}
```

### 500 Internal Server Error
```json
{
  "error": "Erro interno do servidor"
}
```

---

**End of API Endpoints Reference**
