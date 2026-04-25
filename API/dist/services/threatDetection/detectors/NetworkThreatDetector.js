"use strict";
/**
 * Network Threat Detector
 *
 * Detects threats based on network characteristics:
 * - Tor network access
 * - VPN/Proxy usage
 * - Known malicious IP ranges
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NetworkThreatDetector = void 0;
// Known Tor exit node IP ranges (simplified - in production use a real API or database)
const TOR_EXIT_NODES = [
    '176.10.99.',
    '185.220.100.',
    '185.220.101.',
    '185.220.102.',
    '45.61.185.',
    '185.100.87.',
    '199.249.230.',
];
// Known VPN/Proxy providers (simplified - in production use IP intelligence API)
const VPN_PROXY_RANGES = [
    '104.16.',
    '172.67.',
    '104.21.',
    '45.8.106.',
    '45.8.107.',
];
// Known malicious/scanner IPs
const MALICIOUS_IP_RANGES = [
    '45.33.32.',
    '192.241.',
    '134.122.',
    '167.99.',
];
class NetworkThreatDetector {
    /**
     * Detect network-based threats
     */
    static async detect(context) {
        if (!context.ipAddress) {
            return { threatDetected: false, riskScore: 0 };
        }
        // Check for Tor network
        const torDetection = this.detectTor(context.ipAddress);
        if (torDetection.detected) {
            return {
                threatDetected: true,
                reason: 'tor_network_access',
                riskScore: 7,
                recommendedAction: 'additional_verification_required',
                details: torDetection,
            };
        }
        // Check for VPN/Proxy
        const vpnDetection = this.detectVPNProxy(context.ipAddress);
        if (vpnDetection.detected) {
            return {
                threatDetected: true,
                reason: 'vpn_proxy_detected',
                riskScore: 5,
                recommendedAction: 'additional_verification_required',
                details: vpnDetection,
            };
        }
        // Check for known malicious IPs
        const maliciousDetection = this.detectMaliciousIP(context.ipAddress);
        if (maliciousDetection.detected) {
            return {
                threatDetected: true,
                reason: 'brute_force_attack',
                riskScore: 9,
                recommendedAction: 'temporary_ip_block',
                details: maliciousDetection,
            };
        }
        return { threatDetected: false, riskScore: 0 };
    }
    /**
     * Detect Tor exit nodes
     */
    static detectTor(ipAddress) {
        for (const range of TOR_EXIT_NODES) {
            if (ipAddress.startsWith(range)) {
                return { detected: true, type: 'tor_exit_node' };
            }
        }
        return { detected: false };
    }
    /**
     * Detect VPN/Proxy providers
     */
    static detectVPNProxy(ipAddress) {
        for (const range of VPN_PROXY_RANGES) {
            if (ipAddress.startsWith(range)) {
                return { detected: true, type: 'vpn_or_proxy' };
            }
        }
        return { detected: false };
    }
    /**
     * Detect known malicious IP addresses
     */
    static detectMaliciousIP(ipAddress) {
        for (const range of MALICIOUS_IP_RANGES) {
            if (ipAddress.startsWith(range)) {
                return { detected: true, type: 'known_malicious_ip' };
            }
        }
        return { detected: false };
    }
}
exports.NetworkThreatDetector = NetworkThreatDetector;
//# sourceMappingURL=NetworkThreatDetector.js.map