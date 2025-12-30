# Database Schema Update Summary - UUID Migration

## Date: October 16, 2025

## Changes Made

### 1. Permission Table ID Changed to UUID

**Before:**
```sql
CREATE TABLE permission (
    id SERIAL PRIMARY KEY,
    ...
);
```

**After:**
```sql
CREATE TABLE permission (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ...
);
```

**Reason:** Frontend applications work better with UUIDs as they:
- Are globally unique across systems
- Can be generated client-side if needed
- Provide better security (no sequential ID exposure)
- Are easier to reference in distributed systems

### 2. Updated Foreign Key References

All tables that reference `permission.id` were updated from `INTEGER` to `UUID`:

#### user_role_permission
```sql
permission_id UUID NOT NULL  -- was INTEGER
```

#### cooperativa_role_permission
```sql
permission_id UUID NOT NULL  -- was INTEGER
```

#### grupo_role_permission
```sql
permission_id UUID NOT NULL  -- was INTEGER
```

### 3. Complete List of UUID ID Fields

The following tables now use UUID for their primary keys:

| Table | ID Field | Purpose |
|-------|----------|---------|
| usuario | id | User accounts |
| cooperativa | id | Cooperatives |
| grupo | id | Groups |
| post | id | Posts/content |
| user_role | id | User roles |
| cooperativa_role | id | Cooperative roles |
| grupo_role | id | Group roles |
| **permission** | **id** | **System permissions** |

### 4. Tables Still Using Integer IDs

The following tables continue to use integer IDs (no frontend exposure needed):

| Table | ID Field | Reason |
|-------|----------|--------|
| tag | id | Internal categorization |
| imagem | id | Internal image tracking |
| cep | id | Brazilian postal code system |
| moderacao | id | Moderation types (lookup) |
| promocao | id | Promotions |
| comentario | id | Comments |
| sessao_detail | id | Session logging |
| user_activity_log | id | Activity logging |
| login_attempt | id | Login tracking |
| password_reset_token | id | Temporary tokens |
| password_history | id | Audit trail |
| image_descriptions | id | AI-generated labels |

## Frontend Usage Examples

### TypeScript Interfaces

```typescript
// Permission type
interface Permission {
  id: string; // UUID
  name: string;
  description: string;
  resource: string;
  action: string;
  created_at: Date;
}

// User role with permissions
interface UserRole {
  id: string; // UUID
  usuario_id: string; // UUID
  created_by: string; // UUID
  created_at: Date;
  permissions: Permission[];
}

// API Response example
interface PermissionListResponse {
  permissions: Permission[];
  total: number;
}
```

### API Endpoints

```typescript
// GET /api/permissions
// Returns all permissions
GET /api/permissions
Response: {
  permissions: [
    {
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "user:read:own",
      description: "View own user profile",
      resource: "usuario",
      action: "read",
      created_at: "2025-10-16T12:00:00.000Z"
    }
  ]
}

// POST /api/roles/{roleId}/permissions
// Assign permission to role
POST /api/roles/550e8400-e29b-41d4-a716-446655440001/permissions
Body: {
  permission_id: "550e8400-e29b-41d4-a716-446655440000",
  granted_by: "550e8400-e29b-41d4-a716-446655440002"
}
```

### React Example

```tsx
import { useState, useEffect } from 'react';

interface Permission {
  id: string;
  name: string;
  description: string;
  resource: string;
  action: string;
}

function PermissionSelector() {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch('/api/permissions')
      .then(res => res.json())
      .then(data => setPermissions(data.permissions));
  }, []);

  const togglePermission = (permissionId: string) => {
    setSelectedPermissions(prev => {
      const next = new Set(prev);
      if (next.has(permissionId)) {
        next.delete(permissionId);
      } else {
        next.add(permissionId);
      }
      return next;
    });
  };

  return (
    <div>
      {permissions.map(permission => (
        <label key={permission.id}>
          <input
            type="checkbox"
            checked={selectedPermissions.has(permission.id)}
            onChange={() => togglePermission(permission.id)}
          />
          {permission.name} - {permission.description}
        </label>
      ))}
    </div>
  );
}
```

## Migration Notes

### If You Have Existing Data

If you already have a database with data, you'll need to:

1. **Backup your database first**
2. **Create a migration script:**

```sql
-- Step 1: Add new UUID column
ALTER TABLE permission ADD COLUMN id_new UUID DEFAULT uuid_generate_v4();

-- Step 2: Update foreign key tables to add new UUID columns
ALTER TABLE user_role_permission ADD COLUMN permission_id_new UUID;
ALTER TABLE cooperativa_role_permission ADD COLUMN permission_id_new UUID;
ALTER TABLE grupo_role_permission ADD COLUMN permission_id_new UUID;

-- Step 3: Populate UUID mappings
UPDATE user_role_permission urp
SET permission_id_new = p.id_new
FROM permission p
WHERE urp.permission_id = p.id;

UPDATE cooperativa_role_permission crp
SET permission_id_new = p.id_new
FROM permission p
WHERE crp.permission_id = p.id;

UPDATE grupo_role_permission grp
SET permission_id_new = p.id_new
FROM permission p
WHERE grp.permission_id = p.id;

-- Step 4: Drop old columns and constraints
ALTER TABLE user_role_permission DROP CONSTRAINT fk_user_role_permission_permission;
ALTER TABLE cooperativa_role_permission DROP CONSTRAINT fk_cooperativa_role_permission_permission;
ALTER TABLE grupo_role_permission DROP CONSTRAINT fk_grupo_role_permission_permission;

ALTER TABLE user_role_permission DROP COLUMN permission_id;
ALTER TABLE cooperativa_role_permission DROP COLUMN permission_id;
ALTER TABLE grupo_role_permission DROP COLUMN permission_id;

-- Step 5: Rename new columns
ALTER TABLE user_role_permission RENAME COLUMN permission_id_new TO permission_id;
ALTER TABLE cooperativa_role_permission RENAME COLUMN permission_id_new TO permission_id;
ALTER TABLE grupo_role_permission RENAME COLUMN permission_id_new TO permission_id;

ALTER TABLE permission DROP COLUMN id;
ALTER TABLE permission RENAME COLUMN id_new TO id;
ALTER TABLE permission ADD PRIMARY KEY (id);

-- Step 6: Recreate foreign keys
ALTER TABLE user_role_permission ADD CONSTRAINT fk_user_role_permission_permission
    FOREIGN KEY (permission_id) REFERENCES permission(id) ON DELETE CASCADE;

ALTER TABLE cooperativa_role_permission ADD CONSTRAINT fk_cooperativa_role_permission_permission
    FOREIGN KEY (permission_id) REFERENCES permission(id) ON DELETE CASCADE;

ALTER TABLE grupo_role_permission ADD CONSTRAINT fk_grupo_role_permission_permission
    FOREIGN KEY (permission_id) REFERENCES permission(id) ON DELETE CASCADE;

-- Step 7: Recreate composite primary keys
ALTER TABLE user_role_permission DROP CONSTRAINT user_role_permission_pkey;
ALTER TABLE user_role_permission ADD PRIMARY KEY (user_role_id, permission_id, granted_by, timestamp);

ALTER TABLE cooperativa_role_permission DROP CONSTRAINT cooperativa_role_permission_pkey;
ALTER TABLE cooperativa_role_permission ADD PRIMARY KEY (cooperativa_role_id, permission_id, granted_by, timestamp);

ALTER TABLE grupo_role_permission DROP CONSTRAINT grupo_role_permission_pkey;
ALTER TABLE grupo_role_permission ADD PRIMARY KEY (grupo_role_id, permission_id, granted_by, timestamp);
```

### For Fresh Installations

Simply run the updated `criacao_das_tabelas.sql` script - no migration needed.

## Testing

After migration, verify:

```sql
-- Check permission table uses UUID
SELECT id, name FROM permission LIMIT 1;
-- Should return a UUID like: 550e8400-e29b-41d4-a716-446655440000

-- Check foreign key relationships
SELECT 
    urp.user_role_id,
    urp.permission_id,
    p.name
FROM user_role_permission urp
JOIN permission p ON urp.permission_id = p.id
LIMIT 1;
```

## Benefits

1. **Frontend Friendly**: UUIDs are easier to work with in JavaScript/TypeScript
2. **Security**: No sequential ID exposure
3. **Distributed Systems**: Can generate UUIDs in multiple places without conflicts
4. **API Design**: RESTful URLs with UUIDs are more secure
5. **Caching**: UUID-based cache keys are globally unique

## Updated Files

- ✅ `criacao_das_tabelas.sql` - Main schema file
- ✅ `tabelas_para_diagramas.sql` - Diagram schema
- ✅ `insert_permissions.sql` - Permission insert script (already compatible)
- ✅ `create_default_roles.sql` - Role creation script (already compatible)
