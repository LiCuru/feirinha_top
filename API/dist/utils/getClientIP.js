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
    // 1. Cloudflare provides the real IP in CF-Connecting-IP
    const cfConnectingIP = req.headers['cf-connecting-ip'];
    if (cfConnectingIP && typeof cfConnectingIP === 'string') {
        return cfConnectingIP;
    }
    // 2. Check X-Real-IP (used by some proxies)
    const xRealIP = req.headers['x-real-ip'];
    if (xRealIP && typeof xRealIP === 'string') {
        return xRealIP;
    }
    // 3. Check X-Forwarded-For (standard proxy header)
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
    // 4. Use Express's req.ip (respects trust proxy setting)
    if (req.ip) {
        return req.ip;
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