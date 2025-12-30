-- Migration: Replace instagram/facebook with website and social_profile fields
-- Date: 2025-11-25

-- Add new columns
ALTER TABLE usuario 
ADD COLUMN IF NOT EXISTS website VARCHAR(255),
ADD COLUMN IF NOT EXISTS social_profile_1 VARCHAR(255),
ADD COLUMN IF NOT EXISTS social_profile_2 VARCHAR(255),
ADD COLUMN IF NOT EXISTS social_profile_3 VARCHAR(255),
ADD COLUMN IF NOT EXISTS social_profile_4 VARCHAR(255);

-- Drop old columns (only if they exist)
ALTER TABLE usuario 
DROP COLUMN IF EXISTS instagram,
DROP COLUMN IF EXISTS facebook;
