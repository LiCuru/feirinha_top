# Project Structure Explanation
**API Source Code Organization**
**Last Updated:** January 21, 2026

---

## Overview

This document explains the role of key directories and files in the API source code.

---

## 📁 `API/src/types/`

**Purpose:** TypeScript type declarations for external libraries

**Contents:**
```
types/
└── sightengine.d.ts    # Type definitions for SightEngine image moderation API
```

**What it does:**
- Provides TypeScript type definitions for JavaScript libraries that don't have built-in types
- Enables IntelliSense and type checking for external dependencies
- Specifically: `sightengine.d.ts` declares types for the SightEngine image moderation service

**Example:**
```typescript
// Without this file: TypeScript errors on sightengine usage
// With this file: Full type safety and autocomplete
declare module 'sightengine' {
  interface SightEngineClient {
    check(models: string[]): SightEngineClient;
    set_file(file: string): Promise<any>;
  }
  function sightengine(apiUser: string, apiSecret: string): SightEngineClient;
  export = sightengine;
}
```

---

## 📁 `API/src/utils/`

**Purpose:** Utility functions and helpers used across the application

**Contents:**
```
utils/
├── deviceInfo.ts              # Extract device info from user-agent
├── emailVerification.ts       # Email verification token handling
├── errorHandler.ts            # Centralized error handling
├── jsonSerializer.ts          # JSON serialization utilities
├── passwordReset.ts           # Password reset token logic
└── sessionMigration.ts        # Session data migration utilities
```

**What it does:**
- **deviceInfo.ts**: Parses user-agent strings to extract device type, platform, browser info
- **emailVerification.ts**: Generates and validates email verification tokens
- **errorHandler.ts**: Centralizes error handling and response formatting
- **jsonSerializer.ts**: Handles JSON serialization (e.g., BigInt support)
- **passwordReset.ts**: Creates and validates password reset tokens with expiration
- **sessionMigration.ts**: Utilities for migrating old session data

**Example usage:**
```typescript
import { getDeviceInfo } from '../utils/deviceInfo';
import { generateEmailVerificationToken } from '../utils/emailVerification';

// Extract device info from request
const deviceInfo = getDeviceInfo(req);
// { deviceType: 'mobile', platform: 'iOS', browser: 'Safari' }

// Generate verification token
const token = await generateEmailVerificationToken(userId, email);
```

---

## 📄 `API/src/database.ts`

**Purpose:** EMPTY FILE - Not currently used

**Status:** ❌ Empty (0 lines)

**Original intent:** Likely intended for database connection logic but superseded by `prismaClient.ts`

**Action:** Can be safely deleted - all database logic is in `prismaClient.ts`

---

## 📄 `API/src/prismaClient.ts`

**Purpose:** **MAIN DATABASE CLIENT** - Prisma connection singleton

**What it does:**

### 1. Creates Prisma Client Instance
```typescript
export const prisma = new PrismaClient({
    log: ['query', 'info', 'warn', 'error'],
    datasources: effectiveDatabaseUrl ? { db: { url: effectiveDatabaseUrl } } : undefined,
});
```

### 2. Test Environment Detection
- Detects if running in test environment (Jest)
- Detects if running inside Docker container
- Rewrites `database:5432` → `localhost:5432` for host-based tests

### 3. Smart URL Rewriting
```typescript
// Problem: Tests outside Docker can't reach "database:5432"
// Solution: Automatically rewrite to "localhost:5432" when:
//   - NODE_ENV=test OR JEST_WORKER_ID exists
//   - NOT running in Docker (checks /proc/1/cgroup)
```

### 4. Graceful Shutdown
```typescript
// Disconnect Prisma on process exit
process.on('beforeExit', async () => await prisma.$disconnect());
process.on('SIGINT', async () => { await prisma.$disconnect(); process.exit(0); });
process.on('SIGTERM', async () => { await prisma.$disconnect(); process.exit(0); });
```

**Usage throughout the app:**
```typescript
import { prisma } from './prismaClient';

// All database operations use this single instance
const user = await prisma.usuario.findUnique({ where: { id } });
```

**Why it exists:**
- ✅ Single source of truth for database connection
- ✅ Handles test environment edge cases
- ✅ Prevents connection leaks with graceful shutdown
- ✅ Enables query logging for debugging

---

## 📄 `API/src/index.ts`

**Purpose:** **MAIN APPLICATION ENTRY POINT** - Express app setup and routing

**What it does:**

### 1. Application Setup (Lines 1-90)
```typescript
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

export const app = express();
```

### 2. CORS Configuration (Lines 91-150)
```typescript
// Smart CORS that allows:
// - Production: Only specific whitelisted origins
// - Development: Private network ranges (192.168.x.x, 10.x.x.x)
// - Tracks recent CORS decisions for debugging
```

**Features:**
- Detects mobile devices on local network
- Permissive in dev (`PERMISSIVE_DEV_CORS=true`)
- Strict in production
- Logs CORS decisions for troubleshooting

### 3. Middleware Setup
```typescript
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());
app.use(errorHandler);  // Centralized error handling
```

### 4. Route Definitions (Lines 200-600+)
```typescript
// Authentication routes
app.post('/auth/register', validateBody(registerSchema), register);
app.post('/auth/login', validateBody(loginSchema), login);
app.post('/auth/logout', authenticateSession, logout);

// User routes
app.get('/usuarios', getUsuarios);
app.get('/usuarios/:id', validateParams(idSchema), getUsuarioById);

// Post routes
app.post('/posts', authenticateSession, validateBody(postSchema), createPost);
app.get('/posts', getPosts);

// Post temporal routes (name, description, price, images)
app.post('/posts/:postId/nome', authenticateSession, addPostNome);
app.post('/posts/:postId/descricao', authenticateSession, addPostDescricao);

// Image upload routes
app.post('/posts/:postId/imagem', authenticateSession, upload.single('imagem'), addPostImagem);

// Admin routes
app.get('/admin/users', authenticateSession, requireAdmin, getUsuarios);

// Two-factor authentication
app.post('/auth/2fa/setup', authenticateSession, setup2FA);
app.post('/auth/2fa/verify-setup', authenticateSession, verifySetup2FA);
app.post('/auth/2fa/verify-login', verifyLogin2FA);

// Password management
app.post('/auth/password-reset-request', validateBody(passwordResetRequestSchema), requestPasswordReset);
app.post('/auth/password-reset', validateBody(passwordResetSchema), resetPassword);

// Email verification
app.get('/auth/verify-email/:token', verifyEmail);

// Security
app.get('/auth/security-info', authenticateSession, getSecurityInfo);
app.post('/auth/revoke-session', authenticateSession, revokeSession);
```

### 5. Background Services (Lines 650-680)
```typescript
// Start cleanup services
sessionCleanupService.start();           // Clean expired sessions
passwordResetTokenCleanupService.start(); // Clean expired reset tokens
```

### 6. Server Startup (Lines 700-748)
```typescript
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
```

**Why it exists:**
- 🚀 Main entry point for the entire API
- 🛣️ Defines all HTTP routes
- 🔒 Applies security middleware
- 🌐 Configures CORS for frontend access
- 🧹 Starts background cleanup jobs

---

## File Relationships

```
index.ts (Main App)
├── Imports prismaClient.ts ──────────> Single database connection
├── Imports utils/* ───────────────────> Helper functions
├── Imports types/* ───────────────────> Type definitions
├── Imports controllers/* ─────────────> Route handlers
├── Imports middleware/* ──────────────> Auth, validation, rate limiting
└── Imports services/* ────────────────> Background jobs, business logic

prismaClient.ts
└── Used by all services/controllers ──> Database operations

utils/
└── Used by controllers/middleware ────> Common utilities

types/
└── Used for TypeScript compilation ───> External library types
```

---

## Summary Table

| File/Folder | Purpose | Status | Can Delete? |
|-------------|---------|--------|-------------|
| **src/types/** | TypeScript type declarations | ✅ Active | ❌ No - Needed for SightEngine |
| **src/utils/** | Utility functions & helpers | ✅ Active | ❌ No - Used throughout app |
| **src/database.ts** | Database connection | ❌ Empty | ✅ Yes - Not used |
| **src/prismaClient.ts** | Prisma client singleton | ✅ Active | ❌ No - Core database layer |
| **src/index.ts** | Main application entry | ✅ Active | ❌ No - Application core |

---

## Key Takeaways

1. **prismaClient.ts** = Database access (import this for DB operations)
2. **index.ts** = Application setup and routing (main entry point)
3. **utils/** = Helper functions (device info, email, passwords, errors)
4. **types/** = TypeScript definitions for external libraries
5. **database.ts** = ⚠️ Empty file that can be deleted

---

## Common Imports

```typescript
// Database operations
import { prisma } from '../prismaClient';

// Utilities
import { getDeviceInfo } from '../utils/deviceInfo';
import { generateEmailVerificationToken } from '../utils/emailVerification';
import { generatePasswordResetToken } from '../utils/passwordReset';

// Main app (for testing)
import { app } from '../index';
```

---

**Created:** January 21, 2026, 10:40 PM  
**Purpose:** Document project structure and file roles
