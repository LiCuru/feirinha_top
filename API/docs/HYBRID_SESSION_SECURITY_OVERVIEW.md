# Hybrid Session Security Overview

Adaptive IP Binding + Device Fingerprinting (Big Picture)

Date: 2026-01-02
Status: ✅ Implemented, Tested
Scope: Backend (API), Database (Prisma/PostgreSQL), Frontend integration

---

## Executive Summary

The system implements a hybrid session validation strategy that combines Adaptive IP Binding and Device Fingerprinting to deliver strong security with excellent user experience:
- Mobile devices: Primary validation via device fingerprint; IP changes are expected and auto-adapted.
- Desktop/Tablet: Primary validation via IP binding; fingerprint changes are monitored as signals.
- Trusted devices: Bypass validation checks for known sessions.
- Risk scoring and anomaly detection: Block high-risk scenarios (e.g., stolen token used from different country/device), allow and flag medium risk.

This defense-in-depth design prevents session hijacking while minimizing friction for legitimate users, especially on mobile networks.

---

## Architecture Overview

Layers and responsibilities:
1) Database (PostgreSQL via Prisma)
- Persist core session data and adaptive security fields.
- Store device and IP history in SessaoDetail for auditing.

2) Service Layer (`src/services/sessionServiceSecure.ts`)
- Generate device fingerprints and detect device type.
- Apply hybrid validation rules per device type.
- Compute anomaly/risk scores and enforce actions.
- Maintain adaptive IP updates and counters.

3) API Endpoints (`src/controllers/auth.controllers.ts`)
- Trust device, session security info, revoke sessions.
- Expose masked IP and status to clients.

4) Frontend Integration
- Calls trust-device and security-info.
- Handles reauth flows when high-risk is detected.

Data Flow (simplified):
- Login → Create session with token hash, IP, fingerprint, device type.
- Subsequent requests → Validate session with hybrid rules → Update adaptive fields → Flag/log/block based on risk.

---

## Database Schema (Prisma Models)

Sessao (core session):
- id: cuid()
- usuario_id: Int
- token: String (Argon2id-hashed token stored separately; verification is timing-safe)
- expires_at, created_at, last_used_at
- Adaptive IP binding fields:
  - ip_address: String? (VarChar(45))
  - ip_change_count: Int @default(0)
  - last_ip_change_at: DateTime?
  - trusted_device: Boolean @default(false)
- Device fingerprinting fields:
  - device_fingerprint: String? (VarChar(64), SHA256 of device characteristics)
  - device_type: String? (VarChar(20): 'mobile' | 'tablet' | 'desktop')
- Indexes:
  - [ip_address], [usuario_id, trusted_device], [usuario_id, ip_change_count], [device_fingerprint]

SessaoDetail (audit trail):
- ip_address, ip_address_hash (Argon2id), geo fields (country/region/city)
- device_type, browser_family, operating_system
- login_time, logout_time, last_activity_time, session_duration_seconds
- Indexes on ip_address_hash, ip_address

References: `API/prisma/schema.prisma`, `API/banco_de_dados/criacao_das_tabelas.sql`

---

## Service Logic (Hybrid Validation)

File: `API/src/services/sessionServiceSecure.ts`

Key functions:
- generateDeviceFingerprint(userAgent, device, os, browser, …): Builds a SHA256 hash from multiple device characteristics for stability and privacy.
- detectDeviceType(userAgent): Classifies into mobile/tablet/desktop.
- createSession(userId, deviceInfo):
  - Stores token hash, ip_address, device_fingerprint, device_type, counters.
  - Writes hashed IP and device info to SessaoDetail.
- validateSession(token, currentIP, currentUA): Hybrid enforcement
  - Trusted device? Immediately allow.
  - Compute currentFingerprint from UA and characteristics.
  - Mobile strategy:
    - If fingerprint mismatch → High risk → requiresReauth.
    - If IP differs → Update ip_address silently (normal).
  - Desktop/Tablet strategy:
    - If IP differs → Compute anomalyScore; >70 block; 40–70 allow+flag; update IP adaptively.
    - If fingerprint differs → Mark suspicious (informational).
  - Legacy fallback: Compare with latest SessaoDetail for backward compatibility signals.

Anomaly detection inputs:
- IP changes frequency (ip_change_count, last_ip_change_at)
- Device type vs behavior
- Geo differences (country/region)
- Dormancy intervals
- Fingerprint variations

Actions by risk:
- Low risk (<20): allow
- Medium risk (20–40): allow + flag/log
- High risk (>70): block + requiresReauth

---

## Validation Strategies by Device Type

Mobile
- Primary: fingerprint match
- IP changes: expected; auto-adapted
- Result: Stable UX during WiFi ↔ 4G/5G transitions

Desktop/Tablet
- Primary: IP consistency
- Fingerprint changes: monitored, increase suspicion
- Result: Strong location-based protection

Trusted Device Mode
- Skip IP/fingerprint checks
- Useful for known, stable environments

---

## API Surface (Selected)

- POST `/auth/trust-device` → Mark current session as trusted
- GET `/auth/security-info` → List sessions with masked IPs, flags, current marker
- DELETE `/auth/sessions/{id}` → Revoke a specific session

Frontend guidance:
- On 401 with `{ requiresReauth: true }` → redirect to login
- Provide UA/device hints for stable fingerprints

References: `API/docs/ADAPTIVE_IP_BINDING_ENDPOINTS.md`, `API/docs/ADAPTIVE_IP_BINDING_QUICK_REFERENCE.md`

---

## Privacy & Security Considerations

- Fingerprints are SHA256 hashes; raw characteristics not stored in session tables.
- IPs are hashed in SessaoDetail; masked in API responses.
- Argon2id used for token storage and IP hashing (where applicable).
- Defense in depth: independent signals (IP, device, geo, timing) reduce spoofing risk.

---

## Threat Model Coverage

Attacker steals token on mobile, uses different phone
- Fingerprint mismatch → blocked

Attacker steals desktop token, uses from same network
- IP same, fingerprint differs → suspicious flagged

Attacker uses token from new country/IP
- IP/geo mismatch → high anomaly score → blocked/re-auth

Legitimate mobile commuting
- Fingerprint stable, IP changes normal → allowed

---

## Migration & Rollout

- Prisma migration adds `device_fingerprint` and `device_type` to Sessao; indexes created.
- Adaptive IP binding fields present since 2025-11-15; fingerprint fields added 2025-12-06.
- Backfill not required; fields are nullable and set on next validation.
- Rollout steps:
  1) Run Prisma migration
  2) Deploy service changes
  3) Monitor anomaly logs and adjust thresholds if needed

---

## Monitoring & Observability

- Logs: IP change events, fingerprint mismatches, reauth triggers
- Metrics: ip_change_count, high-risk blocks, trusted device usage
- Dashboards: track country changes and device-type distributions

---

## Testing Summary

- `API/tests/adaptiveIPBinding.test.ts`: 30/30 passing
- `API/tests/hybridDeviceFingerprinting.test.ts`: covers mobile vs desktop flows
- CI integrates these suites; see `API/docs/ADAPTIVE_IP_BINDING_TESTS.md`, `API/docs/TEST_UPDATES_HYBRID_FINGERPRINTING.md`

---

## Design Principles

- User-first security: minimize false positives, especially mobile
- Adaptive behavior: learn and update session context safely
- Separation of concerns: audit trail in SessaoDetail, runtime state in Sessao
- Privacy by design: hash sensitive attributes; mask outputs

---

## References

- Adaptive IP Binding: `API/docs/ADAPTIVE_IP_BINDING_*`, `API/docs/IP_BINDING_ANALYSIS.md`
- Hybrid Fingerprinting: `API/docs/HYBRID_DEVICE_FINGERPRINTING_IMPLEMENTATION.md`, `API/docs/ENHANCED_DEVICE_FINGERPRINTING.md`
- Implementation summary: `API/docs/COMPLETE_IMPLEMENTATION_SUMMARY.md`

---

## Quick Start (Big Picture)

- Mobile: rely on fingerprints; let IP move
- Desktop: rely on IP; watch fingerprints
- Always: trust known devices when appropriate; block high-risk anomalies

That’s the system: hybrid validation for strong security with excellent UX.