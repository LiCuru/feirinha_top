/**
 * Collects device information for security and session tracking
 * Matches device_detail table schema in database exactly
 */

export interface DeviceInfo {
  fingerprint_hash: string;
  MAC_address?: string;
  user_agent: string;
  device_type: string;
  screen_resolution: string;
  screen_color_depth: number;
  pixel_ratio: number;
}

/**
 * Collects device information from browser APIs
 */
export async function collectDeviceInfo(): Promise<DeviceInfo> {
  const userAgent = navigator.userAgent;
  const deviceType = getDeviceType();
  const screenResolution = getScreenResolution();
  const screenColorDepth = window.screen.colorDepth;
  const pixelRatio = window.devicePixelRatio || 1;

  const fingerprintString = [
    userAgent,
    deviceType,
    screenResolution,
    screenColorDepth.toString(),
    pixelRatio.toString(),
  ].join('|');

  const fingerprintHash = await hashString(fingerprintString);

  return {
    fingerprint_hash: fingerprintHash,
    user_agent: userAgent,
    device_type: deviceType,
    screen_resolution: screenResolution,
    screen_color_depth: screenColorDepth,
    pixel_ratio: pixelRatio,
  };
}

function getDeviceType(): string {
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function getScreenResolution(): string {
  return `${window.screen.width}x${window.screen.height}`;
}


async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
