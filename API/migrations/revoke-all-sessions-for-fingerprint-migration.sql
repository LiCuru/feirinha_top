-- Migration: Revoke all active sessions for fingerprint fix deployment
-- 
-- Purpose: Force all users to re-login with the new normalized pixelRatio fingerprint
-- 
-- Background: The fingerprint generation logic changed to normalize pixelRatio to 1
-- (instead of using actual devicePixelRatio). This prevents false-positive revocations
-- when users zoom their browser. However, existing sessions have the old fingerprint,
-- so they will mismatch when users make requests with the new code.
-- 
-- Solution: Revoke all active sessions so users must re-login and get a fresh session
-- with the new fingerprint logic.
--
-- Safe to run: Yes - users will simply need to log in again
-- Rollback: Not needed - revoked sessions are preserved for audit
--
-- Date: 2026-04-17
-- Related: MIGRATION_SESSION_FIX.md

BEGIN;

-- Count active sessions before revocation (for logging)
SELECT COUNT(*) as active_sessions_before 
FROM sessao 
WHERE revoked = false;

-- Revoke all active sessions
UPDATE sessao 
SET 
  revoked = true,
  revoked_at = NOW(),
  revoked_reason = 'fingerprint_migration',
  revoked_by = NULL  -- System-initiated, not by a specific user
WHERE revoked = false;

-- Update corresponding sessao_detail records
UPDATE sessao_detail 
SET 
  revoked = true,
  revoked_at = NOW(),
  revoked_reason = 'fingerprint_migration',
  logout_time = NOW()
WHERE logout_time IS NULL 
  AND sessao_id IN (
    SELECT id FROM sessao WHERE revoked_reason = 'fingerprint_migration'
  );

-- Count revoked sessions (for verification)
SELECT COUNT(*) as sessions_revoked 
FROM sessao 
WHERE revoked_reason = 'fingerprint_migration';

-- Show sample of revoked sessions (for verification)
SELECT 
  s.id as session_id,
  u.email,
  s.created_at,
  s.revoked_at,
  s.revoked_reason,
  s.ip_address,
  s.device_type
FROM sessao s
JOIN usuario u ON s.usuario_id = u.id
WHERE s.revoked_reason = 'fingerprint_migration'
ORDER BY s.created_at DESC
LIMIT 10;

COMMIT;

-- Expected result:
-- All active sessions are now revoked with reason 'fingerprint_migration'
-- Users will be prompted to log in again on their next request
-- New sessions will use the normalized pixelRatio fingerprint

-- Verification queries (run after migration):

-- Check no active sessions remain (should return 0)
-- SELECT COUNT(*) FROM sessao WHERE revoked = false;

-- Check revoked sessions by reason
-- SELECT revoked_reason, COUNT(*) FROM sessao WHERE revoked = true GROUP BY revoked_reason;

-- Monitor new logins after migration
-- SELECT COUNT(*), DATE(created_at) FROM sessao WHERE created_at > NOW() GROUP BY DATE(created_at);
