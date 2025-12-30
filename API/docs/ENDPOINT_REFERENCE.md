# API Endpoint Reference

**Last Updated**: November 23, 2025  
**API Version**: 2.2.0

Complete reference for all API endpoints including authentication requirements and response formats.

---

## Table of Contents

1. [Authentication & Sessions](#authentication--sessions)
2. [Two-Factor Authentication (2FA)](#two-factor-authentication-2fa)
3. [User Management](#user-management)
4. [Social Features](#social-features)
5. [Posts](#posts)
6. [Post Temporal Attributes](#post-temporal-attributes)
7. [Images](#images)
8. [CEP (Address Management)](#cep-address-management)

---

## Authentication & Sessions

### POST /register

**Authentication**: ❌ Not Required (Public)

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

**Rate Limit**: 3 requests per 15 minutes (IP-based)

---

### POST /auth/login

**Authentication**: ❌ Not Required (Public)

**Description**: Authenticate user credentials and create session. Returns 2FA requirement status if enabled.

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

**Rate Limit**: 100 requests per 15 minutes (IP-based)

---

### GET /auth/verify-email

**Authentication**: ❌ Not Required (Public)

**Description**: Verify user email address using token sent via email.

**Query Parameters**:
- `token` (required): Email verification token

**Success Response** (200):
```json
{
  "message": "Email verificado com sucesso"
}
```

---

### POST /auth/reset-password-request

**Authentication**: ❌ Not Required (Public)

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
  "message": "Se o email existir, você receberá instruções para redefinir sua senha"
}
```

**Rate Limit**: 3 requests per 15 minutes (IP-based)

---

### POST /auth/reset-password

**Authentication**: ❌ Not Required (Public)

**Description**: Reset password using token from email.

**Request Body**:
```json
{
  "token": "reset_token_here",
  "newPassword": "NewSecurePassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "Senha redefinida com sucesso"
}
```

---

### POST /auth/logout

**Authentication**: ✅ Required

**Description**: Logout from current session.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "message": "Logout bem-sucedido"
}
```

**Rate Limit**: 10 requests per hour (User-based)

---

### POST /auth/logout-all

**Authentication**: ✅ Required

**Description**: Logout from all active sessions.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "message": "Logout de todas as sessões bem-sucedido",
  "deletedSessions": 5
}
```

**Rate Limit**: 5 requests per hour (User-based)

---

### GET /auth/me

**Authentication**: ✅ Required

**Description**: Get current authenticated user's basic information.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "id": 1,
  "email": "user@example.com",
  "email_validado": true,
  "banned": false,
  "two_factor_enabled": true,
  "two_factor_required": false,
  "created_at": "2025-11-23T10:00:00.000Z"
}
```

---

### GET /auth/profile

**Authentication**: ✅ Required

**Description**: Get current authenticated user's complete profile including social media and contact info.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "id": 1,
  "email": "user@example.com",
  "email_validado": true,
  "nome": "John Doe",
  "whatsapp": "5511999999999",
  "instagram": "username",
  "facebook": "username",
  "banned": false,
  "two_factor_enabled": true,
  "created_at": "2025-11-23T10:00:00.000Z"
}
```

---

### PUT /auth/change-password

**Authentication**: ✅ Required

**Description**: Change user password (requires current password).

**Request Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "currentPassword": "OldPassword123!",
  "newPassword": "NewSecurePassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "Senha alterada com sucesso"
}
```

**Rate Limit**: 5 requests per hour (User-based)

---

### DELETE /auth/me

**Authentication**: ✅ Required

**Description**: Soft delete user account (sets deletado flag).

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "message": "Conta deletada com sucesso"
}
```

**Rate Limit**: 2 requests per day (User-based)

---

## Two-Factor Authentication (2FA)

### POST /auth/2fa/setup

**Authentication**: ✅ Required

**Description**: Generate TOTP secret and QR code for 2FA setup.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "secret": "BASE32_SECRET_HERE",
  "qrCode": "data:image/png;base64,iVBORw0KGgo...",
  "backupCodes": [
    "XXXX-XXXX-XXXX",
    "YYYY-YYYY-YYYY",
    "ZZZZ-ZZZZ-ZZZZ"
  ],
  "message": "Escaneie o QR code com seu aplicativo autenticador"
}
```

**Rate Limit**: 5 requests per hour (User-based)

---

### POST /auth/2fa/verify-setup

**Authentication**: ✅ Required

**Description**: Verify TOTP token and enable 2FA.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "token": "123456"
}
```

**Success Response** (200):
```json
{
  "message": "2FA ativado com sucesso"
}
```

**Rate Limit**: 5 requests per hour (User-based)

---

### POST /auth/2fa/verify-login

**Authentication**: ❌ Not Required (Public - used during login flow)

**Description**: Complete login with 2FA verification.

**Request Body**:
```json
{
  "sessionId": "temp_session_id",
  "token": "123456",
  "method": "totp"
}
```

or with backup code:

```json
{
  "sessionId": "temp_session_id",
  "backupCode": "XXXX-XXXX-XXXX",
  "method": "backup_code"
}
```

**Success Response** (200):
```json
{
  "message": "2FA verificado com sucesso",
  "token": "cuid_token_here",
  "usuario": {
    "nome": "John Doe",
    "email": "user@example.com"
  }
}
```

**Rate Limit**: 100 requests per 15 minutes (IP-based)

---

### POST /auth/2fa/disable

**Authentication**: ✅ Required

**Description**: Disable 2FA (requires password confirmation).

**Request Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "password": "CurrentPassword123!"
}
```

**Success Response** (200):
```json
{
  "message": "2FA desativado com sucesso"
}
```

**Rate Limit**: 5 requests per hour (User-based)

---

### POST /auth/2fa/regenerate-backup-codes

**Authentication**: ✅ Required

**Description**: Generate new backup codes (invalidates old ones).

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "backupCodes": [
    "AAAA-AAAA-AAAA",
    "BBBB-BBBB-BBBB",
    "CCCC-CCCC-CCCC"
  ],
  "message": "Novos códigos de backup gerados"
}
```

**Rate Limit**: 3 requests per day (User-based)

---

### GET /auth/2fa/status

**Authentication**: ✅ Required

**Description**: Get current 2FA configuration status.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "two_factor_enabled": true,
  "two_factor_required": false,
  "backup_codes_remaining": 3,
  "last_used": "2025-11-20T15:30:00.000Z"
}
```

---

### POST /auth/trust-device

**Authentication**: ✅ Required

**Description**: Mark current device as trusted (disables IP checks for this session).

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "message": "Dispositivo marcado como confiável",
  "sessionId": "session_id_here"
}
```

**Rate Limit**: 5 per hour per user, 15 per hour per IP (Hybrid)

---

### GET /auth/security-info

**Authentication**: ✅ Required

**Description**: Get security information about user's active sessions.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "sessions": [
    {
      "id": "session_id_1",
      "created_at": "2025-11-23T10:00:00.000Z",
      "last_used_at": "2025-11-23T12:00:00.000Z",
      "trusted_device": true,
      "ip_address": "192.168.1.100",
      "ip_change_count": 0,
      "device": "Chrome on Windows",
      "location": "São Paulo, BR"
    }
  ],
  "total_sessions": 3,
  "two_factor_enabled": true
}
```

---

### DELETE /auth/sessions/:sessionId

**Authentication**: ✅ Required

**Description**: Revoke a specific session.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `sessionId`: Session ID to revoke

**Success Response** (200):
```json
{
  "message": "Sessão revogada com sucesso"
}
```

**Rate Limit**: 10 requests per hour (User-based)

---

## User Management

### POST /usuarios

**Authentication**: ❌ Not Required (Public - administrative creation)

**Description**: Create new user (administrative endpoint).

**Request Body**:
```json
{
  "email": "admin@example.com",
  "senha": "SecurePassword123!",
  "nome": "Admin User",
  "whatsapp": "5511999999999"
}
```

**Success Response** (201):
```json
{
  "message": "Usuário criado com sucesso",
  "usuario": {
    "id": 2,
    "email": "admin@example.com",
    "created_at": "2025-11-23T10:00:00.000Z"
  }
}
```

**Rate Limit**: 5 requests per hour (IP-based)

---

### GET /usuarios

**Authentication**: ✅ Required

**Description**: Get paginated list of users.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Query Parameters**:
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 10, max: 100)

**Success Response** (200):
```json
{
  "usuarios": [
    {
      "username_slug": "john-doe",
      "nome": "John Doe",
      "whatsapp": "5511999999999",
      "instagram": "johndoe",
      "facebook": "johndoe"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 50,
    "totalPages": 5
  }
}
```

---

## Social Features

### POST /usuarios/:id/follow

**Authentication**: ✅ Required

**Description**: Follow a user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to follow

**Success Response** (200):
```json
{
  "message": "Usuário seguido com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### DELETE /usuarios/:id/follow

**Authentication**: ✅ Required

**Description**: Unfollow a user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to unfollow

**Success Response** (200):
```json
{
  "message": "Você deixou de seguir o usuário"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### POST /usuarios/:id/block

**Authentication**: ✅ Required

**Description**: Block a user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to block

**Success Response** (200):
```json
{
  "message": "Usuário bloqueado com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### DELETE /usuarios/:id/block

**Authentication**: ✅ Required

**Description**: Unblock a user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to unblock

**Success Response** (200):
```json
{
  "message": "Usuário desbloqueado com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### POST /usuarios/:id/mute

**Authentication**: ✅ Required

**Description**: Mute a user's content.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to mute

**Success Response** (200):
```json
{
  "message": "Usuário silenciado com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### DELETE /usuarios/:id/mute

**Authentication**: ✅ Required

**Description**: Unmute a user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: User ID to unmute

**Success Response** (200):
```json
{
  "message": "Usuário dessilenciado com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

## Posts

### POST /posts

**Authentication**: ✅ Required

**Description**: Create a new marketplace post.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "nome": "Fresh Organic Tomatoes",
  "descricao": "Locally grown organic tomatoes",
  "preco": 15.99,
  "tipo": "produto",
  "direita": false,
  "usuario_id": 1,
  "cooperativa_id": null,
  "grupo_id": null
}
```

**Success Response** (201):
```json
{
  "message": "Post criado com sucesso",
  "post": {
    "id": 1,
    "tipo": "produto",
    "direita": false,
    "aprovado": false,
    "usuario_id": 1,
    "created_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z",
    "nome": "Fresh Organic Tomatoes",
    "descricao": "Locally grown organic tomatoes",
    "preco": 15.99
  }
}
```

**Rate Limit**: 30 requests per hour (User-based)

---

### GET /posts

**Authentication**: ❌ Not Required (Public)

**Description**: Get paginated list of approved posts.

**Query Parameters**:
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 10, max: 100)
- `tipo` (optional): Filter by post type
- `excludeDireita` (optional): Exclude posts marked as "direita" (boolean)

**Success Response** (200):
```json
{
  "posts": [
    {
      "id": 1,
      "tipo": "produto",
      "aprovado": true,
      "nome": "Fresh Organic Tomatoes",
      "descricao": "Locally grown organic tomatoes",
      "preco": 15.99,
      "usuario": {
        "nome": "John Doe"
      },
      "timestamp": "2025-11-23T10:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 50,
    "totalPages": 5
  }
}
```

---

### GET /posts/:postId

**Authentication**: ❌ Not Required (Public)

**Description**: Get detailed information about a specific post.

**URL Parameters**:
- `postId`: Post ID

**Success Response** (200):
```json
{
  "id": 1,
  "tipo": "produto",
  "aprovado": true,
  "direita": false,
  "nome": "Fresh Organic Tomatoes",
  "descricao": "Locally grown organic tomatoes",
  "preco": 15.99,
  "timestamp": "2025-11-23T10:00:00.000Z",
  "usuario": {
    "nome": "John Doe"
  },
  "imagens": [
    {
      "id": 1,
      "imagem_url": "https://cdn.example.com/image.jpg",
      "approved": true
    }
  ]
}
```

---

### PUT /posts/:postId

**Authentication**: ✅ Required

**Description**: Update post (requires ownership or group/cooperativa membership).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID to update

**Request Body**:
```json
{
  "tipo": "produto",
  "direita": false,
  "aprovado": true
}
```

**Success Response** (200):
```json
{
  "message": "Post atualizado com sucesso",
  "post": {
    "id": 1,
    "tipo": "produto",
    "direita": false,
    "aprovado": true,
    "timestamp": "2025-11-23T10:00:00.000Z"
  }
}
```

**Rate Limit**: 30 requests per hour (User-based)

---

### DELETE /posts/:postId

**Authentication**: ✅ Required

**Description**: Delete post (requires ownership or group/cooperativa membership).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID to delete

**Success Response** (200):
```json
{
  "message": "Post deletado com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### GET /posts/:postId/approval-status

**Authentication**: ❌ Not Required (Public)

**Description**: Check if post is approved for public display.

**URL Parameters**:
- `postId`: Post ID

**Success Response** (200):
```json
{
  "postId": 1,
  "aprovado": true,
  "message": "Post está aprovado"
}
```

---

## Post Temporal Attributes

### POST /posts/:postId/nome

**Authentication**: ✅ Required

**Description**: Add/update post name (creates temporal record).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID

**Request Body**:
```json
{
  "nome": "Updated Product Name",
  "aprovado": false
}
```

**Success Response** (201):
```json
{
  "message": "Nome adicionado com sucesso",
  "post_nome": {
    "post_id": 1,
    "nome": "Updated Product Name",
    "modified_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z",
    "aprovado": false
  }
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### POST /posts/:postId/descricao

**Authentication**: ✅ Required

**Description**: Add/update post description (creates temporal record).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID

**Request Body**:
```json
{
  "descricao": "Updated detailed description",
  "aprovado": false
}
```

**Success Response** (201):
```json
{
  "message": "Descrição adicionada com sucesso",
  "post_descricao": {
    "post_id": 1,
    "descricao": "Updated detailed description",
    "modified_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z",
    "aprovado": false
  }
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### POST /posts/:postId/preco

**Authentication**: ✅ Required

**Description**: Add/update post price (creates temporal record).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID

**Request Body**:
```json
{
  "preco": 19.99
}
```

**Success Response** (201):
```json
{
  "message": "Preço adicionado com sucesso",
  "post_preco": {
    "post_id": 1,
    "preco": 19.99,
    "modified_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z"
  }
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### POST /posts/:postId/imagem

**Authentication**: ✅ Required

**Description**: Link existing image to post (creates temporal record).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID

**Request Body**:
```json
{
  "imagemId": 5
}
```

**Success Response** (201):
```json
{
  "message": "Imagem vinculada ao post com sucesso",
  "post_imagem": {
    "post_id": 1,
    "imagem_id": 5,
    "modified_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z"
  }
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### DELETE /posts/:postId/imagem/:imagemId

**Authentication**: ✅ Required

**Description**: Unlink image from post.

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `postId`: Post ID
- `imagemId`: Image ID to unlink

**Success Response** (200):
```json
{
  "message": "Imagem removida do post com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### GET /posts/:postId/imagens

**Authentication**: ❌ Not Required (Public)

**Description**: Get all images associated with a post.

**URL Parameters**:
- `postId`: Post ID

**Success Response** (200):
```json
{
  "imagens": [
    {
      "id": 5,
      "imagem_url": "https://cdn.example.com/image1.jpg",
      "uploaded_by": 1,
      "uploaded_at": "2025-11-23T09:00:00.000Z",
      "approved": true,
      "ai_confidence": 0.95,
      "auto_description": "Product photo",
      "file_size": "1048576",
      "mime_type": "image/jpeg"
    }
  ]
}
```

---

## Images

### POST /imagens

**Authentication**: ✅ Required

**Description**: Upload new image with AI moderation.

**Request Headers**:
```
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

**Request Body** (multipart/form-data):
- `file`: Image file (max 3MB, JPEG/PNG/WEBP)

**Success Response** (201):
```json
{
  "message": "Imagem enviada com sucesso",
  "imagem": {
    "id": 5,
    "imagem_url": "https://cdn.example.com/image.jpg",
    "uploaded_by": 1,
    "uploaded_at": "2025-11-23T10:00:00.000Z",
    "file_size": "1048576",
    "mime_type": "image/jpeg",
    "approved": true,
    "ai_confidence": 0.95,
    "auto_description": "Product photo"
  }
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

### GET /imagens/user/:userId

**Authentication**: ❌ Not Required (Public)

**Description**: Get all images uploaded by a specific user.

**URL Parameters**:
- `userId`: User ID

**Success Response** (200):
```json
{
  "imagens": [
    {
      "id": 5,
      "imagem_url": "https://cdn.example.com/image.jpg",
      "uploaded_by": 1,
      "uploaded_at": "2025-11-23T10:00:00.000Z",
      "approved": true,
      "file_size": "1048576",
      "mime_type": "image/jpeg"
    }
  ]
}
```

---

### DELETE /imagens/:id

**Authentication**: ✅ Required

**Description**: Delete image (soft delete - sets deleted flag).

**Request Headers**:
```
Authorization: Bearer <token>
```

**URL Parameters**:
- `id`: Image ID

**Success Response** (200):
```json
{
  "message": "Imagem deletada com sucesso"
}
```

**Rate Limit**: 20 requests per hour (User-based)

---

## CEP (Address Management)

### POST /cep

**Authentication**: ✅ Required

**Description**: Add CEP (Brazilian postal code) to user's profile. Fetches address data from ViaCEP API.

**Request Headers**:
```
Authorization: Bearer <token>
```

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
  "cep": {
    "id": 1,
    "cep": "01310100",
    "logradouro": "Avenida Paulista",
    "bairro": "Bela Vista",
    "localidade": "São Paulo",
    "uf": "SP",
    "estado": "São Paulo",
    "regiao": "Sudeste",
    "ibge_code": "3550308",
    "created_by": 1,
    "timestamp": "2025-11-23T10:00:00.000Z"
  }
}
```

**Rate Limit**: 10 requests per 15 minutes (IP-based)

---

### GET /cep/:cep

**Authentication**: ❌ Not Required (Public)

**Description**: Get address information for a CEP.

**URL Parameters**:
- `cep`: 8-digit CEP (only numbers)

**Success Response** (200):
```json
{
  "cep": "01310100",
  "logradouro": "Avenida Paulista",
  "bairro": "Bela Vista",
  "localidade": "São Paulo",
  "uf": "SP",
  "estado": "São Paulo",
  "regiao": "Sudeste",
  "ibge_code": "3550308"
}
```

---

### GET /me/ceps

**Authentication**: ✅ Required

**Description**: Get all CEPs associated with current user.

**Request Headers**:
```
Authorization: Bearer <token>
```

**Success Response** (200):
```json
{
  "ceps": [
    {
      "id": 1,
      "cep": "01310100",
      "logradouro": "Avenida Paulista",
      "bairro": "Bela Vista",
      "localidade": "São Paulo",
      "uf": "SP",
      "estado": "São Paulo",
      "regiao": "Sudeste",
      "timestamp": "2025-11-23T10:00:00.000Z"
    }
  ]
}
```

---

## Common Response Formats

### Error Response

All endpoints may return error responses in the following format:

**400 Bad Request**:
```json
{
  "error": "Validation error message",
  "details": [
    "Field 'email' is required",
    "Field 'senha' must be at least 8 characters"
  ]
}
```

**401 Unauthorized**:
```json
{
  "error": "Token inválido ou expirado"
}
```

**403 Forbidden**:
```json
{
  "error": "Você não tem permissão para acessar este recurso"
}
```

**404 Not Found**:
```json
{
  "error": "Recurso não encontrado"
}
```

**429 Too Many Requests**:
```json
{
  "error": "Limite de requisições excedido",
  "details": ["Máximo de 100 requisições por 15 minutos"]
}
```

**500 Internal Server Error**:
```json
{
  "error": "Erro interno do servidor"
}
```

---

## Rate Limiting Summary

### IP-Based Limiters (Public Endpoints)
- **Registration**: 3 requests / 15 minutes
- **Login**: 100 requests / 15 minutes
- **Password Reset Request**: 3 requests / 15 minutes
- **CEP Lookup**: 10 requests / 15 minutes
- **User Creation**: 5 requests / hour

### User-Based Limiters (Authenticated Endpoints)
- **Post Creation**: 30 requests / hour
- **Post Update**: 30 requests / hour
- **Post Delete**: 20 requests / hour
- **Post Temporal Attributes**: 20 requests / hour
- **Image Upload**: 20 requests / hour
- **Image Delete**: 20 requests / hour
- **Social Actions** (follow/block/mute): 20 requests / hour
- **Password Change**: 5 requests / hour
- **Logout**: 10 requests / hour
- **Logout All**: 5 requests / hour
- **2FA Setup**: 5 requests / hour
- **2FA Disable**: 5 requests / hour
- **Backup Codes Regeneration**: 3 requests / day
- **Account Deletion**: 2 requests / day
- **Session Revocation**: 10 requests / hour

### Hybrid Limiters (Combined IP + User)
- **Trust Device**: 5 per hour per user, 15 per hour per IP
- **2FA Verification During Setup**: 5 per hour per user

---

## Notes

1. **Authentication**: Endpoints marked with ✅ require an `Authorization: Bearer <token>` header
2. **Timestamps**: All timestamps are in ISO 8601 format with millisecond precision
3. **Pagination**: Default limit is 10, maximum is 100
4. **File Uploads**: Maximum file size is 3MB for images
5. **AI Moderation**: Images are automatically analyzed by SightEngine
6. **Temporal Tables**: Post attributes (nome, descricao, preco) maintain complete history
7. **Soft Deletes**: User accounts and images use soft delete (flag, not removal)
8. **Enhanced Ownership**: Posts can belong to users, cooperativas, or grupos

---

**For detailed architecture and implementation details, see:**
- [Controllers Documentation](./controllers/README.md)
- [Complete API Reference](./API_ENDPOINTS.md)
- [Architecture Overview](./README.md#-architecture-overview)

---

**Last Updated**: November 23, 2025  
**API Version**: 2.2.0  
**Total Endpoints**: 46  
**© 2025 Feirinha Da Esquina Development Team**
