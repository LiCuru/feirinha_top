# PostgreSQL Constraint Names Shortened

## Issue
PostgreSQL has a 63-character limit for identifier names. Several foreign key constraint names in the `weekly_user_security_profile` table were exceeding this limit, causing truncation warnings.

## Changes Made

### File: `API/banco_de_dados/criacao_das_tabelas.sql`

Shortened 9 constraint names from the `weekly_user_security_profile` table:

| Before (length) | After (length) | Status |
|----------------|----------------|---------|
| `fk_weekly_user_security_profile_usuario_id` (43) | `fk_weekly_security_usuario` (26) | ✅ |
| `fk_weekly_user_security_profile_last_successful_login_id` (58) | `fk_weekly_security_last_success_login` (37) | ✅ |
| `fk_weekly_user_security_profile_last_failed_login_id` (54) | `fk_weekly_security_last_failed_login` (36) | ✅ |
| `fk_weekly_user_security_profile_last_successful_two_factor_attempt_id` (71) ❌ | `fk_weekly_security_last_success_2fa` (35) | ✅ |
| `fk_weekly_user_security_profile_last_failed_two_factor_attempt_id` (67) ❌ | `fk_weekly_security_last_failed_2fa` (34) | ✅ |
| `fk_weekly_user_security_profile_last_successful_password_reset_attempt_id` (79) ❌ | `fk_weekly_security_last_success_pwd_reset` (41) | ✅ |
| `fk_weekly_user_security_profile_last_failed_password_reset_attempt_id` (75) ❌ | `fk_weekly_security_last_failed_pwd_reset` (40) | ✅ |
| `fk_weekly_user_security_profile_last_forbidden_user_activity_log_id` (69) ❌ | `fk_weekly_security_last_forbidden_activity` (42) | ✅ |
| `fk_weekly_user_security_profile_last_usuario_lockout_id` (57) | `fk_weekly_security_last_lockout` (31) | ✅ |

**Legend:**
- ❌ = Was being truncated by PostgreSQL (>63 characters)
- ✅ = Now within limit (≤63 characters)

## Result

✅ **All constraint names are now under 63 characters**
✅ **No more truncation warnings will appear**
✅ **Constraint functionality remains identical**

## Files Modified

- `API/banco_de_dados/criacao_das_tabelas.sql`

## Files Not Modified

- `API/banco_de_dados/tabelas_para_diagramas.sql` - Uses `Ref:` syntax without constraint names

## Notes

- The shortened names follow a consistent pattern: `fk_weekly_security_<description>`
- Common abbreviations used:
  - `2fa` = two factor authentication
  - `pwd` = password
  - `success` = successful
  - Removed `_user_security_profile_` middle portion for brevity
- All foreign key relationships and cascade behaviors remain unchanged
