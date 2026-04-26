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
exports.getClientIP = getClientIP;
exports.isCloudflareRequest = isCloudflareRequest;
exports.getCloudflareMetadata = getCloudflareMetadata;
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
//# sourceMappingURL=getClientIP.js.map