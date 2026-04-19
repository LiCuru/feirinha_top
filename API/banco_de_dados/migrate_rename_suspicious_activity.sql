-- =============================================================================
-- Migration: Rename suspicious_device_activity to suspicious_activity_log
-- =============================================================================
-- This script renames the table and all related constraints/indexes
-- Safe to run on production - no data loss
-- =============================================================================

-- Step 1: Rename the main table
ALTER TABLE suspicious_device_activity RENAME TO suspicious_activity_log;

-- Step 2: Rename the column in auto_action_log table
ALTER TABLE auto_action_log 
  RENAME COLUMN suspicious_device_activity_id TO suspicious_activity_log_id;

-- Step 3: Update foreign key constraints

-- Drop old constraint and create new one with correct name and reference
ALTER TABLE auto_action_log 
  DROP CONSTRAINT IF EXISTS fk_auto_action_log_suspicious_activity;
  
ALTER TABLE auto_action_log
  ADD CONSTRAINT fk_auto_action_log_suspicious_activity
    FOREIGN KEY (suspicious_activity_log_id) 
    REFERENCES suspicious_activity_log(id) 
    ON DELETE CASCADE;

-- Step 4: Rename all constraints on suspicious_activity_log for consistency

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_device_detail_id 
  TO fk_suspicious_activity_log_device_detail_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_sessao_id 
  TO fk_suspicious_activity_log_sessao_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_login_attempt_id 
  TO fk_suspicious_activity_log_login_attempt_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_two_factor_attempt_id 
  TO fk_suspicious_activity_log_two_factor_attempt_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_password_reset_attempt_id 
  TO fk_suspicious_activity_log_password_reset_attempt_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_forbidden_user_activity_log_id 
  TO fk_suspicious_activity_log_forbidden_user_activity_log_id;

ALTER TABLE suspicious_activity_log 
  RENAME CONSTRAINT fk_suspicious_device_activity_reviewed_by 
  TO fk_suspicious_activity_log_reviewed_by;

-- Step 5: Update indexes

-- Recreate index on auto_action_log with new column name
DROP INDEX IF EXISTS idx_auto_action_log_suspicious_activity;
CREATE INDEX idx_auto_action_log_suspicious_activity 
  ON auto_action_log(suspicious_activity_log_id);

-- Step 6: Update the tabela metadata table
UPDATE tabela 
  SET nome = 'suspicious_activity_log' 
  WHERE nome = 'suspicious_device_activity';

-- Step 7: Verify the changes
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'suspicious_activity_log') THEN
    RAISE NOTICE '✓ Table suspicious_activity_log exists';
  ELSE
    RAISE EXCEPTION '✗ Table suspicious_activity_log not found!';
  END IF;
  
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'auto_action_log' AND column_name = 'suspicious_activity_log_id') THEN
    RAISE NOTICE '✓ Column suspicious_activity_log_id exists in auto_action_log';
  ELSE
    RAISE EXCEPTION '✗ Column suspicious_activity_log_id not found in auto_action_log!';
  END IF;
  
  IF EXISTS (SELECT 1 FROM tabela WHERE nome = 'suspicious_activity_log') THEN
    RAISE NOTICE '✓ Table name updated in tabela metadata';
  ELSE
    RAISE EXCEPTION '✗ Table name not updated in tabela metadata!';
  END IF;
  
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Migration completed successfully!';
  RAISE NOTICE '========================================';
END $$;
