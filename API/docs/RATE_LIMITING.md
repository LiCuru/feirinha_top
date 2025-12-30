# Feirinha Da Esquina API - Rate Limiting Strategy

**Last Updated:** November 2025  
**Feirinha Da Esquina API Version:** 1.0

---

## 📚 Table of Contents

1. [Overview](#-overview)
2. [Rate Limiting Types](#-rate-limiting-types)
3. [Implementation](#-implementation)
4. [Endpoint Configuration](#-endpoint-configuration)
5. [Testing](#-testing)
6. [Troubleshooting](#-troubleshooting)
7. [Future Improvements](#-future-improvements)

---

## 🎯 Overview

Feirinha Da Esquina API implements a **multi-strategy rate limiting** approach that uses different rate limiting mechanisms based on the endpoint's authentication requirements and security needs.

### Key Principles

1. **IP-based limiting** for public/unauthenticated endpoints (prevent bot attacks)
2. **User-based limiting** for authenticated endpoints (fair per-user limits)
3. **Hybrid limiting** for sensitive operations (both IP and user limits)

### Benefits

- ✅ **Prevents brute force attacks** on login/registration
- ✅ **Fair resource allocation** per authenticated user
- ✅ **Protects against email bombing** (password reset)
- ✅ **Prevents abuse** from malicious users
- ✅ **Different limits** for different threat models

---

## 🔧 Rate Limiting Types

### 1. IP-Based Rate Limiting

**Purpose:** Protect public endpoints from bot attacks and brute force attempts

**Use Cases:**
- User registration
- Login attempts
- Password reset requests
- CEP lookups (public API)

**How it works:**
```typescript
const limiter = createIPRateLimiter(
    15 * 60 * 1000,  // Window: 15 minutes
    5,               // Max requests: 5
    'Máximo 5 registros por IP a cada 15 minutos'
);
```

**Identifier:** `req.ip` or `req.connection.remoteAddress`

**Advantages:**
- No authentication required
- Prevents distributed bot attacks
- Simple implementation

**Limitations:**
- Multiple users behind NAT/VPN share the same limit
- Can be bypassed with IP rotation
- May block legitimate users in corporate networks

---

### 2. User-Based Rate Limiting

**Purpose:** Fair per-user limits for authenticated operations

**Use Cases:**
- Creating posts
- Uploading images
- Creating users (admin action)
- Changing password

**How it works:**
```typescript
const limiter = createUserRateLimiter(
    60 * 1000,  // Window: 1 minute
    10,         // Max requests: 10
    'Máximo 10 posts criados por minuto'
);
```

**Identifier:** `user:${req.user.id}`

**Advantages:**
- Fair per-user limits
- Not affected by IP changes (mobile users)
- Clear accountability
- Each user tracked independently

**Limitations:**
- Requires authentication
- Doesn't protect unauthenticated endpoints
- User can create multiple accounts

---

### 3. Hybrid Rate Limiting

**Purpose:** Maximum security for sensitive operations (checks both IP and user)

**Use Cases:**
- Two-factor authentication
- Account deletion
- High-value transactions

**How it works:**
```typescript
const limiter = createHybridRateLimiter(
    60 * 60 * 1000,  // Window: 1 hour
    5,               // Max per user: 5
    10,              // Max per IP: 10
    'Máximo 5 tentativas por usuário a cada hora',
    'Máximo 10 tentativas por IP a cada hora'
);
```

**Identifiers:** Both `user:${req.user.id}` AND `req.ip`

**Advantages:**
- Dual protection layer
- Prevents account-level and IP-level abuse
- Most secure option

**Limitations:**
- More complex
- Can be more restrictive for legitimate users

---

## 💻 Implementation

### Location

**File:** `src/middleware/validation.ts`

### Available Functions

#### 1. `createIPRateLimiter()`

```typescript
export const createIPRateLimiter = (
    windowMs: number,    // Time window in milliseconds
    max: number,         // Maximum requests allowed
    message: string      // Error message to return
) => Middleware
```

**Example:**
```typescript
const loginLimiter = createIPRateLimiter(
    15 * 60 * 1000,  // 15 minutes
    10,              // 10 attempts
    'Máximo 10 tentativas de login por IP a cada 15 minutos'
);

taskRouter.post('/auth/login', 
    loginLimiter,
    validateBody(loginSchema),
    login
);
```

---

#### 2. `createUserRateLimiter()`

```typescript
export const createUserRateLimiter = (
    windowMs: number,    // Time window in milliseconds
    max: number,         // Maximum requests allowed
    message: string      // Error message to return
) => Middleware
```

**Example:**
```typescript
const createPostLimiter = createUserRateLimiter(
    60 * 1000,  // 1 minute
    10,         // 10 posts
    'Máximo 10 posts criados por minuto'
);

taskRouter.post('/posts',
    authenticateSession,  // MUST be before rate limiter
    createPostLimiter,
    validateBody(postSchema),
    createPost
);
```

⚠️ **Important:** User-based rate limiters **MUST** be placed after `authenticateSession` middleware!

---

#### 3. `createHybridRateLimiter()`

```typescript
export const createHybridRateLimiter = (
    windowMs: number,       // Time window in milliseconds
    maxPerUser: number,     // Maximum requests per user
    maxPerIP: number,       // Maximum requests per IP
    messageUser: string,    // Error message for user limit
    messageIP: string       // Error message for IP limit
) => Middleware
```

**Example:**
```typescript
const twoFactorLimiter = createHybridRateLimiter(
    60 * 60 * 1000,  // 1 hour
    5,               // 5 per user
    10,              // 10 per IP
    'Máximo 5 tentativas de 2FA por usuário a cada hora',
    'Máximo 10 tentativas de 2FA por IP a cada hora'
);

taskRouter.post('/auth/2fa/verify-setup',
    authenticateSession,
    twoFactorLimiter,
    verify2FASetup
);
```

---

## 📊 Endpoint Configuration

### Current Rate Limits

| Endpoint | Type | Window | Limit | Reason |
|----------|------|--------|-------|--------|
| **Authentication** |
| `POST /register` | IP | 15 min | 5 | Prevent mass account creation |
| `POST /auth/login` | IP | 15 min | 10 | Prevent brute force login |
| `POST /auth/reset-password-request` | IP | 1 hour | 3 | Prevent email bombing |
| `PUT /auth/change-password` | User | 1 hour | 3 | Prevent brute force |
| `POST /auth/logout` | User | 1 min | 10 | Prevent session exhaustion |
| `POST /auth/logout-all` | User | 5 min | 3 | Prevent abuse of logout all |
| `DELETE /auth/me` | Hybrid | 1 hour | 2/5 | Protect account deletion |
| **Two-Factor Authentication** |
| `POST /auth/2fa/setup` | Hybrid | 1 hour | 5/10 | Prevent 2FA setup abuse |
| `POST /auth/2fa/verify-setup` | Hybrid | 1 hour | 10/20 | Fair verification attempts |
| `POST /auth/2fa/verify-login` | IP | 15 min | 10 | Shared with login limiter |
| `POST /auth/2fa/disable` | Hybrid | 1 hour | 3/10 | Protect 2FA disabling |
| `POST /auth/2fa/regenerate-backup-codes` | Hybrid | 1 hour | 3/10 | Prevent code regeneration abuse |
| **Session Management** |
| `POST /auth/trust-device` | Hybrid | 1 hour | 5/15 | Prevent device trust abuse |
| `DELETE /auth/sessions/:sessionId` | User | 1 min | 10 | Fair session revocation |
| **User Management** |
| `POST /usuarios` | User | 15 min | 5 | Admin action - prevent abuse |
| `POST /usuarios/:id/follow` | User | 1 min | 20 | Prevent follow spam |
| `DELETE /usuarios/:id/follow` | User | 1 min | 20 | Prevent unfollow spam |
| `POST /usuarios/:id/block` | User | 1 min | 10 | Prevent block abuse |
| `DELETE /usuarios/:id/block` | User | 1 min | 10 | Prevent unblock abuse |
| `POST /usuarios/:id/mute` | User | 1 min | 10 | Prevent mute spam |
| `DELETE /usuarios/:id/mute` | User | 1 min | 10 | Prevent unmute spam |
| **Content Management** |
| `POST /posts` | User | 1 min | 10 | Fair content creation |
| `PUT /posts/:id` | User | 1 min | 15 | Fair post updates |
| `DELETE /posts/:id` | User | 1 min | 10 | Prevent destructive abuse |
| `POST /imagens` | User | 1 min | 20 | Fair image uploads |
| `DELETE /imagens/:id` | User | 1 min | 20 | Fair image deletions |
| **Other Services** |
| `POST /cep` | IP | 1 min | 20 | Protect external API |

**Note:** Hybrid limits show format `user/ip` (e.g., 2/5 means 2 per user, 5 per IP)

### Route Configuration Example

```typescript
// src/index.ts

// IP-based limiters for public endpoints
const registerLimiter = createIPRateLimiter(
    15 * 60 * 1000, 
    5, 
    'Máximo 5 registros por IP a cada 15 minutos'
);

const loginLimiter = createIPRateLimiter(
    15 * 60 * 1000, 
    10, 
    'Máximo 10 tentativas de login por IP a cada 15 minutos'
);

// User-based limiters for authenticated endpoints
const createPostLimiter = createUserRateLimiter(
    60 * 1000, 
    10, 
    'Máximo 10 posts criados por minuto'
);

// Apply to routes
taskRouter.post('/register', 
    registerLimiter,
    validateBody(registerSchema),
    register
);

taskRouter.post('/auth/login', 
    loginLimiter,
    validateBody(loginSchema),
    login
);

taskRouter.post('/posts',
    authenticateSession,     // Auth FIRST
    createPostLimiter,       // Rate limit AFTER
    validateBody(postSchema),
    createPost
);
```

---

## ✅ Testing

### Disabling in Tests

Rate limiting is **automatically disabled** in test environments to prevent flaky tests.

```typescript
// Disabled when:
process.env.NODE_ENV === 'test'
// OR
process.env.DISABLE_RATE_LIMIT === 'true'

// Force enable in tests:
process.env.ENABLE_RATE_LIMIT === 'true'
```

### Testing Rate Limits

```typescript
describe('Rate Limiting', () => {
    beforeAll(() => {
        process.env.ENABLE_RATE_LIMIT = 'true';
    });

    afterAll(() => {
        delete process.env.ENABLE_RATE_LIMIT;
    });

    it('should block after max requests', async () => {
        const requests = [];
        
        // Make max + 1 requests
        for (let i = 0; i < 11; i++) {
            requests.push(
                request(app)
                    .post('/auth/login')
                    .send({ email: 'test@test.com', senha: 'wrong' })
            );
        }
        
        const responses = await Promise.all(requests);
        
        // Last request should be rate limited
        expect(responses[10].status).toBe(429);
        expect(responses[10].body.error).toContain('Muitas tentativas');
    });
});
```

---

## 🔍 Troubleshooting

### Issue: "Too Many Requests" for Legitimate Users

**Symptoms:**
- Users behind corporate NAT/VPN hitting IP limits
- Mobile users changing IPs frequently

**Solution:**
```typescript
// For authenticated endpoints, switch from IP to User-based
// BEFORE:
const limiter = createIPRateLimiter(60000, 10, 'Too many requests');

// AFTER:
const limiter = createUserRateLimiter(60000, 10, 'Too many requests');
```

---

### Issue: Rate Limits Not Working

**Checklist:**
1. ✅ Check if `NODE_ENV=test` (automatically disabled)
2. ✅ Check if `DISABLE_RATE_LIMIT=true` in environment
3. ✅ Verify middleware order (auth before user-based limiters)
4. ✅ Check if behind reverse proxy (see Proxy Configuration below)

---

### Issue: All Users Share Same IP

**Symptoms:**
- `req.ip` is always the same (proxy IP)
- All users hit the same rate limit

**Solution: Configure Proxy Trust**

```typescript
// src/index.ts
app.set('trust proxy', true);  // Trust X-Forwarded-For header

// OR be more specific:
app.set('trust proxy', 'loopback, linklocal, uniquelocal');
```

**nginx Configuration:**
```nginx
location /api {
    proxy_pass http://localhost:3000;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP $remote_addr;
}
```

---

### Issue: Rate Limit State Lost on Restart

**Symptoms:**
- Server restart resets all rate limits
- Users can bypass by triggering restart

**Current Limitation:**
Rate limit state is stored in memory (Map), which is lost on restart.

**Solution (Future):**
Implement Redis-based rate limiting for persistent state:

```typescript
// Future implementation
import Redis from 'ioredis';
const redis = new Redis();

export const createRedisRateLimiter = (key: string, windowMs: number, max: number) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        const identifier = /* get IP or user ID */;
        const count = await redis.incr(`ratelimit:${key}:${identifier}`);
        
        if (count === 1) {
            await redis.pexpire(`ratelimit:${key}:${identifier}`, windowMs);
        }
        
        if (count > max) {
            return res.status(429).json({ error: 'Too many requests' });
        }
        
        next();
    };
};
```

---

## 🚀 Future Improvements

### 1. Redis-Based Storage

**Benefits:**
- Persistent state across restarts
- Distributed rate limiting (multiple servers)
- Better performance at scale

**Implementation:**
```bash
npm install ioredis
```

```typescript
import Redis from 'ioredis';
const redis = new Redis(process.env.REDIS_URL);

// Use Redis for rate limit storage
```

---

### 2. Dynamic Rate Limits

**Based on user reputation:**
```typescript
const getUserRateLimit = (userId: number): number => {
    const user = getUserReputation(userId);
    
    if (user.verified && user.reputation > 100) {
        return 100;  // Higher limit for trusted users
    }
    
    return 10;  // Default limit
};
```

---

### 3. Rate Limit Headers

**Add standard rate limit headers:**
```typescript
res.setHeader('X-RateLimit-Limit', max);
res.setHeader('X-RateLimit-Remaining', max - count);
res.setHeader('X-RateLimit-Reset', new Date(resetTime).toISOString());
```

---

### 4. Whitelist/Blacklist

```typescript
const WHITELISTED_IPS = ['192.168.1.1', '10.0.0.1'];
const BLACKLISTED_IPS = ['1.2.3.4'];

if (BLACKLISTED_IPS.includes(clientIP)) {
    return res.status(403).json({ error: 'Forbidden' });
}

if (WHITELISTED_IPS.includes(clientIP)) {
    return next();  // Skip rate limiting
}
```

---

### 5. Monitoring and Alerts

```typescript
// Log when users hit rate limits
if (clientData.count >= max) {
    logger.warn('Rate limit exceeded', {
        identifier: clientIP,
        endpoint: req.path,
        count: clientData.count,
        max
    });
    
    // Alert if too many rate limit hits
    if (shouldAlert(clientIP)) {
        sendAlert('Potential attack detected');
    }
}
```

---

## 📋 Best Practices

### 1. ✅ Choose the Right Type

```typescript
// ❌ BAD - IP limiting for authenticated endpoint
taskRouter.post('/posts',
    authenticateSession,
    createIPRateLimiter(60000, 10, 'Too many posts'),  // Unfair!
    createPost
);

// ✅ GOOD - User limiting for authenticated endpoint
taskRouter.post('/posts',
    authenticateSession,
    createUserRateLimiter(60000, 10, 'Too many posts'),  // Fair!
    createPost
);
```

---

### 2. ✅ Correct Middleware Order

```typescript
// ❌ BAD - Rate limiter before auth
taskRouter.post('/posts',
    createUserRateLimiter(...),  // req.user doesn't exist yet!
    authenticateSession,
    createPost
);

// ✅ GOOD - Auth before rate limiter
taskRouter.post('/posts',
    authenticateSession,          // Sets req.user
    createUserRateLimiter(...),   // Can use req.user
    createPost
);
```

---

### 3. ✅ Appropriate Time Windows

```typescript
// ❌ BAD - Too short for login (encourages rapid retries)
const loginLimiter = createIPRateLimiter(1000, 5, '...');  // 1 second

// ✅ GOOD - Long window prevents brute force
const loginLimiter = createIPRateLimiter(15 * 60 * 1000, 10, '...');  // 15 minutes
```

---

### 4. ✅ Clear Error Messages

```typescript
// ❌ BAD - Generic message
createIPRateLimiter(60000, 10, 'Rate limit exceeded');

// ✅ GOOD - Specific, helpful message
createIPRateLimiter(
    60000, 
    10, 
    'Máximo 10 tentativas de login por IP a cada 15 minutos. Tente novamente mais tarde.'
);
```

---

## 🎓 Summary

### Rate Limiter Decision Tree

```
Is the endpoint authenticated?
│
├─ NO (public endpoint)
│   └─ Use: createIPRateLimiter()
│       Examples: /register, /auth/login, /auth/reset-password-request, /cep
│
└─ YES (authenticated endpoint)
    │
    ├─ Is it sensitive/high-value?
    │   │
    │   ├─ YES (needs extra security)
    │   │   └─ Use: createHybridRateLimiter()
    │   │       Examples: /auth/me (DELETE), /auth/2fa/*, /auth/trust-device
    │   │
    │   └─ NO (normal operation)
    │       └─ Use: createUserRateLimiter()
    │           Examples: /posts, /imagens, /usuarios/:id/follow, /auth/logout
```

### Key Takeaways

1. ✅ **IP-based** for public endpoints (prevent bot attacks)
2. ✅ **User-based** for authenticated endpoints (fair limits)
3. ✅ **Hybrid** for sensitive operations (maximum security)
4. ✅ **Always** place user-based limiters **after** authentication
5. ✅ **Choose** appropriate time windows for each endpoint
6. ✅ **Provide** clear, helpful error messages
7. ✅ **Disable** in tests to avoid flakiness
8. ✅ **All mutation endpoints** now have rate limiting

### Coverage Statistics

- **Total mutation endpoints**: 28
- **Endpoints with rate limiting**: 28 (100%)
- **Rate limiter types used**: 23 unique limiters
  - IP-based: 4
  - User-based: 13
  - Hybrid: 6

---

**© 2025 Feirinha Da Esquina Project - Complete Rate Limiting Implementation** ✅
