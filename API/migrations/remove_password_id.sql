-- Migration: Remove password_id from usuario table
-- This simplifies the schema by using the latest password by timestamp instead of a pointer
-- 
-- IMPORTANT: This migration is safe because:
-- 1. The application code has been updated to use latest password by timestamp
-- 2. All existing passwords are already linked via usuario_id in usuario_password table
-- 3. No data is lost - password history is preserved

-- Step 1: Drop the foreign key constraint
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS fk_usuario_password_id;

-- Step 2: Remove the password_id column
ALTER TABLE usuario DROP COLUMN IF EXISTS password_id;

-- Verification query (run manually to verify):
-- SELECT u.id, u.email, up.created_at as password_created
-- FROM usuario u
-- LEFT JOIN usuario_password up ON u.id = up.usuario_id
-- ORDER BY u.id, up.created_at DESC;
