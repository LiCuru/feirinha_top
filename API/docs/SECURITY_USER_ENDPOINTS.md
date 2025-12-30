# Security Best Practices for User Endpoints

## 🔒 Problem: Exposing User IDs in URLs

Exposing sequential user IDs in URLs (`/usuarios/123`) can lead to:

1. **Enumeration Attacks**: Attackers can iterate through IDs to discover all users
2. **Information Disclosure**: Reveals how many users you have
3. **IDOR (Insecure Direct Object Reference)**: Users might access other users' data if authorization is weak
4. **Privacy Concerns**: User IDs become public knowledge

---

## ✅ Solution: Use Context-Based Endpoints

### **Recommended Approach: `/me` Endpoint**

Instead of exposing user IDs, use the authenticated session to determine which user is making the request.

#### ❌ INSECURE:
```
GET /usuarios/123          # User ID exposed in URL
PUT /usuarios/123          # Anyone can try different IDs
DELETE /usuarios/123       # Enumeration possible
```

#### ✅ SECURE:
```
GET /usuarios/me           # Uses session to identify user
PUT /usuarios/me           # No ID needed, uses req.user.id
DELETE /usuarios/me        # Self-service only
```

---

## 🛠️ Implementation Options

### **Option 1: Use `/me` Endpoint (RECOMMENDED)**

**Pros:**
- ✅ No user ID exposure
- ✅ Simple for frontend developers
- ✅ Impossible to access other users' data
- ✅ Clear intent ("my own data")

**Cons:**
- Admins need separate endpoints to manage other users

**Example:**
```typescript
// GET /usuarios/me - Get current user's profile
router.get('/me', authenticateSession, async (req, res) => {
    const userId = req.user!.id; // From session
    const user = await UserService.getUserById(userId);
    res.json(user);
});

// PUT /usuarios/me - Update current user's profile
router.put('/me', authenticateSession, async (req, res) => {
    const userId = req.user!.id;
    const updated = await UserService.updateUser(userId, req.body);
    res.json(updated);
});
```

---

### **Option 2: Use UUIDs Instead of Sequential IDs**

**Pros:**
- ✅ Non-enumerable (can't guess UUIDs)
- ✅ Globally unique
- ✅ Standard in distributed systems

**Cons:**
- Requires database migration
- Longer URLs
- Slightly slower lookups (mitigated with proper indexing)

**Example:**
```
GET /usuarios/550e8400-e29b-41d4-a716-446655440000
```

**Database Schema:**
```sql
ALTER TABLE usuarios 
ADD COLUMN uuid UUID DEFAULT gen_random_uuid() UNIQUE;

CREATE INDEX idx_usuarios_uuid ON usuarios(uuid);
```

---

### **Option 3: Use Hashed/Obfuscated IDs**

**Pros:**
- ✅ Keeps sequential IDs internally
- ✅ Non-enumerable externally

**Cons:**
- Added complexity
- Need to manage encoding/decoding

**Example:**
```typescript
import hashids from 'hashids';

const hashId = new Hashids('your-salt', 10);

// Encode ID for external use
const publicId = hashId.encode(123); // "jR"

// Decode when received
const userId = hashId.decode('jR')[0]; // 123
```

---

### **Option 4: Combined Approach (Multi-Tier Security)**

Use different strategies for different endpoints:

```typescript
// Public profile: Use username/slug (non-sensitive data)
GET /usuarios/perfil/joaosilva

// Self-service: Use /me (authenticated user's own data)
GET /usuarios/me
PUT /usuarios/me
DELETE /usuarios/me

// Admin only: Use internal IDs with strict authorization
GET /admin/usuarios/:id  // Requires admin role
```

---

## 📋 Recommended Implementation for **Feirinha Da Esquina

Based on your current architecture with session authentication:

### **1. Self-Service Endpoints (Regular Users)**
```typescript
GET    /usuarios/me              # Get own profile
PUT    /usuarios/me              # Update own profile
DELETE /usuarios/me              # Delete own account
GET    /usuarios/me/ceps         # Get own CEPs
POST   /usuarios/me/ceps         # Add CEP to own account
```

### **2. Admin Endpoints (Admin Users Only)**
```typescript
GET    /admin/usuarios           # List all users
GET    /admin/usuarios/:id       # Get any user by ID
PUT    /admin/usuarios/:id       # Update any user
DELETE /admin/usuarios/:id       # Delete any user
POST   /admin/usuarios           # Create user (admin)
```

### **3. Public Endpoints (No Auth Required)**
```typescript
GET    /usuarios/perfil/:username  # Public profile (if needed)
```

---

## 🔐 Authorization Middleware

Create role-based authorization:

```typescript
// src/middleware/authorization.ts

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Não autenticado' });
    }
    
    if (req.user.role !== 'admin') {
        return res.status(403).json({ 
            error: 'Acesso negado. Apenas administradores.' 
        });
    }
    
    next();
};

export const requireOwnerOrAdmin = (idParam: string) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Não autenticado' });
        }
        
        const targetUserId = parseInt(req.params[idParam]);
        const isOwner = req.user.id === targetUserId;
        const isAdmin = req.user.role === 'admin';
        
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ 
                error: 'Acesso negado. Você só pode acessar seus próprios dados.' 
            });
        }
        
        next();
    };
};
```

**Usage:**
```typescript
// Anyone can access their own data
router.get('/me', authenticateSession, getMyProfile);

// Only admins can access any user
router.get('/:id', authenticateSession, requireAdmin, getUserById);

// Owner or admin can access
router.put('/:id', authenticateSession, requireOwnerOrAdmin('id'), updateUser);
```

---

## 🎯 Migration Strategy

If you want to switch from `/usuarios/:id` to `/usuarios/me`:

### **Phase 1: Add New Endpoints (Non-Breaking)**
```typescript
// Add new /me endpoints
router.get('/me', authenticateSession, getMyProfile);
router.put('/me', authenticateSession, updateMyProfile);
router.delete('/me', authenticateSession, deleteMyAccount);

// Keep old endpoints for backwards compatibility (deprecated)
router.get('/:id', authenticateSession, requireOwnerOrAdmin('id'), getUserById);
```

### **Phase 2: Update Frontend**
Update all frontend calls to use `/me`:
```typescript
// Before:
await api.get(`/usuarios/${currentUserId}`);

// After:
await api.get('/usuarios/me');
```

### **Phase 3: Deprecate Old Endpoints**
Add deprecation warnings:
```typescript
router.get('/:id', (req, res, next) => {
    console.warn('DEPRECATED: Use /usuarios/me instead');
    res.setHeader('X-Deprecated', 'Use /usuarios/me instead');
    next();
}, authenticateSession, requireOwnerOrAdmin('id'), getUserById);
```

### **Phase 4: Remove Old Endpoints**
After frontend migration is complete and tested.

---

## 📊 Security Comparison

| Approach | Security | Usability | Migration Effort | Performance |
|----------|----------|-----------|------------------|-------------|
| `/me` endpoint | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| UUIDs | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ |
| Hashed IDs | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ |
| Username slug | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| Sequential ID + Auth | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

---

## 🚨 Common Pitfalls to Avoid

### ❌ BAD: Client-Side ID Validation Only
```typescript
// Frontend
if (userId !== currentUser.id) {
    alert('Access denied');
    return;
}
// Still sends request - can be bypassed!
```

### ✅ GOOD: Server-Side Authorization
```typescript
// Backend
if (req.user.id !== targetUserId && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied' });
}
```

### ❌ BAD: Trusting ID from Request Body
```typescript
app.put('/usuarios/update', async (req, res) => {
    // User can send any ID in body!
    const { userId, nome, email } = req.body;
    await updateUser(userId, { nome, email });
});
```

### ✅ GOOD: Using Session ID
```typescript
app.put('/usuarios/me', authenticateSession, async (req, res) => {
    // ID comes from authenticated session
    const userId = req.user.id;
    const { nome, email } = req.body;
    await updateUser(userId, { nome, email });
});
```

---

## 📝 Checklist for Secure User Endpoints

- [ ] Never expose sequential IDs in public APIs
- [ ] Use `/me` for self-service operations
- [ ] Implement server-side authorization (not just client-side)
- [ ] Validate that authenticated user has permission to access resource
- [ ] Use role-based access control (RBAC) for admin operations
- [ ] Log access to sensitive user data
- [ ] Rate limit user lookup endpoints
- [ ] Return generic errors (don't reveal if user exists)
- [ ] Consider using UUIDs for public-facing identifiers
- [ ] Audit user access patterns for suspicious activity

---

## 🎓 Summary

**For **Feirinha Da Esquina, I recommend:**

1. **Regular users**: Use `/usuarios/me` endpoints exclusively
2. **Admins**: Use `/admin/usuarios/:id` endpoints with strict authorization
3. **Public profiles** (if needed): Use `/usuarios/perfil/:username`

This approach provides:
- ✅ Maximum security (no ID enumeration)
- ✅ Simple frontend code (always use `/me`)
- ✅ Clear separation between user and admin operations
- ✅ Easy to implement with your existing session middleware
- ✅ No database migrations required

The implementation is straightforward because you already have `req.user.id` from your session middleware!
