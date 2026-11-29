/**
 * AutoActionStrategy Tests
 */

import { AutoActionStrategy } from '../../src/services/security/threatDetection/AutoActionStrategy';

describe('AutoActionStrategy', () => {
  describe('decideAction', () => {
    describe('Critical Threats (9-10)', () => {
      it('should lock account for brute force critical', () => {
        const action = AutoActionStrategy.decideAction('brute_force_critical', 10);
        expect(action).toBe('account_locked');
      });

      it('should lock account for 2FA backup code brute force', () => {
        const action = AutoActionStrategy.decideAction('2fa_backup_code_brute_force', 9);
        expect(action).toBe('account_locked');
      });

      it('should lock account for 2FA recovery abuse', () => {
        const action = AutoActionStrategy.decideAction('2fa_recovery_abuse', 9);
        expect(action).toBe('account_locked');
      });

      it('should revoke session for account takeover when session available', () => {
        const action = AutoActionStrategy.decideAction(
          'account_takeover_indicator',
          9,
          { hasSession: true }
        );
        expect(action).toBe('session_revoked');
      });

      it('should lock account for account takeover without session', () => {
        const action = AutoActionStrategy.decideAction(
          'account_takeover_indicator',
          9,
          { hasSession: false }
        );
        expect(action).toBe('account_locked');
      });

      it('should blacklist device for credential stuffing', () => {
        const action = AutoActionStrategy.decideAction('credential_stuffing', 9);
        expect(action).toBe('device_blacklisted');
      });

      it('should blacklist device for malicious IP', () => {
        const action = AutoActionStrategy.decideAction('malicious_ip', 10);
        expect(action).toBe('device_blacklisted');
      });

      it('should revoke session for concurrent session anomaly', () => {
        const action = AutoActionStrategy.decideAction(
          'concurrent_session_anomaly',
          9,
          { hasSession: true }
        );
        expect(action).toBe('session_revoked');
      });

      it('risco 7 de sessões simultâneas só pede verificação, não limita o aparelho', () => {
        const action = AutoActionStrategy.decideAction(
          'concurrent_session_anomaly',
          7,
          { hasSession: true, hasUser: true }
        );
        expect(action).toBe('additional_verification_required');
      });

      it('should default to device blacklist for unknown critical threats', () => {
        const action = AutoActionStrategy.decideAction('unknown_critical_threat', 10);
        expect(action).toBe('device_blacklisted');
      });
    });

    describe('High Risk Threats (7-8)', () => {
      it('should temporarily block IP for brute force attack', () => {
        const action = AutoActionStrategy.decideAction('brute_force_attack', 8);
        expect(action).toBe('temporary_ip_block');
      });

      it('should temporarily block IP for password spray', () => {
        const action = AutoActionStrategy.decideAction('password_spray_attack', 8);
        expect(action).toBe('temporary_ip_block');
      });

      it('should revoke session for impossible travel when session available', () => {
        const action = AutoActionStrategy.decideAction(
          'impossible_travel',
          8,
          { hasSession: true }
        );
        expect(action).toBe('session_revoked');
      });

      it('should require verification for impossible travel without session', () => {
        const action = AutoActionStrategy.decideAction(
          'impossible_travel',
          8,
          { hasSession: false }
        );
        expect(action).toBe('additional_verification_required');
      });

      it('should require verification for Tor access', () => {
        const action = AutoActionStrategy.decideAction('tor_network_access', 7);
        expect(action).toBe('additional_verification_required');
      });

      it('should require verification for VPN/Proxy access', () => {
        const action = AutoActionStrategy.decideAction('vpn_proxy_access', 7);
        expect(action).toBe('additional_verification_required');
      });

      it('should rate limit for 2FA bypass attempt', () => {
        const action = AutoActionStrategy.decideAction('2fa_bypass_attempt', 7);
        expect(action).toBe('rate_limited');
      });

      it('should require captcha for bot detection', () => {
        const action = AutoActionStrategy.decideAction('bot_detected', 7);
        expect(action).toBe('captcha_required');
      });

      it('should default to rate limited for unknown high risk threats', () => {
        const action = AutoActionStrategy.decideAction('unknown_high_risk', 8);
        expect(action).toBe('rate_limited');
      });
    });

    describe('Medium Risk Threats (5-6)', () => {
      it('senha errada numa conta só: registra, sem segurar o aparelho (o bloqueio da conta cobre)', () => {
        const action = AutoActionStrategy.decideAction('brute_force_pattern_detected', 6);
        expect(action).toBe('additional_verification_required');
      });

      it('should require verification for geolocation anomaly', () => {
        const action = AutoActionStrategy.decideAction('geolocation_anomaly', 6);
        expect(action).toBe('additional_verification_required');
      });

      it('should require verification for unusual access time', () => {
        const action = AutoActionStrategy.decideAction('unusual_access_time', 5);
        expect(action).toBe('additional_verification_required');
      });

      it('should require captcha for bot detected (medium risk)', () => {
        const action = AutoActionStrategy.decideAction('bot_detected', 5);
        expect(action).toBe('captcha_required');
      });

      it('should default to verification for unknown medium risk threats', () => {
        const action = AutoActionStrategy.decideAction('unknown_medium_risk', 6);
        expect(action).toBe('additional_verification_required');
      });
    });

    describe('Low Risk Threats (3-4)', () => {
      it('should require captcha for account enumeration', () => {
        const action = AutoActionStrategy.decideAction('account_enumeration', 4);
        expect(action).toBe('captcha_required');
      });

      it('should require verification for unusual access time (low risk)', () => {
        const action = AutoActionStrategy.decideAction('unusual_access_time', 3);
        expect(action).toBe('additional_verification_required');
      });

      it('should default to captcha for unknown low risk threats', () => {
        const action = AutoActionStrategy.decideAction('unknown_low_risk', 4);
        expect(action).toBe('captcha_required');
      });
    });

    describe('Minimal Risk (1-2)', () => {
      it('should take no action for minimal risk', () => {
        const action = AutoActionStrategy.decideAction('some_threat', 2);
        expect(action).toBe('none');
      });

      it('should take no action for risk score 1', () => {
        const action = AutoActionStrategy.decideAction('some_threat', 1);
        expect(action).toBe('none');
      });
    });
  });

  describe('getActionPriority', () => {
    it('should return highest priority for account lock', () => {
      expect(AutoActionStrategy.getActionPriority('account_locked')).toBe(10);
    });

    it('should return high priority for device blacklist', () => {
      expect(AutoActionStrategy.getActionPriority('device_blacklisted')).toBe(9);
    });

    it('should return medium-high priority for session revoke', () => {
      expect(AutoActionStrategy.getActionPriority('session_revoked')).toBe(8);
    });

    it('should return medium priority for rate limit', () => {
      expect(AutoActionStrategy.getActionPriority('rate_limited')).toBe(5);
    });

    it('should return low priority for captcha', () => {
      expect(AutoActionStrategy.getActionPriority('captcha_required')).toBe(3);
    });

    it('should return zero priority for no action', () => {
      expect(AutoActionStrategy.getActionPriority('none')).toBe(0);
    });
  });

  describe('validateActionContext', () => {
    it('should validate session_revoked requires session', () => {
      const result = AutoActionStrategy.validateActionContext('session_revoked', {
        hasSession: false,
      });
      expect(result.valid).toBe(false);
      expect(result.missingContext).toContain('session');
    });

    it('should validate session_revoked succeeds with session', () => {
      const result = AutoActionStrategy.validateActionContext('session_revoked', {
        hasSession: true,
      });
      expect(result.valid).toBe(true);
      expect(result.missingContext).toBeUndefined();
    });

    it('should validate account_locked requires user', () => {
      const result = AutoActionStrategy.validateActionContext('account_locked', {
        hasUser: false,
      });
      expect(result.valid).toBe(false);
      expect(result.missingContext).toContain('user');
    });

    it('should validate temporary_ip_block requires IP', () => {
      const result = AutoActionStrategy.validateActionContext('temporary_ip_block', {
        hasIP: false,
      });
      expect(result.valid).toBe(false);
      expect(result.missingContext).toContain('ipAddress');
    });

    it('should validate device_blacklisted requires device', () => {
      const result = AutoActionStrategy.validateActionContext('device_blacklisted', {
        hasDevice: false,
      });
      expect(result.valid).toBe(false);
      expect(result.missingContext).toContain('device');
    });

    it('should validate rate_limited requires device or IP', () => {
      const result = AutoActionStrategy.validateActionContext('rate_limited', {
        hasDevice: false,
        hasIP: false,
      });
      expect(result.valid).toBe(false);
      expect(result.missingContext).toContain('device or ipAddress');
    });

    it('should validate rate_limited succeeds with device', () => {
      const result = AutoActionStrategy.validateActionContext('rate_limited', {
        hasDevice: true,
        hasIP: false,
      });
      expect(result.valid).toBe(true);
    });

    it('should validate rate_limited succeeds with IP', () => {
      const result = AutoActionStrategy.validateActionContext('rate_limited', {
        hasDevice: false,
        hasIP: true,
      });
      expect(result.valid).toBe(true);
    });

    it('should validate captcha_required always succeeds', () => {
      const result = AutoActionStrategy.validateActionContext('captcha_required', {});
      expect(result.valid).toBe(true);
    });
  });

  describe('getFallbackAction', () => {
    it('should fallback from session_revoked to verification if user available', () => {
      const fallback = AutoActionStrategy.getFallbackAction('session_revoked', {
        hasUser: true,
      });
      expect(fallback).toBe('additional_verification_required');
    });

    it('should fallback from session_revoked to request_blocked if no context', () => {
      const fallback = AutoActionStrategy.getFallbackAction('session_revoked', {});
      expect(fallback).toBe('request_blocked');
    });

    it('should fallback from account_locked to session_revoked if session available', () => {
      const fallback = AutoActionStrategy.getFallbackAction('account_locked', {
        hasSession: true,
      });
      expect(fallback).toBe('session_revoked');
    });

    it('should fallback from device_blacklisted to session_revoked if session available', () => {
      const fallback = AutoActionStrategy.getFallbackAction('device_blacklisted', {
        hasSession: true,
      });
      expect(fallback).toBe('session_revoked');
    });

    it('should fallback from device_blacklisted to IP block if IP available', () => {
      const fallback = AutoActionStrategy.getFallbackAction('device_blacklisted', {
        hasIP: true,
      });
      expect(fallback).toBe('temporary_ip_block');
    });

    it('should fallback from temporary_ip_block to rate_limited if device available', () => {
      const fallback = AutoActionStrategy.getFallbackAction('temporary_ip_block', {
        hasDevice: true,
      });
      expect(fallback).toBe('rate_limited');
    });

    it('should fallback to request_blocked as last resort', () => {
      const fallback = AutoActionStrategy.getFallbackAction('temporary_ip_block', {});
      expect(fallback).toBe('request_blocked');
    });
  });
});
