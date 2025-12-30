# Simplified Permission System - Implementation Checklist

## 📋 Pre-Migration

- [ ] **Backup Database**
  ```bash
  pg_dump -U postgres -d feirinha_db > backup_$(date +%Y%m%d_%H%M%S).sql
  ```

- [ ] **Review Current System**
  - [ ] Document any existing custom permissions in use
  - [ ] List all places permission checks occur in API code
  - [ ] Identify any hardcoded permission names

- [ ] **Test Environment First**
  - [ ] Apply migration to test/dev database first
  - [ ] Run application tests
  - [ ] Manual testing of key flows

## 🗄️ Database Migration

- [ ] **Run Migration Script**
  ```bash
  psql -U postgres -d feirinha_db -f simplified_permissions_migration.sql
  ```

- [ ] **Verify Migration**
  ```sql
  -- Check new columns exist
  \d usuario
  \d cooperativa
  \d grupo
  \d cooperativa_usuario
  \d grupo_usuario
  ```

- [ ] **Run Initial Setup**
  ```bash
  psql -U postgres -d feirinha_db -f insert_simplified_permissions.sql
  ```

- [ ] **Verify Admin Users**
  ```sql
  SELECT email, role FROM usuario WHERE role = 'admin';
  ```

## 💻 Backend Code Updates

### 1. Update User Model/Type

- [ ] Add `role` field to User type/interface
  ```typescript
  // TypeScript example
  interface User {
    id: number;
    email: string;
    role: 'user' | 'moderator' | 'admin';
    // ... other fields
  }
  ```

### 2. Update Authentication

- [ ] Include `role` in JWT payload or session
  ```javascript
  const token = jwt.sign({
    userId: user.id,
    email: user.email,
    role: user.role  // ADD THIS
  }, secret);
  ```

- [ ] Update session/auth middleware to expose role

### 3. Create Permission Utilities

- [ ] **Create `permissions.js` utility file**
  ```javascript
  // permissions.js
  
  export function isAdmin(user) {
    return user?.role === 'admin';
  }
  
  export function canModerate(user) {
    return ['admin', 'moderator'].includes(user?.role);
  }
  
  export function canEditPost(user, post) {
    return post.usuario_id === user.id || canModerate(user);
  }
  
  export async function canManageCooperativa(db, userId, cooperativaId) {
    // Use helper function from insert_simplified_permissions.sql
    const result = await db.query(
      'SELECT can_manage_cooperativa($1, $2) as can_manage',
      [userId, cooperativaId]
    );
    return result.rows[0].can_manage;
  }
  
  export async function canManageGrupo(db, userId, grupoId) {
    const result = await db.query(
      'SELECT can_manage_grupo($1, $2) as can_manage',
      [userId, grupoId]
    );
    return result.rows[0].can_manage;
  }
  ```

### 4. Create Middleware

- [ ] **Role-based middleware**
  ```javascript
  // middleware/requireRole.js
  
  export function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      
      next();
    };
  }
  
  // Usage:
  // app.post('/admin/ban-user', requireRole('admin'), banUser);
  ```

- [ ] **Ownership middleware**
  ```javascript
  // middleware/requireOwnership.js
  
  export function requireOwnership(getOwnerId) {
    return async (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      
      // Admins bypass ownership checks
      if (req.user.role === 'admin') {
        return next();
      }
      
      try {
        const ownerId = await getOwnerId(req);
        
        if (ownerId !== req.user.id) {
          return res.status(403).json({ error: 'Forbidden' });
        }
        
        next();
      } catch (error) {
        next(error);
      }
    };
  }
  
  // Usage:
  // app.delete('/posts/:id', 
  //   requireOwnership(async (req) => {
  //     const post = await db.getPost(req.params.id);
  //     return post.usuario_id;
  //   }),
  //   deletePost
  // );
  ```

### 5. Update API Routes

Replace old permission checks with new ones:

- [ ] **User routes**
  - [ ] POST `/auth/register` - No auth required
  - [ ] GET `/users/me` - Authenticated users only
  - [ ] PUT `/users/me` - Owner or admin
  - [ ] DELETE `/users/:id` - Admin only
  - [ ] POST `/users/:id/ban` - Admin only

- [ ] **Post routes**
  - [ ] POST `/posts` - Authenticated users
  - [ ] GET `/posts/:id` - Public
  - [ ] PUT `/posts/:id` - Owner or moderator
  - [ ] DELETE `/posts/:id` - Owner or moderator
  - [ ] POST `/posts/:id/moderate` - Moderator or admin

- [ ] **Cooperativa routes**
  - [ ] POST `/cooperativas` - Authenticated users
  - [ ] GET `/cooperativas/:id` - Public
  - [ ] PUT `/cooperativas/:id` - Owner/co-admin or admin
  - [ ] DELETE `/cooperativas/:id` - Owner or admin
  - [ ] POST `/cooperativas/:id/members` - Owner/co-admin or admin
  - [ ] DELETE `/cooperativas/:id/members/:userId` - Owner/co-admin or admin
  - [ ] PUT `/cooperativas/:id/members/:userId/admin` - Owner or admin

- [ ] **Grupo routes** (same pattern as cooperativas)

### 6. Update Queries

- [ ] Replace permission table joins with role checks
- [ ] Update entity list queries to include ownership info
  ```sql
  -- Example: Get cooperativas user can manage
  SELECT c.*,
         c.created_by = $1 as is_owner,
         cu.is_admin as is_admin
  FROM cooperativa c
  LEFT JOIN LATERAL (
      SELECT is_admin
      FROM cooperativa_usuario
      WHERE cooperativa_id = c.id
        AND usuario_id = $1
        AND modification_type = 'link'
      ORDER BY timestamp DESC
      LIMIT 1
  ) cu ON true
  WHERE c.created_by = $1
     OR cu.is_admin = true
     OR (SELECT role FROM usuario WHERE id = $1) = 'admin';
  ```

## 🧪 Testing

### Unit Tests

- [ ] Test permission utility functions
  ```javascript
  describe('Permission Utils', () => {
    test('isAdmin returns true for admin users', () => {
      expect(isAdmin({ role: 'admin' })).toBe(true);
      expect(isAdmin({ role: 'user' })).toBe(false);
    });
    
    test('canEditPost allows owner', () => {
      const user = { id: 1, role: 'user' };
      const post = { usuario_id: 1 };
      expect(canEditPost(user, post)).toBe(true);
    });
    
    test('canEditPost allows moderator', () => {
      const user = { id: 2, role: 'moderator' };
      const post = { usuario_id: 1 };
      expect(canEditPost(user, post)).toBe(true);
    });
  });
  ```

### Integration Tests

- [ ] Test API endpoints with different roles
  ```javascript
  describe('POST /posts/:id/moderate', () => {
    test('allows moderator to moderate', async () => {
      const res = await request(app)
        .post('/posts/1/moderate')
        .set('Authorization', moderatorToken)
        .send({ approved: true });
      expect(res.status).toBe(200);
    });
    
    test('forbids regular user from moderating', async () => {
      const res = await request(app)
        .post('/posts/1/moderate')
        .set('Authorization', userToken)
        .send({ approved: true });
      expect(res.status).toBe(403);
    });
  });
  ```

### Database Tests

- [ ] Test helper functions
  ```sql
  -- Test is_admin function
  SELECT is_admin(1) as should_be_true;
  
  -- Test can_manage_cooperativa function
  SELECT can_manage_cooperativa(1, 1) as result;
  ```

## 📱 Frontend Updates

- [ ] Update user context/store to include role
- [ ] Add role-based UI rendering
  ```javascript
  // React example
  {user.role === 'admin' && (
    <button onClick={banUser}>Ban User</button>
  )}
  
  {(post.usuario_id === user.id || ['admin', 'moderator'].includes(user.role)) && (
    <button onClick={editPost}>Edit</button>
  )}
  ```

- [ ] Hide/show features based on permissions
- [ ] Update navigation menu based on role

## 🗑️ Cleanup (Optional)

- [ ] **Remove Old Code** (after thorough testing)
  - [ ] Delete old permission checking functions
  - [ ] Remove permission-related API endpoints
  - [ ] Clean up unused imports

- [ ] **Remove Old Tables** (CAREFUL!)
  - [ ] Verify backup exists
  - [ ] Uncomment DROP statements in migration
  - [ ] Run cleanup
  - [ ] Verify application still works

## 📊 Monitoring

- [ ] Add logging for permission checks
  ```javascript
  logger.info('Permission check', {
    userId: user.id,
    role: user.role,
    action: 'edit_post',
    resource: postId,
    granted: true
  });
  ```

- [ ] Monitor for 403 errors (might indicate missing permissions)
- [ ] Track which roles are doing what actions

## 📚 Documentation

- [ ] Update API documentation with new permission model
- [ ] Document the 3 roles and their capabilities
- [ ] Create admin guide for managing roles
- [ ] Update developer onboarding docs

## ✅ Final Verification

- [ ] All API endpoints have appropriate auth/permission checks
- [ ] No hardcoded references to old permission system
- [ ] All tests passing
- [ ] Manual testing complete
- [ ] Documentation updated
- [ ] Team trained on new system

## 🚀 Deployment

- [ ] Deploy to staging
- [ ] Smoke test critical flows
- [ ] Deploy to production (off-peak hours recommended)
- [ ] Monitor logs for errors
- [ ] Have rollback plan ready

## 📞 Support Plan

- [ ] Prepare FAQ for common permission questions
- [ ] Have database backup ready for quick restore
- [ ] Monitor support channels for permission-related issues
- [ ] Be ready to quickly grant admin/moderator roles if needed

---

## Time Estimates

- Database Migration: **30 minutes**
- Backend Code Updates: **4-6 hours**
- Testing: **2-3 hours**
- Frontend Updates: **2-3 hours**
- Documentation: **1-2 hours**

**Total: 1-2 days** for a single developer

---

## Need Help?

Refer to:
- `SIMPLIFIED_PERMISSIONS_README.md` - System overview
- `PERMISSION_SYSTEM_COMPARISON.md` - Detailed comparison
- `simplified_permissions_migration.sql` - Database changes
- `insert_simplified_permissions.sql` - Helper functions
