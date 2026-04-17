/**
 * Collects device information for security and session tracking.
 * The server recomputes the fingerprint hash from these raw fields,
 * so no hashing is needed here.
 */

export interface DeviceInfo {
  fingerprint_hash: string; // kept for backwards compat — computed with djb2, server ignores it
  MAC_address?: string;
  user_agent: string;
  device_type: string;
  screen_resolution: string;
  screen_color_depth: number;
  pixel_ratio: number;
}

/**
 * Collects stable device fields from browser APIs.
 * Uses a simple synchronous hash so this works on non-secure origins
 * (LAN IPs accessed over HTTP) where crypto.subtle is unavailable.
 * 
 * NOTE: We normalize pixelRatio to 1 and use screen dimensions (not window)
 * to ensure the fingerprint remains stable across browser zoom and window resizes.
 */
export function collectDeviceInfo(): DeviceInfo {
  const userAgent = navigator.userAgent;
  const deviceType = getDeviceType();
  const screenResolution = getScreenResolution();
  const screenColorDepth = window.screen.colorDepth;
  // Always use pixelRatio = 1 to prevent fingerprint mismatch on browser zoom
  const pixelRatio = 1;

  const fingerprintString = [userAgent, deviceType, screenResolution, screenColorDepth, pixelRatio].join('|');

  return {
    fingerprint_hash: djb2(fingerprintString),
    user_agent: userAgent,
    device_type: deviceType,
    screen_resolution: screenResolution,
    screen_color_depth: screenColorDepth,
    pixel_ratio: pixelRatio,
  };
}

function getDeviceType(): string {
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) return 'tablet';
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) return 'mobile';
  return 'desktop';
}

function getScreenResolution(): string {
  return `${window.screen.width}x${window.screen.height}`;
}

/** Simple non-cryptographic hash — only used as a client-side cache key. */
function djb2(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    hash |= 0; // keep 32-bit
  }
  return (hash >>> 0).toString(16);
}
