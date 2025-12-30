-- Migration: Add role column to usuario table and update id to INT
-- This migration aligns the database with the Prisma schema

-- Add role column if it doesn't exist
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS role INT DEFAULT 2 NOT NULL;

-- Create an index for faster role-based queries
CREATE INDEX IF NOT EXISTS idx_usuario_role ON usuario(role);

-- Note: If you need to change usuario.id from UUID to INT (SERIAL), that requires more complex migration:
-- 1. This would break all foreign key references
-- 2. You would need to migrate all related tables
-- 3. For now, we're only adding the role column

-- To fully migrate from UUID to INT, you would need to:
-- 1. Drop all foreign key constraints referencing usuario.id
-- 2. Alter usuario.id column type
-- 3. Update all foreign key columns in related tables
-- 4. Re-create all foreign key constraints
-- 5. This is a destructive operation and should be done carefully
