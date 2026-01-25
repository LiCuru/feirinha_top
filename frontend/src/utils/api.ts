/**
 * API utility for making authenticated requests with device info
 */

import { collectDeviceInfo } from './deviceInfo';
import ENDERECO_DE_REDE_DA_API from '../environment/environment';

interface RequestOptions extends RequestInit {
  includeDeviceInfo?: boolean;
}

/**
 * Makes an authenticated API request with device information headers
 */
export async function apiRequest(
  endpoint: string,
  options: RequestOptions = {}
): Promise<Response> {
  const token = localStorage.getItem('sessionToken');
  const deviceInfo = collectDeviceInfo();
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  // Add auth token if available
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Add device info as custom headers (optional, for additional verification)
  if (options.includeDeviceInfo !== false) {
    headers['X-Screen-Resolution'] = deviceInfo.screen_resolution || '';
    headers['X-Timezone'] = deviceInfo.timezone || '';
    headers['X-Device-Type'] = deviceInfo.device_type || '';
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
