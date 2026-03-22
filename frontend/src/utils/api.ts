/**
 * API utility for making authenticated requests with device info
 */

import { collectDeviceInfo, type DeviceInfo } from './deviceInfo';
import ENDERECO_DE_REDE_DA_API from '../environment/environment';

interface RequestOptions extends RequestInit {
  includeDeviceInfo?: boolean;
}

// Cache the device info after the first collection so every request sends
// exactly the same fingerprint that was used at login time.
let cachedDeviceInfo: DeviceInfo | null = null;
let deviceInfoPromise: Promise<DeviceInfo> | null = null;

export async function getDeviceInfo(): Promise<DeviceInfo> {
  if (cachedDeviceInfo) return cachedDeviceInfo;
  if (!deviceInfoPromise) {
    deviceInfoPromise = collectDeviceInfo().then(info => {
      cachedDeviceInfo = info;
      return info;
    });
  }
  return deviceInfoPromise;
}

/** Call this at login time to pre-warm the cache before the session is created. */
export function clearDeviceInfoCache() {
  cachedDeviceInfo = null;
  deviceInfoPromise = null;
}

/**
 * Makes an authenticated API request with device information headers
 */
export async function apiRequest(
  endpoint: string,
  options: RequestOptions = {}
): Promise<Response> {
  const token = localStorage.getItem('sessionToken');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Send the cached device fingerprint as the x-device-info JSON header that
  // sessionAuth uses for fingerprint verification.
  if (options.includeDeviceInfo !== false) {
    try {
      const deviceInfo = await getDeviceInfo();
      headers['x-device-info'] = JSON.stringify({
        user_agent:         deviceInfo.user_agent,
        device_type:        deviceInfo.device_type,
        screen_resolution:  deviceInfo.screen_resolution,
        screen_color_depth: deviceInfo.screen_color_depth,
        pixel_ratio:        deviceInfo.pixel_ratio,
      });
    } catch {
      // Non-fatal: session auth falls back to UA-only fingerprint
    }
  }

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${ENDERECO_DE_REDE_DA_API}${endpoint}`;

  return fetch(url, {
    ...options,
    headers,
  });
}

/**
 * Convenience methods for common HTTP verbs
 */
export const api = {
  get: (endpoint: string, options?: RequestOptions) =>
    apiRequest(endpoint, { ...options, method: 'GET' }),
  
  post: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  put: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  patch: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  delete: (endpoint: string, options?: RequestOptions) =>
    apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
