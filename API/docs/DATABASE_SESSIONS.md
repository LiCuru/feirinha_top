# Database Sessions API Documentation

## Overview

The API now uses database sessions instead of JWT tokens for authentication. Sessions are stored in the PostgreSQL database and provide better security through server-side control.

## User Registration and Management

### POST /register
Register a new user account (automatically creates session).

**Request Body:**
```json
{
  "nome": "User Name",
  "email": "user@example.com",
  "senha": "SecurePass123!"
}
```

**Response (Success):**
```json
{
  "message": "Usuário registrado com sucesso",
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  },
  "sessionToken": "uuid-session-token-here"
}
```

**Password Requirements:**
- Minimum 8 characters
- At least 1 lowercase letter
- At least 1 uppercase letter  
- At least 1 number
- At least 1 special character (@$!%*?&)

## Authentication Endpoints

### POST /auth/login
Login with email and password to create a new session.

**Request Body:**
```json
{
  "email": "user@example.com",
  "senha": "SecurePass123!"
}
```

**Response (Success):**
```json
{
  "message": "Login realizado com sucesso",
  "sessionToken": "uuid-session-token-here",
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

### POST /auth/logout
Logout from current session.

**Headers:**
```
Authorization: Bearer <session-token>
```

**Response:**
```json
{
  "message": "Logout realizado com sucesso"
}
```

### POST /auth/logout-all
Logout from all sessions/devices (requires authentication).

**Headers:**
```
Authorization: Bearer <session-token>
```

**Response:**
```json
{
  "message": "Logout realizado de todos os dispositivos com sucesso"
}
```

### GET /auth/me
Get current user information (requires authentication).

**Headers:**
```
Authorization: Bearer <session-token>
```

**Response:**
```json
{
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

### GET /auth/profile
Get detailed user profile (requires authentication).

**Headers:**
```
Authorization: Bearer <session-token>
```

**Response:**
```json
{
  "user": {
    "id": 1,
    "nome": "User Name",
    "email": "user@example.com"
  }
}
```

## Password Management

### PUT /auth/change-password
Change user password (requires authentication).

**Headers:**
```
Authorization: Bearer <session-token>
```

**Request Body:**
```json
{
  "senhaAtual": "CurrentPassword123!",
  "novaSenha": "NewSecurePass456@"
}
```

**Response (Success):**
```json
{
  "message": "Senha alterada com sucesso"
}
```

**Notes:**
- Requires current password verification
- New password must meet security requirements
- Invalidates all other sessions (forces re-login on other devices)

### POST /auth/reset-password-request
Request password reset (public endpoint).

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "message": "Se o email existir, você receberá instruções de recuperação"
}
```

**Notes:**
- Always returns success message for security
- In production, would send reset email
- Currently logs reset token to console for development

## Authentication Methods

### Bearer Token (Recommended)
Include the session token in the Authorization header:
```
Authorization: Bearer <session-token>
```

### Cookie (Optional)
The session token can also be sent as a cookie named `session`.

## Session Management

### Session Expiration
- Sessions expire after 24 hours of inactivity
- Sessions are automatically extended on each authenticated request (sliding expiration)
- Expired sessions are automatically cleaned up every hour

### Session Security Features
- **Server-side storage**: Session data is stored in the database, not client-side
- **Instant revocation**: Sessions can be immediately invalidated
- **Sliding expiration**: Active sessions are automatically extended
- **Automatic cleanup**: Expired sessions are regularly purged
- **Multiple device support**: Users can be logged in from multiple devices
- **Logout all**: Users can logout from all devices at once
- **Password change security**: Changing password invalidates other sessions

## Rate Limiting

Authentication and user management endpoints are rate limited:
- **Registration**: Maximum 5 users per 15 minutes
- **Login**: Maximum 5 attempts per 15 minutes
- **Password changes**: Maximum 3 changes per hour
- **Password reset requests**: Maximum 3 requests per hour

## Error Responses

### 400 Bad Request
```json
{
  "error": "Dados inválidos",
  "details": ["Senha deve ter pelo menos 8 caracteres"]
}
```

### 401 Unauthorized
```json
{
  "error": "Token de sessão não fornecido"
}
```

### 409 Conflict
```json
{
  "error": "Email já está em uso."
}
```

### 429 Too Many Requests
```json
{
  "error": "Máximo 5 tentativas de login por 15 minutos"
}
```

## Database Schema

The sessions are stored in the `sessao` table:

```sql
CREATE TABLE "sessao" (
    "id" TEXT NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessao_pkey" PRIMARY KEY ("id")
);
```
