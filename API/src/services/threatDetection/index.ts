/**
 * Threat Detection System
 * 
 * Comprehensive security threat detection for the application.
 * Exports all detectors and the main service.
 */

export { ThreatDetectionService } from './ThreatDetectionService';
export { AutoActionStrategy } from './AutoActionStrategy';
export * from './types';

// Individual detectors (for testing or custom use)
export { NetworkThreatDetector } from './detectors/NetworkThreatDetector';
export { BehaviorThreatDetector } from './detectors/BehaviorThreatDetector';
export { GeographicThreatDetector } from './detectors/GeographicThreatDetector';
export { AttackPatternDetector } from './detectors/AttackPatternDetector';
export { SessionThreatDetector } from './detectors/SessionThreatDetector';
