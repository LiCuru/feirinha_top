# Complete API Endpoint Reference

**Last Updated:** November 24, 2025  
**API Version:** 2.1  
**Base URL:** `https://api.esquerdacompra.com` (production) or `http://localhost:3000` (development)

---

## Table of Contents

1. [Authentication & Registration](#authentication--registration)
2. [Two-Factor Authentication (2FA)](#two-factor-authentication-2fa)
3. [User Management](#user-management)
4. [Posts/Marketplace](#postsmarketplace)
5. [Post Temporal Attributes](#post-temporal-attributes)
6. [Images](#images)
7. [CEP/ZIP Code](#cepzip-code)
8. [Social Interactions](#social-interactions)

---

## Legend

- 🔓 **Public** - No authentication required
- 🔒 **Authenticated** - Requires valid session token
- 👤 **Owner** - Requires ownership of the resource
- ⚡ **Rate Limited** - Has rate limiting applied

---

## Authentication & Registration

### POST /register 🔓 ⚡

**Description:** Register a new user account and send email verification

**Authentication:** None (public)

**Rate Limit:** 5 requests per 15 minutes (IP-based)

**Request Body:**
```json
{
  "nome": "John Doe",
  "email": "john@example.com",
  "senha": "StrongPassword123!"
}
```

**Response Body (201 Created):**
```json
{
  "message": "Usuário registrado com sucesso. Verifique seu email para ativar sua conta."
}
```

**Notes:**
- Password must be at least 8 characters
- User account created with `email_validado: false`
- Verification email sent automatically
- Does NOT return user data or ID

---

### POST /auth/login 🔓 ⚡

**Description:** Authenticate user credentials and create session

**Authentication:** None (public)

**Rate Limit:** 10 requests per 15 minutes (IP-based)

**Request Body:**
```json
{
  "email": "john@example.com",
  "senha": "StrongPassword123!"
}
```

**Response Body (200 OK) - Without 2FA:**
```json
{
  "message": "Login realizado com sucesso",
  "requiresTwoFactor": false,
  "sessionToken": "abc123xyz...",
  "user": {
    "nome": "John Doe",
    "email": "john@example.com"
  }
}
```

**Response Body (200 OK) - With 2FA Required:**
```json
{
  "message": "Login requer verificação em duas etapas",
  "requiresTwoFactor": true,
  "email": "john@example.com"
}
```

**Notes:**
- Session token also set as HTTP-only cookie
- User ID is NOT returned in response
- Only nome and email are returned
- If 2FA is enabled, user must complete 2FA verification

---

### POST /auth/logout 🔒 ⚡

**Description:** End current session

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Logout realizado com sucesso"
}
```

---

### POST /auth/logout-all 🔒 ⚡

**Description:** End all sessions for the authenticated user (useful after password change)

**Authentication:** Required (session token)

**Rate Limit:** 3 requests per hour (user-based)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Todas as sessões foram encerradas",
  "sessionsTerminated": 5
}
```

---

### GET /auth/me 🔒

**Description:** Get current authenticated user basic information

**Authentication:** Required (session token)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "user": {
    "id": 123,
    "email": "john@example.com",
    "email_validado": true,
    "username_slug": "john-doe",
    "banned": false,
    "deletado": false
  }
}
```

**Notes:**
- User ID is included (needed for frontend operations)
- Minimal user data from session
- Does not include social media fields

---

### GET /auth/profile 🔒

**Description:** Get detailed user profile with social media links

**Authentication:** Required (session token)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "user": {
    "email": "john@example.com",
    "nome": "John Doe",
    "whatsapp": "+55 11 98765-4321",
    "instagram": "@johndoe",
    "facebook": "johndoe"
  }
}
```

**Notes:**
- User ID is NOT included in response
- Includes social media fields if set
- Returns current name from temporal table

---

### GET /auth/verify-email 🔓

**Description:** Verify email address using token sent to user

**Authentication:** None (public)

**Query Parameters:**
- `token` (required): HMAC verification token

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Email verificado com sucesso"
}
```

---

### PUT /auth/change-password 🔒 ⚡

**Description:** Change password (requires current password)

**Authentication:** Required (session token)

**Rate Limit:** 3 requests per hour (user-based)

**Request Body:**
```json
{
  "senhaAtual": "OldPassword123!",
  "novaSenha": "NewPassword123!"
}
```

**Response Body (200 OK):**
```json
{
  "message": "Senha alterada com sucesso",
  "sessionsTerminated": 4
}
```

**Notes:**
- Current password must be validated
- New password cannot be in password history
- All other sessions are terminated

---

### POST /auth/reset-password-request 🔓 ⚡

**Description:** Request password reset token (sent via email)

**Authentication:** None (public)

**Rate Limit:** 3 requests per hour (IP-based)

**Request Body:**
```json
{
  "email": "john@example.com"
}
```

**Response Body (200 OK):**
```json
{
  "message": "Se o email existir, um link de redefinição será enviado"
}
```

**Notes:**
- Always returns success to prevent email enumeration
- Token expires after 1 hour

---

### POST /auth/reset-password 🔓

**Description:** Reset password using token from email

**Authentication:** None (public)

**Request Body:**
```json
{
  "token": "reset-token-from-email",
  "novaSenha": "NewPassword123!"
}
```

**Response Body (200 OK):**
```json
{
  "message": "Senha redefinida com sucesso"
}
```

---

### DELETE /auth/me 🔒 ⚡

**Description:** Soft delete user account (marks as deleted)

**Authentication:** Required (session token)

**Rate Limit:** 2 requests per day (hybrid: IP + user)

**Request Body:**
```json
{
  "senha": "CurrentPassword123!"
}
```

**Response Body (200 OK):**
```json
{
  "message": "Conta deletada com sucesso"
}
```

**Notes:**
- Requires current password confirmation
- Account marked as deleted (soft delete)
- All sessions terminated
- Account can potentially be restored by admin

---

## Two-Factor Authentication (2FA)

### POST /auth/2fa/setup 🔒 ⚡

**Description:** Setup 2FA - generates secret, QR code, and backup codes

**Authentication:** Required (session token)

**Rate Limit:** 5 requests per hour (user-based)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "2FA configurado com sucesso. Escaneie o QR code e verifique com um código.",
  "secret": "JBSWY3DPEHPK3PXP",
  "qrCodeUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "backupCodes": [
    "ABC123DEF",
    "GHI456JKL",
    "MNO789PQR",
    "STU012VWX",
    "YZA345BCD"
  ]
}
```

**Notes:**
- 2FA not enabled until verified with verify-setup
- Backup codes should be saved securely
- QR code can be scanned with authenticator apps (Google Authenticator, Authy, etc.)

---

### POST /auth/2fa/verify-setup 🔒 ⚡

**Description:** Verify 2FA setup and enable 2FA

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 15 minutes (user-based)

**Request Body:**
```json
{
  "token": "123456"
}
```

**Response Body (200 OK):**
```json
{
  "message": "2FA ativado com sucesso!"
}
```

**Notes:**
- Token is 6-digit TOTP code from authenticator app
- 2FA is enabled only after successful verification
- Backup codes do NOT appear in response (only in setup)

---

### POST /auth/2fa/verify-login 🔓 ⚡

**Description:** Complete login with 2FA verification

**Authentication:** None (called after password verification)

**Rate Limit:** 10 requests per 15 minutes (IP-based)

**Request Body:**
```json
{
  "email": "john@example.com",
  "token": "123456"
}
```

**Or with backup code:**
```json
{
  "email": "john@example.com",
  "backupCode": "ABC123DEF"
}
```

**Response Body (200 OK):**
```json
{
  "message": "Login com 2FA realizado com sucesso",
  "sessionToken": "abc123xyz...",
  "user": {
    "nome": "John Doe",
    "email": "john@example.com"
  }
}
```

---

### POST /auth/2fa/disable 🔒 ⚡

**Description:** Disable 2FA (requires password confirmation)

**Authentication:** Required (session token)

**Rate Limit:** 3 requests per hour (user-based)

**Request Body:**
```json
{
  "senha": "CurrentPassword123!"
}
```

**Response Body (200 OK):**
```json
{
  "message": "2FA desativado com sucesso"
}
```

---

### POST /auth/2fa/regenerate-backup-codes 🔒 ⚡

**Description:** Generate new backup codes (invalidates old ones)

**Authentication:** Required (session token)

**Rate Limit:** 3 requests per hour (user-based)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Códigos de backup regenerados com sucesso",
  "backupCodes": [
    "NEW123ABC",
    "DEF456GHI",
    "JKL789MNO",
    "PQR012STU",
    "VWX345YZA"
  ]
}
```

---

### GET /auth/2fa/status 🔒

**Description:** Get 2FA status and remaining backup codes count

**Authentication:** Required (session token)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "twoFactorEnabled": true,
  "backupCodesRemaining": 3
}
```

---

## User Management

### POST /usuarios 🔓 ⚡

**Description:** Create user (administrative endpoint)

**Authentication:** None (public, but rate limited)

**Rate Limit:** 5 requests per 15 minutes (IP-based)

**Request Body:**
```json
{
  "nome": "Jane Smith",
  "email": "jane@example.com",
  "senha": "SecurePass123!"
}
```

**Response Body (201 Created):**
```json
{
  "message": "Usuário criado com sucesso"
}
```

**Notes:**
- Similar to /register but for administrative use
- Sends verification email

---

### GET /usuarios 🔓

**Description:** List all active users (not deleted, not banned)

**Authentication:** None (public)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "usuarios": [
    {
      "id": 1,
      "nome": "John Doe",
      "username_slug": "john-doe",
      "email": "john@example.com"
    },
    {
      "id": 2,
      "nome": "Jane Smith",
      "username_slug": "jane-smith",
      "email": "jane@example.com"
    }
  ]
}
```

**Notes:**
- User IDs are included in public list
- Only active users (not banned, not deleted)
- Includes latest name from temporal table

---

### GET /usuarios/:id 🔓

**Description:** Get user details by ID

**Authentication:** None (public)

**URL Parameters:**
- `id` (required): User ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "id": 1,
  "nome": "John Doe",
  "username_slug": "john-doe",
  "email": "john@example.com",
  "whatsapp": "+55 11 98765-4321",
  "instagram": "@johndoe",
  "facebook": "johndoe"
}
```

---

## Posts/Marketplace

### POST /posts 🔒 ⚡

**Description:** Create a new marketplace post

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**Request Body:**
```json
{
  "nome": "Organic Tomatoes",
  "descricao": "Fresh organic tomatoes from local farm",
  "preco": 15.50,
  "tipo": "venda"
}
```

**Response Body (201 Created):**
```json
{
  "message": "Post criado com sucesso",
  "post": {
    "id": 42,
    "nome": "Organic Tomatoes",
    "preco": "15.50",
    "descricao": "Fresh organic tomatoes from local farm",
    "tipo": "venda",
    "usuario_id": 1,
    "created_by": 1
  }
}
```

**Notes:**
- Post created with temporal attributes (post_nome, post_descricao, post_preco)
- Content moderation applied automatically
- Preco is optional

---

### GET /posts 🔓

**Description:** List all public posts

**Authentication:** None (public)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "posts": [
    {
      "id": 42,
      "tipo": "venda",
      "timestamp": "2025-11-24T10:30:00.000Z",
      "direita": false,
      "nome": "Organic Tomatoes",
      "preco": "15.50",
      "descricao": "Fresh organic tomatoes from local farm",
      "usuario": {
        "nome": "John Doe"
      }
    }
  ]
}
```

**Notes:**
- Returns posts with latest temporal values
- Excludes banned posts
- direita flag indicates political affiliation

---

### GET /posts/:postId 🔓

**Description:** Get post details by ID

**Authentication:** None (public)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "id": 42,
  "tipo": "venda",
  "timestamp": "2025-11-24T10:30:00.000Z",
  "direita": false,
  "nome": "Organic Tomatoes",
  "preco": "15.50",
  "descricao": "Fresh organic tomatoes from local farm",
  "imagens": [
    {
      "id": 10,
      "imagem_url": "/uploads/image123.jpg",
      "uploaded_by": 1,
      "approved": true
    }
  ],
  "usuario": {
    "nome": "John Doe"
  }
}
```

---

### PUT /posts/:postId 🔒 👤 ⚡

**Description:** Update post (creates new temporal records)

**Authentication:** Required (session token) + Ownership

**Ownership:** User must be:
- Post creator (`created_by`)
- Post owner (`usuario_id`)
- Member of post's cooperativa (via `cooperativa_usuario`)
- Member of post's grupo (via `grupo_usuario`)

**Rate Limit:** 15 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:**
```json
{
  "nome": "Organic Red Tomatoes",
  "descricao": "Updated description",
  "preco": 18.00
}
```

**Response Body (200 OK):**
```json
{
  "message": "Post atualizado com sucesso",
  "post": {
    "id": 42,
    "nome": "Organic Red Tomatoes",
    "preco": "18.00",
    "descricao": "Updated description"
  }
}
```

**Notes:**
- Creates new temporal records (versioning)
- Content moderation applied
- Enhanced ownership verification with cooperativa/grupo support

---

### DELETE /posts/:postId 🔒 👤 ⚡

**Description:** Delete post (cascade deletes temporal records)

**Authentication:** Required (session token) + Ownership

**Ownership:** Same as PUT /posts/:postId

**Rate Limit:** 10 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Post deletado com sucesso"
}
```

---

### GET /posts/:postId/approval-status 🔒 👤

**Description:** Check post approval status (all attributes approved)

**Authentication:** Required (session token) + Ownership

**Ownership:** Same as PUT /posts/:postId

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "post_id": 42,
  "isApproved": true,
  "hasAllAttributes": true,
  "allAttributesApproved": true,
  "details": {
    "hasNome": true,
    "nomeAprovado": true,
    "hasDescricao": true,
    "descricaoAprovado": true,
    "hasPreco": true,
    "hasImagem": true,
    "imagemAprovada": true
  },
  "missing": [],
  "rejected": []
}
```

**Notes:**
- Required attributes: nome, descricao, imagem
- Preco is optional (not required for approval)
- Enhanced ownership verification applied

---

## Post Temporal Attributes

### POST /posts/:postId/nome 🔒 👤 ⚡

**Description:** Update post name (creates temporal record)

**Authentication:** Required (session token) + Ownership

**Rate Limit:** 15 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:**
```json
{
  "nome": "Updated Post Name"
}
```

**Response Body (201 Created):**
```json
{
  "message": "Nome atualizado com sucesso",
  "aprovado": true
}
```

---

### POST /posts/:postId/descricao 🔒 👤 ⚡

**Description:** Update post description (creates temporal record)

**Authentication:** Required (session token) + Ownership

**Rate Limit:** 15 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:**
```json
{
  "descricao": "Updated description text"
}
```

**Response Body (201 Created):**
```json
{
  "message": "Descrição atualizada com sucesso",
  "aprovado": true
}
```

---

### POST /posts/:postId/preco 🔒 👤 ⚡

**Description:** Update post price (creates temporal record)

**Authentication:** Required (session token) + Ownership

**Rate Limit:** 15 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:**
```json
{
  "preco": 25.99
}
```

**Response Body (201 Created):**
```json
{
  "message": "Preço atualizado com sucesso"
}
```

---

### POST /posts/:postId/imagem 🔒 👤 ⚡

**Description:** Link existing image to post (creates temporal record)

**Authentication:** Required (session token) + Ownership

**Rate Limit:** 20 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID

**Request Body:**
```json
{
  "imagem_id": 15
}
```

**Response Body (201 Created):**
```json
{
  "message": "Imagem vinculada ao post com sucesso"
}
```

---

### DELETE /posts/:postId/imagem/:imagemId 🔒 👤 ⚡

**Description:** Unlink image from post

**Authentication:** Required (session token) + Ownership

**Rate Limit:** 15 requests per 10 minutes (user-based)

**URL Parameters:**
- `postId` (required): Post ID
- `imagemId` (required): Image ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Imagem desvinculada do post com sucesso"
}
```

---

## Images

### POST /imagens 🔒 ⚡

**Description:** Upload image file

**Authentication:** Required (session token)

**Rate Limit:** 20 requests per minute (user-based)

**Content-Type:** `multipart/form-data`

**Form Data:**
- `imagem` (required): Image file (max 3MB)

**Response Body (201 Created):**
```json
{
  "message": "Imagem enviada com sucesso",
  "imagem": {
    "id": 15,
    "imagem_url": "/uploads/image-1234567890.jpg",
    "uploaded_by": 1,
    "file_size": 245678,
    "mime_type": "image/jpeg",
    "approved": false
  }
}
```

**Notes:**
- Accepted formats: JPG, PNG, GIF
- Maximum size: 3MB
- Image requires manual approval before appearing in posts

---

### GET /imagens/user/:userId 🔓

**Description:** List all images uploaded by user

**Authentication:** None (public)

**URL Parameters:**
- `userId` (required): User ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "imagens": [
    {
      "id": 15,
      "imagem_url": "/uploads/image-1234567890.jpg",
      "uploaded_by": 1,
      "uploaded_at": "2025-11-24T10:00:00.000Z",
      "approved": true,
      "deleted": false
    }
  ]
}
```

---

### DELETE /imagens/:id 🔒 👤

**Description:** Delete image (marks as deleted)

**Authentication:** Required (session token) + Ownership

**URL Parameters:**
- `id` (required): Image ID

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Imagem deletada com sucesso"
}
```

---

## CEP/ZIP Code

### POST /cep 🔒 ⚡

**Description:** Add CEP to database (fetches from ViaCEP API)

**Authentication:** Required (session token)

**Rate Limit:** 20 requests per minute (user-based)

**Request Body:**
```json
{
  "cep": "01310-100"
}
```

**Response Body (201 Created):**
```json
{
  "message": "CEP adicionado com sucesso",
  "cep": {
    "cep": "01310100",
    "logradouro": "Avenida Paulista",
    "complemento": "lado ímpar",
    "bairro": "Bela Vista",
    "localidade": "São Paulo",
    "uf": "SP",
    "regiao": "Sudeste"
  }
}
```

**Notes:**
- Fetches data from ViaCEP external API
- Creates user-CEP association in cep_usuario table

---

### GET /cep/:cep 🔓

**Description:** Get CEP details from database

**Authentication:** None (public)

**URL Parameters:**
- `cep` (required): CEP code (8 digits, with or without hyphen)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "cep": "01310100",
  "logradouro": "Avenida Paulista",
  "complemento": "lado ímpar",
  "bairro": "Bela Vista",
  "localidade": "São Paulo",
  "uf": "SP",
  "regiao": "Sudeste"
}
```

---

### GET /me/ceps 🔒

**Description:** List all CEPs registered by authenticated user

**Authentication:** Required (session token)

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "ceps": [
    {
      "cep": "01310100",
      "logradouro": "Avenida Paulista",
      "localidade": "São Paulo",
      "uf": "SP"
    }
  ]
}
```

---

## Social Interactions

### POST /usuarios/:id/follow 🔒 ⚡

**Description:** Follow a user

**Authentication:** Required (session token)

**Rate Limit:** 20 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to follow

**Request Body:** None

**Response Body (201 Created):**
```json
{
  "message": "Usuário seguido com sucesso"
}
```

---

### DELETE /usuarios/:id/follow 🔒 ⚡

**Description:** Unfollow a user

**Authentication:** Required (session token)

**Rate Limit:** 20 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to unfollow

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Deixou de seguir o usuário"
}
```

---

### POST /usuarios/:id/block 🔒 ⚡

**Description:** Block a user

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to block

**Request Body:** None

**Response Body (201 Created):**
```json
{
  "message": "Usuário bloqueado com sucesso"
}
```

---

### DELETE /usuarios/:id/block 🔒 ⚡

**Description:** Unblock a user

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to unblock

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Usuário desbloqueado com sucesso"
}
```

---

### POST /usuarios/:id/mute 🔒 ⚡

**Description:** Mute a user

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to mute

**Request Body:** None

**Response Body (201 Created):**
```json
{
  "message": "Usuário silenciado com sucesso"
}
```

---

### DELETE /usuarios/:id/mute 🔒 ⚡

**Description:** Unmute a user

**Authentication:** Required (session token)

**Rate Limit:** 10 requests per 10 minutes (user-based)

**URL Parameters:**
- `id` (required): User ID to unmute

**Request Body:** None

**Response Body (200 OK):**
```json
{
  "message": "Usuário dessilenciado com sucesso"
}
```

---

## Common Error Responses

### 400 Bad Request
```json
{
  "error": "Dados inválidos",
  "details": ["campo é obrigatório"]
}
```

### 401 Unauthorized
```json
{
  "error": "Não autenticado",
  "details": ["Token de sessão não fornecido"]
}
```

### 403 Forbidden
```json
{
  "error": "Acesso negado",
  "details": ["Você não tem permissão para acessar este recurso"]
}
```

### 404 Not Found
```json
{
  "error": "Recurso não encontrado",
  "details": ["Post não encontrado"]
}
```

### 409 Conflict
```json
{
  "error": "Conflito",
  "details": ["Email já cadastrado"]
}
```

### 429 Too Many Requests
```json
{
  "error": "Muitas requisições",
  "details": ["Rate limit excedido. Tente novamente mais tarde."]
}
```

### 500 Internal Server Error
```json
{
  "error": "Erro interno do servidor",
  "details": ["Ocorreu um erro inesperado"]
}
```

---

## Authentication Details

### Session Token

**Format:** Bearer token in Authorization header or HTTP-only cookie

**Header:**
```
Authorization: Bearer abc123xyz...
```

**Cookie:**
```
Cookie: session=abc123xyz...
```

**Notes:**
- Tokens expire after 30 days of absolute time
- No inactivity timeout (better UX for e-commerce)
- Maximum 5 concurrent sessions per user
- Tokens are hashed with Argon2id in database

---

## Enhanced Ownership Verification

Posts can be managed by multiple types of users:

1. **Direct Owner:** User who created the post (`created_by` or `usuario_id`)
2. **Cooperativa Member:** User who is member of the post's cooperativa
3. **Grupo Member:** User who is member of the post's grupo

Membership is tracked in temporal tables (`cooperativa_usuario`, `grupo_usuario`) with latest status verification.

For more details, see [ENHANCED_OWNERSHIP.md](./ENHANCED_OWNERSHIP.md)

---

## Notes on Data Privacy

- User IDs are exposed in public endpoints where necessary for frontend functionality
- Sensitive data (passwords, tokens) are never returned in responses
- Email addresses are returned only for authenticated users
- Social media fields are public
- 2FA secrets and backup codes are returned only during setup/regeneration

---

**© 2025 Feirinha Da Esquina - Complete API Reference** ✅
