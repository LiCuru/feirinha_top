# Simplified Permission System for MVP

## Overview

This is a streamlined permission system designed for MVP launch. It replaces the complex RBAC (Role-Based Access Control) system with a simple, effective approach.

## Architecture

### 1. User Roles (3 levels)

```sql
usuario.role: 'user' | 'moderator' | 'admin'
```

- **user** (default): Regular users who can manage their own content
- **moderator**: Can moderate/approve posts and handle flags
- **admin**: Full system access (ban users, manage everything)

### 2. Entity Ownership

```sql
cooperativa.created_by → usuario.id  (owner)
grupo.created_by → usuario.id  (owner)
```

- The creator has full management rights over their cooperativa/grupo
- Can add/remove members, edit details, delete entity

### 3. Co-Admin System (Optional)

```sql
cooperativa_usuario.is_admin: BOOLEAN
grupo_usuario.is_admin: BOOLEAN
```

- Entity owners can grant admin rights to trusted members
- Co-admins have same permissions as owner (except deleting the entity)

## Permission Logic

### User Posts

| Action | Who Can Do It |
|--------|--------------|
| Create own post | Any user |
| Edit own post | Post owner |
| Delete own post | Post owner OR admin |
| View public posts | Everyone |
| Ban/moderate posts | Moderator OR admin |

### Cooperativa/Grupo

| Action | Who Can Do It |
|--------|--------------|
| Create | Any user |
| Edit | Owner OR co-admins OR admin |
| Delete | Owner OR admin |
| Add members | Owner OR co-admins OR admin |
| Remove members | Owner OR co-admins OR admin |
| Grant co-admin | Owner OR admin |
| Create posts | Members (based on settings) |

### System

| Action | Who Can Do It |
|--------|--------------|
| Ban users | Admin only |
| View security logs | Admin only |
| Manage system settings | Admin only |

## Implementation Examples

### Backend Middleware/Guards

```javascript
// Check if user can edit a post
function canEditPost(user, post) {
  return post.usuario_id === user.id || 
         ['admin', 'moderator'].includes(user.role);
}

// Check if user can manage cooperativa
async function canManageCooperativa(userId, cooperativaId) {
  // Check if admin
  const user = await getUser(userId);
  if (user.role === 'admin') return true;
  
  // Check if owner
  const coop = await getCooperativa(cooperativaId);
  if (coop.created_by === userId) return true;
  
  // Check if co-admin
  const membership = await getCooperativaMembership(cooperativaId, userId);
  return membership?.is_admin === true;
}

// Check if user can moderate
function canModerate(user) {
  return ['moderator', 'admin'].includes(user.role);
}
```

### SQL Queries

```sql
-- Get latest membership status (temporal table)
WITH latest_membership AS (
  SELECT DISTINCT ON (cooperativa_id, usuario_id)
    cooperativa_id,
    usuario_id,
    is_admin,
    modification_type
  FROM cooperativa_usuario
  ORDER BY cooperativa_id, usuario_id, timestamp DESC
)
SELECT *
FROM latest_membership
WHERE modification_type = 'link'
  AND usuario_id = $1
  AND cooperativa_id = $2;

-- Check if user can manage cooperativa
SELECT 
  CASE 
    WHEN c.created_by = $1 THEN true
    WHEN u.role = 'admin' THEN true
    WHEN cu.is_admin = true THEN true
    ELSE false
  END as can_manage
FROM cooperativa c
LEFT JOIN usuario u ON u.id = $1
LEFT JOIN LATERAL (
  SELECT is_admin
  FROM cooperativa_usuario
  WHERE cooperativa_id = c.id 
    AND usuario_id = $1
    AND modification_type = 'link'
  ORDER BY timestamp DESC
  LIMIT 1
) cu ON true
WHERE c.id = $2;
```

## Migration Path

### To Apply Simplified System

1. **Backup your database** (CRITICAL!)

```bash
pg_dump -U postgres -d feirinha_db > backup_before_simplification.sql
```

2. **Run migration**

```bash
psql -U postgres -d feirinha_db -f simplified_permissions_migration.sql
```

3. **Update application code** to use new permission logic

4. **(Optional) Remove old tables** - Uncomment DROP statements in migration if you're sure you won't need the complex system

### When to Add Complex RBAC Back

Add the full permission system when you need:
- Fine-grained permissions (e.g., "can edit prices but not descriptions")
- Multiple custom roles per entity
- Permission auditing/history
- Per-resource permission overrides

Until then, the simplified system handles 99% of MVP needs.

## Database Changes Summary

### Added Columns

```sql
-- usuario table
ALTER TABLE usuario ADD COLUMN role VARCHAR(20) DEFAULT 'user';

-- cooperativa table  
ALTER TABLE cooperativa ADD COLUMN created_by INT;
ALTER TABLE cooperativa ADD COLUMN created_at TIMESTAMP(3);

-- grupo table
ALTER TABLE grupo ADD COLUMN created_by INT;
ALTER TABLE grupo ADD COLUMN created_at TIMESTAMP(3);

-- cooperativa_usuario table
ALTER TABLE cooperativa_usuario ADD COLUMN is_admin BOOLEAN DEFAULT FALSE;

-- grupo_usuario table
ALTER TABLE grupo_usuario ADD COLUMN is_admin BOOLEAN DEFAULT FALSE;
```

### Removed Tables (Optional)

- `permission`
- `user_role`, `user_role_name`, `user_role_permission`
- `cooperativa_role`, `cooperativa_role_name`, `cooperativa_role_permission`, `cooperativa_role_usuario`
- `grupo_role`, `grupo_role_name`, `grupo_role_permission`, `grupo_role_usuario`

## Benefits of Simplified System

✅ **Easier to understand** - 3 roles vs 50+ permissions  
✅ **Faster queries** - No complex joins across 5+ tables  
✅ **Easier testing** - Simple boolean logic  
✅ **Faster development** - Less boilerplate  
✅ **MVP-appropriate** - Ship faster, iterate based on real needs  

## Future Considerations

If you later need the complex RBAC:
- Keep the migration file as documentation
- The simplified system can coexist with RBAC (add it on top)
- Consider using a library like [Casbin](https://casbin.org/) or [CASL](https://casl.js.org/) instead of custom tables
