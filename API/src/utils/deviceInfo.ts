import { Request } from 'express';

export interface DeviceInfo {
    deviceType?: string;
    devicePlatform?: string;
    browserName?: string;
    browserFamily?: string;
    deviceName?: string;
}

/**
 * Extracts device information from the request headers
 * @param req - Express Request object
 * @returns DeviceInfo object containing device type, platform, browser name, and device name
 */
export function getDeviceInfo(req: Request): DeviceInfo {
    const userAgent = req.headers['user-agent'] || '';
    
    // Extract device type (mobile, tablet, desktop)
    const deviceType = getDeviceType(userAgent);
    
    // Extract device platform (iOS, Android, Windows, macOS, Linux)
    const devicePlatform = getDevicePlatform(userAgent);
    
    // Extract browser name (Chrome, Firefox, Safari, Edge, etc.)
    const browserName = getBrowserName(userAgent);
    
    // Extract browser family (Chromium, Gecko, WebKit, etc.)
    const browserFamily = getBrowserFamily(userAgent);
    
    // Extract device name/model
    const deviceName = getDeviceName(userAgent);
    
    return {
        deviceType,
        devicePlatform,
        browserName,
        browserFamily,
        deviceName
    };
}

/**
 * Determines the device type from user agent
 */
function getDeviceType(userAgent: string): string {
    if (/mobile/i.test(userAgent)) {
        return 'mobile';
    }
    if (/tablet|ipad/i.test(userAgent)) {
        return 'tablet';
    }
    return 'desktop';
}

/**
 * Determines the device platform from user agent
 */
function getDevicePlatform(userAgent: string): string {
    if (/android/i.test(userAgent)) {
        return 'Android';
    }
    if (/iPad|iPhone|iPod/.test(userAgent)) {
        return 'iOS';
    }
    if (/Win/i.test(userAgent)) {
        return 'Windows';
    }
    if (/Mac/i.test(userAgent)) {
        return 'macOS';
    }
    if (/Linux/i.test(userAgent)) {
        return 'Linux';
    }
    return 'Unknown';
}

/**
 * Determines the browser name from user agent
 */
function getBrowserName(userAgent: string): string {
    if (/Edg/i.test(userAgent)) {
        return 'Edge';
    }
    if (/Chrome/i.test(userAgent) && !/Edg/i.test(userAgent)) {
        return 'Chrome';
    }
    if (/Safari/i.test(userAgent) && !/Chrome/i.test(userAgent)) {
        return 'Safari';
    }
    if (/Firefox/i.test(userAgent)) {
        return 'Firefox';
    }
    if (/Opera|OPR/i.test(userAgent)) {
        return 'Opera';
    }
    if (/MSIE|Trident/i.test(userAgent)) {
        return 'Internet Explorer';
    }
    return 'Unknown';
}

/**
 * Determines the browser family (rendering engine family) from user agent
 * Browser families group browsers by their underlying technology
 * @param userAgent - The user agent string
 * @returns Browser family name (Chromium, Gecko, WebKit, Trident, Presto, or Unknown)
 */
export function getBrowserFamily(userAgent: string): string {
    // Chromium-based browsers (Chrome, Edge, Opera, Brave, Vivaldi, etc.)
    if (/Chrome|Chromium|Edg|OPR|Brave|Vivaldi/i.test(userAgent)) {
        return 'Chromium';
    }
    
    // Gecko-based browsers (Firefox and derivatives)
    if (/Firefox|Gecko/i.test(userAgent) && !/like Gecko/i.test(userAgent)) {
        return 'Gecko';
    }
    
    // WebKit-based browsers (Safari and older mobile browsers)
    if (/Safari|AppleWebKit/i.test(userAgent) && !/Chrome|Chromium/i.test(userAgent)) {
        return 'WebKit';
    }
    
    // Trident (Internet Explorer)
    if (/Trident|MSIE/i.test(userAgent)) {
        return 'Trident';
    }
    
    // Presto (old Opera versions before switching to Chromium)
    if (/Presto/i.test(userAgent)) {
        return 'Presto';
    }
    
    return 'Unknown';
}

/**
 * Extracts device name/model from user agent
 */
function getDeviceName(userAgent: string): string {
    // Try to extract iPhone model
    const iphoneMatch = userAgent.match(/iPhone\s?(\d+[,\d]*)?/i);
    if (iphoneMatch) {
        return iphoneMatch[0];
    }
    
    // Try to extract iPad model
    const ipadMatch = userAgent.match(/iPad\d*[,\d]*/i);
    if (ipadMatch) {
        return ipadMatch[0];
    }
    
    // Try to extract Android device model
    const androidMatch = userAgent.match(/Android.*;\s*([^)]+)\s*Build/i);
    if (androidMatch && androidMatch[1]) {
        return androidMatch[1].trim();
    }
    
    // Try to extract general device model
    const deviceMatch = userAgent.match(/\(([^)]+)\)/);
    if (deviceMatch && deviceMatch[1]) {
        const deviceInfo = deviceMatch[1].split(';')[0].trim();
        if (deviceInfo.length < 50) { // Avoid overly long strings
            return deviceInfo;
        }
    }
    
    return 'Unknown Device';
}
