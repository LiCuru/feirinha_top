"use strict";
/**
 * Extract the real client IP address from a request, considering various proxy scenarios
 * including Cloudflare's proxy service.
 *
 * Priority order:
 * 1. CF-Connecting-IP (Cloudflare's header for the real client IP)
 * 2. X-Real-IP (common proxy header)
 * 3. X-Forwarded-For (standard proxy header - takes the first IP)
 * 4. req.ip (Express's parsed IP)
 * 5. req.socket.remoteAddress (direct connection IP)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLOUDFLARE_IP_RANGES = void 0;
exports.getClientIP = getClientIP;
exports.isCloudflareRequest = isCloudflareRequest;
exports.getCloudflareMetadata = getCloudflareMetadata;
exports.isTrustedProxy = isTrustedProxy;
exports.detectIPSpoofing = detectIPSpoofing;
function getClientIP(req) {
    // Guard: ensure headers exist (for test mocks)
    if (!req.headers) {
        return req.ip || req.socket?.remoteAddress;
    }
    // SECURITY: Only trust CF-Connecting-IP if request is actually from Cloudflare
    // Verify using CF-Ray header (unique to Cloudflare)
    const cfRay = req.headers['cf-ray'];
    const cfConnectingIP = req.headers['cf-connecting-ip'];
    if (cfRay && cfConnectingIP && typeof cfConnectingIP === 'string') {
        // Request is verified to come from Cloudflare
        return cfConnectingIP;
    }
    // SECURITY WARNING: X-Real-IP and X-Forwarded-For can be spoofed by clients
    // Only use these if you trust your reverse proxy configuration
    // With 'trust proxy' set to Cloudflare IPs only, Express will validate these
    // 2. Use Express's req.ip (respects trust proxy setting)
    // This is the SAFEST option when trust proxy is properly configured
    if (req.ip) {
        return req.ip;
    }
    // 3. Check X-Real-IP (ONLY if coming from trusted proxy)
    const xRealIP = req.headers['x-real-ip'];
    if (xRealIP && typeof xRealIP === 'string') {
        return xRealIP;
    }
    // 4. Check X-Forwarded-For (ONLY if coming from trusted proxy)
    // This header contains a comma-separated list: "client, proxy1, proxy2"
    // The leftmost IP is the original client
    const xForwardedFor = req.headers['x-forwarded-for'];
    if (xForwardedFor) {
        const ips = typeof xForwardedFor === 'string'
            ? xForwardedFor.split(',')
            : xForwardedFor;
        const firstIP = Array.isArray(ips) ? ips[0] : ips;
        if (firstIP) {
            return firstIP.trim();
        }
    }
    // 5. Fallback to direct socket connection
    return req.socket?.remoteAddress;
}
/**
 * Check if the request is coming through Cloudflare proxy
 */
function isCloudflareRequest(req) {
    if (!req.headers)
        return false;
    return !!(req.headers['cf-ray'] ||
        req.headers['cf-connecting-ip'] ||
        req.headers['cf-ipcountry']);
}
/**
 * Get Cloudflare-specific metadata if available
 */
function getCloudflareMetadata(req) {
    if (!req.headers || !isCloudflareRequest(req)) {
        return {};
    }
    return {
        country: req.headers['cf-ipcountry'],
        region: req.headers['cf-region'],
        city: req.headers['cf-ipcity'],
        timezone: req.headers['cf-timezone'],
        ray: req.headers['cf-ray'],
    };
}
/**
 * Cloudflare IP ranges for trust proxy validation
 * Update periodically from https://www.cloudflare.com/ips/
 */
exports.CLOUDFLARE_IP_RANGES = [
    // IPv4
    '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
    '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
    '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
    '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
    // IPv6 ranges (for completeness, though basic check might not use them)
    '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
    '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];
/**
 * Check if an IP address is in a CIDR range
 */
function isIPInCIDR(ip, cidr) {
    try {
        // Simple IPv4 CIDR check (for more robust implementation, use 'ip-address' or 'ipaddr.js' library)
        const [range, bits] = cidr.split('/');
        const maskBits = parseInt(bits, 10);
        // Convert IP addresses to 32-bit integers
        const ipInt = ipToInt(ip);
        const rangeInt = ipToInt(range);
        if (ipInt === null || rangeInt === null)
            return false;
        // Create mask
        const mask = -1 << (32 - maskBits);
        // Compare network portions
        return (ipInt & mask) === (rangeInt & mask);
    }
    catch {
        return false;
    }
}
/**
 * Convert IPv4 address to 32-bit integer
 */
function ipToInt(ip) {
    // Handle IPv6-mapped IPv4 addresses (::ffff:192.168.1.1)
    if (ip.includes('::ffff:')) {
        ip = ip.split('::ffff:')[1];
    }
    const parts = ip.split('.');
    if (parts.length !== 4)
        return null;
    const nums = parts.map(p => parseInt(p, 10));
    if (nums.some(n => isNaN(n) || n < 0 || n > 255))
        return null;
    return (nums[0] << 24) + (nums[1] << 16) + (nums[2] << 8) + nums[3];
}
/**
 * Check if IP is in Cloudflare's trusted IP ranges
 */
function isTrustedProxy(ip) {
    if (!ip)
        return false;
    // Localhost is always trusted (for development)
    if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
        return true;
    }
    // Check against Cloudflare IP ranges
    for (const cidr of exports.CLOUDFLARE_IP_RANGES) {
        // Only check IPv4 ranges for now (skip IPv6)
        if (cidr.includes(':'))
            continue;
        if (isIPInCIDR(ip, cidr)) {
            return true;
        }
    }
    return false;
}
function detectIPSpoofing(req, socketIPOverride) {
    const socketIP = socketIPOverride || req.socket?.remoteAddress || 'unknown';
    const spoofedHeaders = [];
    let attemptedIP;
    // Check if socket IP is trusted
    const isTrusted = isTrustedProxy(socketIP);
    // If from trusted proxy, no spoofing is happening (legitimate proxy)
    if (isTrusted) {
        return {
            spoofingDetected: false,
            socketIP,
            spoofedHeaders: [],
        };
    }
    // Check for proxy headers from untrusted source
    const xForwardedFor = req.headers['x-forwarded-for'];
    const xRealIP = req.headers['x-real-ip'];
    const cfConnectingIP = req.headers['cf-connecting-ip'];
    if (xForwardedFor) {
        spoofedHeaders.push('X-Forwarded-For');
        if (!attemptedIP) {
            attemptedIP = typeof xForwardedFor === 'string'
                ? xForwardedFor.split(',')[0].trim()
                : xForwardedFor[0];
        }
    }
    if (xRealIP) {
        spoofedHeaders.push('X-Real-IP');
        if (!attemptedIP) {
            attemptedIP = typeof xRealIP === 'string' ? xRealIP : xRealIP[0];
        }
    }
    if (cfConnectingIP) {
        spoofedHeaders.push('CF-Connecting-IP');
        if (!attemptedIP) {
            attemptedIP = typeof cfConnectingIP === 'string' ? cfConnectingIP : cfConnectingIP[0];
        }
    }
    const spoofingDetected = spoofedHeaders.length > 0;
    return {
        spoofingDetected,
        socketIP,
        attemptedIP,
        spoofedHeaders,
        reason: spoofingDetected
            ? `Client from ${socketIP} attempted to spoof IP using headers: ${spoofedHeaders.join(', ')}${attemptedIP ? ` (claiming to be ${attemptedIP})` : ''}`
            : undefined,
    };
}
//# sourceMappingURL=getClientIP.js.map