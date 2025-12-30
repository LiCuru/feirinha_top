-- =============================================================================
-- SIMPLIFIED PERMISSION SETUP FOR MVP
-- =============================================================================
-- This file sets up initial users with roles for the simplified permission system
-- Run AFTER simplified_permissions_migration.sql
-- =============================================================================

-- =============================================================================
-- SET ADMIN USERS
-- =============================================================================

-- Set system admin (if not already set in migration)
UPDATE usuario 
SET role = 'admin' 
WHERE email IN (
    'ligia.curupana@gmail.com',
    'ligiacmello@yahoo.com'
)
AND deleted_at IS NULL;

-- =============================================================================
-- EXAMPLE: SET MODERATORS (uncomment and modify as needed)
-- =============================================================================

/*
UPDATE usuario 
SET role = 'moderator'
WHERE email IN (
    'moderator@example.com'
)
AND deleted_at IS NULL;
*/

-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- Show all users with their roles
SELECT 
    id,
    email,
    role,
    banned,
    created_at
FROM usuario
WHERE deleted_at IS NULL
ORDER BY 
    CASE role
        WHEN 'admin' THEN 1
        WHEN 'moderator' THEN 2
        WHEN 'user' THEN 3
    END,
    created_at;

-- Count users by role
SELECT 
    role,
    COUNT(*) as count,
    COUNT(*) FILTER (WHERE banned = TRUE) as banned_count
FROM usuario
WHERE deleted_at IS NULL
GROUP BY role
ORDER BY 
    CASE role
        WHEN 'admin' THEN 1
        WHEN 'moderator' THEN 2
        WHEN 'user' THEN 3
    END;

-- Show admin users with details
SELECT 
    u.id,
    u.email,
    un.nome,
    u.role,
    u.email_validado,
    u.two_factor_enabled,
    u.created_at
FROM usuario u
LEFT JOIN LATERAL (
    SELECT nome
    FROM usuario_nome
    WHERE usuario_id = u.id
    ORDER BY timestamp DESC
    LIMIT 1
) un ON true
WHERE u.role IN ('admin', 'moderator')
    AND u.deleted_at IS NULL
ORDER BY u.role, u.created_at;

-- =============================================================================
-- PERMISSION CHECK HELPER FUNCTIONS (OPTIONAL)
-- =============================================================================

-- Function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin(user_id INT)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 
        FROM usuario 
        WHERE id = user_id 
            AND role = 'admin'
            AND deleted_at IS NULL
            AND banned = FALSE
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to check if user can moderate
CREATE OR REPLACE FUNCTION can_moderate(user_id INT)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 
        FROM usuario 
        WHERE id = user_id 
            AND role IN ('admin', 'moderator')
            AND deleted_at IS NULL
            AND banned = FALSE
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to check if user can manage cooperativa
CREATE OR REPLACE FUNCTION can_manage_cooperativa(user_id INT, cooperativa_id INT)
RETURNS BOOLEAN AS $$
DECLARE
    is_owner BOOLEAN;
    is_coop_admin BOOLEAN;
    is_sys_admin BOOLEAN;
BEGIN
    -- Check if system admin
    SELECT role = 'admin' INTO is_sys_admin
    FROM usuario
    WHERE id = user_id AND deleted_at IS NULL AND banned = FALSE;
    
    IF is_sys_admin THEN
        RETURN TRUE;
    END IF;
    
    -- Check if owner
    SELECT created_by = user_id INTO is_owner
    FROM cooperativa
    WHERE id = cooperativa_id;
    
    IF is_owner THEN
        RETURN TRUE;
    END IF;
    
    -- Check if co-admin (latest membership status)
    SELECT is_admin INTO is_coop_admin
    FROM cooperativa_usuario
    WHERE cooperativa_id = cooperativa_id
        AND usuario_id = user_id
        AND modification_type = 'link'
    ORDER BY timestamp DESC
    LIMIT 1;
    
    RETURN COALESCE(is_coop_admin, FALSE);
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to check if user can manage grupo
CREATE OR REPLACE FUNCTION can_manage_grupo(user_id INT, grupo_id INT)
RETURNS BOOLEAN AS $$
DECLARE
    is_owner BOOLEAN;
    is_grupo_admin BOOLEAN;
    is_sys_admin BOOLEAN;
BEGIN
    -- Check if system admin
    SELECT role = 'admin' INTO is_sys_admin
    FROM usuario
    WHERE id = user_id AND deleted_at IS NULL AND banned = FALSE;
    
    IF is_sys_admin THEN
        RETURN TRUE;
    END IF;
    
    -- Check if owner
    SELECT created_by = user_id INTO is_owner
    FROM grupo
    WHERE id = grupo_id;
    
    IF is_owner THEN
        RETURN TRUE;
    END IF;
    
    -- Check if co-admin (latest membership status)
    SELECT is_admin INTO is_grupo_admin
    FROM grupo_usuario
    WHERE grupo_id = grupo_id
        AND usuario_id = user_id
        AND modification_type = 'link'
    ORDER BY timestamp DESC
    LIMIT 1;
    
    RETURN COALESCE(is_grupo_admin, FALSE);
END;
$$ LANGUAGE plpgsql STABLE;

-- =============================================================================
-- TEST HELPER FUNCTIONS
-- =============================================================================

-- Test admin function
SELECT 
    u.email,
    u.role,
    is_admin(u.id) as has_admin_access
FROM usuario u
WHERE deleted_at IS NULL
LIMIT 5;

-- =============================================================================
-- END OF FILE
-- =============================================================================
