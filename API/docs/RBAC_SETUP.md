# Role-Based Access Control (RBAC) Setup

## Overview
The database now includes a comprehensive Role-Based Access Control (RBAC) system for managing user permissions.

## Database Schema Changes

### 1. Updated `usuarios` Table
- **New Column**: `role VARCHAR(50) DEFAULT 'user' NOT NULL`
  - Stores the primary role for each user
  - Default value is 'user'
  - Can be: 'admin', 'moderator', or 'user'

### 2. New Tables

#### `roles` Table
Stores available roles in the system.
- `id` - Primary key
- `name` - Unique role name (e.g., 'admin', 'moderator', 'user')
- `description` - Description of the role
- `created_at` - Timestamp
- `updated_at` - Timestamp

#### `permissions` Table
Defines specific permissions for resources and actions.
- `id` - Primary key
- `name` - Unique permission name (e.g., 'users.view', 'products.create')
- `description` - Description of the permission
- `resource` - The resource type (e.g., 'users', 'products', 'images')
- `action` - The action type (e.g., 'view', 'create', 'update', 'delete')
- `created_at` - Timestamp

#### `role_permissions` Table
Junction table linking roles to permissions (many-to-many).
- `role_id` - Foreign key to roles
- `permission_id` - Foreign key to permissions
- `granted_at` - Timestamp when permission was granted

#### `user_roles` Table (Optional)
Junction table for users with multiple roles (many-to-many).
- `usuario_id` - Foreign key to usuarios
- `role_id` - Foreign key to roles
- `assigned_at` - Timestamp when role was assigned

**Note**: If you only need single role per user, you can use just the `role` column in the `usuarios` table and skip this table.

#### `password_history` Table
Tracks password history for security.
- `id` - Primary key
- `usuario_id` - Foreign key to usuarios
- `senha_hash` - Hashed password
- `created_at` - Timestamp

## Default Roles

Three default roles are created:

1. **admin** - Administrator with full system access
   - All permissions granted

2. **moderator** - Content manager
   - Can view, create, update, delete products
   - Can view, create, delete images
   - Can view users

3. **user** - Regular user
   - Can view and create products
   - Can view and create images

## Default Permissions

### User Permissions
- `users.view` - View user profiles
- `users.create` - Create new users
- `users.update` - Update user information
- `users.delete` - Delete users

### Product Permissions
- `products.view` - View products
- `products.create` - Create new products
- `products.update` - Update products
- `products.delete` - Delete products

### Image Permissions
- `images.view` - View images
- `images.create` - Upload new images
- `images.delete` - Delete images

### Role Management
- `roles.manage` - Manage roles and permissions

## Usage Examples

### Check User Role
```sql
SELECT role FROM usuarios WHERE id = 1;
```

### Get All Permissions for a Role
```sql
SELECT p.name, p.description, p.resource, p.action
FROM permissions p
JOIN role_permissions rp ON p.id = rp.permission_id
JOIN roles r ON r.id = rp.role_id
WHERE r.name = 'admin';
```

### Check if User Has Specific Permission
```sql
SELECT EXISTS (
    SELECT 1
    FROM usuarios u
    JOIN roles r ON r.name = u.role
    JOIN role_permissions rp ON rp.role_id = r.id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE u.id = 1 AND p.name = 'products.delete'
) AS has_permission;
```

### Assign Role to User
```sql
UPDATE usuarios SET role = 'moderator' WHERE id = 1;
```

### Add Custom Permission
```sql
INSERT INTO permissions (name, description, resource, action)
VALUES ('comments.moderate', 'Moderate user comments', 'comments', 'moderate');
```

### Grant Permission to Role
```sql
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'moderator' AND p.name = 'comments.moderate';
```

## Implementation in Code

To implement RBAC in your application:

1. **Middleware for Role Check**
   - Create middleware to verify user role from session/token
   - Compare against required role for endpoint

2. **Middleware for Permission Check**
   - Create middleware to check specific permissions
   - Query `role_permissions` table based on user's role

3. **Update Prisma Schema**
   - Add the `role` field to Usuario model
   - Add Role, Permission, RolePermission models
   - Run `npx prisma db pull` to sync schema

4. **Protected Routes**
   - Apply role/permission middleware to sensitive routes
   - Example: Only admins can access `/admin/*` routes

## Migration

If you have existing users in the database:
```sql
-- Set default role for existing users
UPDATE usuarios SET role = 'user' WHERE role IS NULL;
```

## Security Considerations

1. Always validate roles on the server-side
2. Never trust client-side role information
3. Log permission changes for audit trail
4. Regularly review role assignments
5. Implement principle of least privilege
