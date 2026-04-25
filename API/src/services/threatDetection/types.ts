/**
 * Threat Detection Types
 * 
 * Common types and interfaces for the threat detection system.
 */

export interface ThreatDetectionContext {
  usuarioId?: string | null;
  email?: string;
  deviceDetailId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  deviceType?: string;
  
  // Session context
  sessionId?: string | null;
  isNewSession?: boolean;
  previousIpAddress?: string | null;
  
  // Login attempt context
  loginAttemptId?: string | null;
  isLoginSuccess?: boolean;
  
  // Two-factor attempt context
  twoFactorAttemptId?: string | null;
  
  // Password reset attempt context
  passwordResetAttemptId?: string | null;
  
  // Historical context (for pattern analysis)
  recentLoginAttempts?: LoginAttemptHistoryItem[];
  recentSessions?: SessionHistoryItem[];
  userProfile?: UserProfile;
}

export interface LoginAttemptHistoryItem {
  id: string;
  success: boolean;
  ipAddress?: string | null;
  attempt_time: Date;
  failure_reason?: string | null;
}

export interface SessionHistoryItem {
  id: string;
  ipAddress?: string | null;
  deviceDetailId?: string | null;
  created_at: Date;
  last_used_at?: Date | null;
}

export interface UserProfile {
  id: string;
  email: string;
  created_at: Date;
  typical_access_hours?: number[];
  typical_locations?: string[];
  typical_devices?: string[];
}

export interface ThreatDetectionResult {
  threatDetected: boolean;
  reason?: string;
  riskScore: number;
  recommendedAction?: string;
  details?: Record<string, any>;
}

export type ThreatType =
  | 'brute_force_pattern_detected'
  | 'brute_force_attack'
  | 'brute_force_critical'
  | 'tor_network_access'
  | 'credential_stuffing'
  | '2fa_bypass_attempt'
  | '2fa_backup_code_brute_force'
  | '2fa_recovery_abuse'
  | 'password_reset_abuse'
  | 'session_hijacking_detected'
  | 'ip_rotation'
  | 'account_enumeration'
  | 'rate_limit_exceeded'
  | 'unauthorized_access_attempt'
  | 'geolocation_anomaly'
  | 'impossible_travel'
  | 'bot_detected'
  | 'password_spray_attack'
  | 'unusual_access_time'
  | 'concurrent_session_anomaly'
  | 'account_takeover_indicator'
  | 'vpn_proxy_detected'
  | 'device_fingerprint_mismatch';

export interface ThreatEvent {
  type: ThreatType;
  riskScore: number;
  reason: string;
  autoActionTaken: string;
  details?: Record<string, any>;
}
