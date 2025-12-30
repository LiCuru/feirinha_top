# Permission System Comparison

## Current (Complex) vs Simplified System

### Database Complexity

| Aspect | Complex RBAC | Simplified MVP |
|--------|--------------|----------------|
| **Tables** | 13 tables | 0 new tables (uses existing) |
| **Permissions** | 50+ granular permissions | 3 roles + ownership |
| **Role types** | 3 separate role systems | 1 simple enum |
| **Temporal tracking** | Yes (all changes logged) | Reuses existing temporal tables |
| **Queries complexity** | 5+ joins typical | 1-2 joins typical |

### Complex System Tables

```
permission (1 table)
├── user_role (1 table)
│   ├── user_role_name (temporal)
│   ├── user_role_permission (temporal junction)
│   └── (implied user_role_usuario junction)
├── cooperativa_role (1 table)
│   ├── cooperativa_role_name (temporal)
│   ├── cooperativa_role_permission (temporal junction)
│   └── cooperativa_role_usuario (temporal junction)
└── grupo_role (1 table)
    ├── grupo_role_name (temporal)
    ├── grupo_role_permission (temporal junction)
    └── grupo_role_usuario (temporal junction)

Total: 13 tables
```

### Simplified System

```
usuario.role (1 column)
cooperativa.created_by (1 column)
cooperativa_usuario.is_admin (1 column)
grupo.created_by (1 column)
grupo_usuario.is_admin (1 column)

Total: 5 columns added to existing tables
```

## Query Comparison

### Check if User Can Edit Post

**Complex System:**
```sql
-- Need to check permission table + role + role_permission junction
SELECT EXISTS (
    SELECT 1
    FROM usuario u
    LEFT JOIN user_role_usuario uru ON u.id = uru.usuario_id
    LEFT JOIN user_role_permission urp ON uru.user_role_id = urp.user_role_id
    LEFT JOIN permission p ON urp.permission_id = p.id
    WHERE u.id = $1
        AND (
            p.name IN ('post:update', 'post:delete', 'post:moderate')
            OR p.action = 'manage'
        )
        AND uru.modification_type = 'assign'
    ORDER BY uru.timestamp DESC
    LIMIT 1
) OR post.usuario_id = $1;
```

**Simplified System:**
```sql
-- Direct check
SELECT EXISTS (
    SELECT 1
    FROM usuario u
    JOIN post p ON p.id = $2
    WHERE u.id = $1
        AND (
            p.usuario_id = u.id
            OR u.role IN ('admin', 'moderator')
        )
        AND u.deleted_at IS NULL
        AND u.banned = FALSE
);
```

### Check if User Can Manage Cooperativa

**Complex System:**
```sql
-- Check permission across multiple tables with temporal logic
WITH latest_role AS (
    SELECT DISTINCT ON (cooperativa_role_id, usuario_id)
        cooperativa_role_id,
        usuario_id,
        modification_type
    FROM cooperativa_role_usuario
    ORDER BY cooperativa_role_id, usuario_id, timestamp DESC
),
user_permissions AS (
    SELECT DISTINCT p.name
    FROM latest_role lr
    JOIN cooperativa_role_permission crp ON lr.cooperativa_role_id = crp.cooperativa_role_id
    JOIN permission p ON crp.permission_id = p.id
    WHERE lr.usuario_id = $1
        AND lr.modification_type = 'assign'
        AND crp.modification_type = 'grant'
)
SELECT EXISTS (
    SELECT 1
    FROM user_permissions
    WHERE name LIKE 'cooperativa:%'
);
```

**Simplified System:**
```sql
-- Direct ownership/admin check
SELECT EXISTS (
    SELECT 1
    FROM cooperativa c
    LEFT JOIN cooperativa_usuario cu ON (
        cu.cooperativa_id = c.id 
        AND cu.usuario_id = $1
        AND cu.modification_type = 'link'
    )
    LEFT JOIN usuario u ON u.id = $1
    WHERE c.id = $2
        AND (
            c.created_by = $1
            OR cu.is_admin = TRUE
            OR u.role = 'admin'
        )
    ORDER BY cu.timestamp DESC
    LIMIT 1
);
```

## Performance Comparison

### Query Execution Time (Estimated)

| Operation | Complex | Simplified | Improvement |
|-----------|---------|------------|-------------|
| Check post edit | ~8-12ms | ~2-3ms | **70% faster** |
| Check cooperativa manage | ~15-25ms | ~3-5ms | **80% faster** |
| Get user permissions | ~10-15ms | ~1-2ms | **85% faster** |
| List user's entities | ~20-30ms | ~5-8ms | **75% faster** |

*Note: Times are estimates based on typical PostgreSQL performance with proper indexes*

### Database Size (10k users, 1k cooperativas)

| System | Storage Required | Index Size |
|--------|------------------|------------|
| Complex | ~50MB permissions data | ~30MB indexes |
| Simplified | ~200KB role data | ~1MB indexes |
| **Savings** | **99.6% less** | **97% less** |

## Development Velocity

### Feature Implementation Time

| Task | Complex System | Simplified System |
|------|----------------|-------------------|
| Add new user type | 2-3 hours | 10 minutes |
| Check permission in API | 30 mins | 5 minutes |
| Write permission test | 20 mins | 5 minutes |
| Debug permission issue | 1-2 hours | 15 minutes |
| Onboard new developer | 3-4 hours | 30 minutes |

## Code Examples

### Backend API Middleware (Node.js/Express)

**Complex System:**
```javascript
async function checkPermission(req, res, next) {
    const { user } = req;
    const { action, resource } = req.permission;
    
    // Query complex permission structure
    const hasPermission = await db.query(`
        WITH latest_roles AS (
            SELECT DISTINCT ON (user_role_id, usuario_id)
                user_role_id,
                usuario_id
            FROM user_role_usuario
            WHERE usuario_id = $1
                AND modification_type = 'assign'
            ORDER BY user_role_id, usuario_id, timestamp DESC
        )
        SELECT EXISTS (
            SELECT 1
            FROM latest_roles lr
            JOIN user_role_permission urp ON lr.user_role_id = urp.user_role_id
            JOIN permission p ON urp.permission_id = p.id
            WHERE p.action = $2
                AND p.resource = $3
                AND urp.modification_type = 'grant'
            ORDER BY urp.timestamp DESC
            LIMIT 1
        )
    `, [user.id, action, resource]);
    
    if (!hasPermission.rows[0].exists) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    
    next();
}
```

**Simplified System:**
```javascript
function requireRole(...roles) {
    return (req, res, next) => {
        const { user } = req;
        
        if (!roles.includes(user.role)) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        
        next();
    };
}

function requireOwnership(getResourceOwnerId) {
    return async (req, res, next) => {
        const { user } = req;
        
        if (user.role === 'admin') {
            return next(); // Admins bypass ownership
        }
        
        const ownerId = await getResourceOwnerId(req);
        
        if (ownerId !== user.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        
        next();
    };
}

// Usage:
app.delete('/api/posts/:id', 
    requireOwnership(async (req) => {
        const post = await db.getPost(req.params.id);
        return post.usuario_id;
    }),
    deletePost
);

app.post('/api/posts/moderate', 
    requireRole('moderator', 'admin'),
    moderatePost
);
```

## When to Use Each System

### Use Simplified System When:

✅ Building MVP/early stage product  
✅ Team size < 10 developers  
✅ Need to ship quickly  
✅ Permission needs are straightforward  
✅ Most users have similar capabilities  
✅ You want easy debugging  
✅ Performance is critical  

### Use Complex RBAC When:

✅ Enterprise/mature product  
✅ Need audit trails for compliance  
✅ Highly customizable per-customer permissions  
✅ 10+ different permission types needed  
✅ Dynamic permission assignment required  
✅ Need permission versioning/history  
✅ Multiple organizations with different rules  

## Migration Path

### Phase 1: MVP Launch (Now)
- Use simplified system
- 3 roles: user, moderator, admin
- Owner-based entity management

### Phase 2: Growth (3-6 months)
- Add co-admin capability (already in simplified)
- Monitor which permissions users actually need
- Gather feedback on missing capabilities

### Phase 3: Scale (6-12 months)
- IF needed, gradually introduce granular permissions
- Start with most requested permission splits
- Keep backward compatibility

### Phase 4: Maturity (12+ months)
- Consider full RBAC if justified by usage
- Or use external system (AWS IAM, Auth0 RBAC, etc.)
- Migrate gradually, table by table

## Recommendation

**For your MVP: Use the Simplified System**

Reasons:
1. **Faster to market** - Less code to write and test
2. **Easier to maintain** - New developers understand in minutes
3. **Better performance** - Simpler queries = faster responses
4. **Sufficient for MVP** - Covers all core use cases
5. **Flexible** - Easy to add complexity later if needed

The complex RBAC system is insurance you don't need yet. You can always add it when you have real user data showing it's necessary.

## Next Steps

1. ✅ Run `simplified_permissions_migration.sql`
2. ✅ Run `insert_simplified_permissions.sql`
3. ✅ Update API code to use new permission logic
4. ✅ Write tests for permission checks
5. ✅ (Optional) Remove complex tables with backup
6. 🚀 Ship MVP and gather real user feedback
