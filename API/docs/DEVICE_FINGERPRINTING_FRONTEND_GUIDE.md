# Device Fingerprinting - Frontend Implementation Guide

## Overview

The session service now requires detailed device information for enhanced security through device fingerprinting. This guide explains what data needs to be collected from the frontend and sent during authentication.

## Required Device Information

### Critical Fields (Required for Security)

```typescript
interface DeviceInfo {
  // Network
  ip?: string;                    // Server can extract from request, but client can provide
  
  // User Agent
  userAgent: string;              // navigator.userAgent (REQUIRED)
  
  // Device Type (auto-detected from UA if not provided)
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  
  // Screen Information
  screenResolution?: string;      // e.g., "1920x1080"
  screenColorDepth?: number;      // e.g., 24
  pixelRatio?: number;            // window.devicePixelRatio
  
  // Locale
  timezone?: string;              // Intl.DateTimeFormat().resolvedOptions().timeZone
  language?: string;              // navigator.language
  
  // Browser Details
  browser?: string;               // e.g., "Chrome", "Firefox", "Safari"
  browserVersion?: string;        // e.g., "120.0.0"
  
  // Operating System
  os?: string;                    // e.g., "Windows", "macOS", "iOS", "Android"
  osVersion?: string;             // e.g., "10.15.7"
  
  // Hardware (if available)
  deviceVendor?: string;          // e.g., "Apple", "Samsung"
  deviceModel?: string;           // e.g., "iPhone 14", "Galaxy S23"
  platform?: string;              // navigator.platform
  
  // MAC Address (Native Apps Only)
  macAddress?: string;            // Only available in native apps, not browsers
}
```

## JavaScript Implementation

### Basic Device Info Collection

```javascript
// Helper function to detect browser
function detectBrowser() {
  const ua = navigator.userAgent;
  
  if (ua.includes('Chrome') && !ua.includes('Edg')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari') && !ua.includes('Chrome')) return 'Safari';
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('Opera') || ua.includes('OPR')) return 'Opera';
  
  return 'Unknown';
}

// Helper function to detect browser version
function detectBrowserVersion() {
  const ua = navigator.userAgent;
  const browser = detectBrowser();
  
  let match;
  switch (browser) {
    case 'Chrome':
      match = ua.match(/Chrome\/(\d+\.\d+\.\d+)/);
      break;
    case 'Firefox':
      match = ua.match(/Firefox\/(\d+\.\d+)/);
      break;
    case 'Safari':
      match = ua.match(/Version\/(\d+\.\d+)/);
      break;
    case 'Edge':
      match = ua.match(/Edg\/(\d+\.\d+\.\d+)/);
      break;
    default:
      return 'Unknown';
  }
  
  return match ? match[1] : 'Unknown';
}

// Helper function to detect OS
function detectOS() {
  const ua = navigator.userAgent;
  
  if (ua.includes('Windows NT 10.0')) return 'Windows';
  if (ua.includes('Windows NT 6.3')) return 'Windows';
  if (ua.includes('Windows')) return 'Windows';
  if (ua.includes('Mac OS X')) return 'macOS';
  if (ua.includes('iPhone')) return 'iOS';
  if (ua.includes('iPad')) return 'iOS';
  if (ua.includes('Android')) return 'Android';
  if (ua.includes('Linux')) return 'Linux';
  
  return 'Unknown';
}

// Helper function to detect OS version
function detectOSVersion() {
  const ua = navigator.userAgent;
  
  let match;
  if (ua.includes('Windows NT')) {
    match = ua.match(/Windows NT (\d+\.\d+)/);
    return match ? match[1] : 'Unknown';
  }
  if (ua.includes('Mac OS X')) {
    match = ua.match(/Mac OS X (\d+[._]\d+[._]\d+)/);
    return match ? match[1].replace(/_/g, '.') : 'Unknown';
  }
  if (ua.includes('iPhone OS') || ua.includes('CPU OS')) {
    match = ua.match(/OS (\d+[._]\d+)/);
    return match ? match[1].replace(/_/g, '.') : 'Unknown';
  }
  if (ua.includes('Android')) {
    match = ua.match(/Android (\d+\.\d+)/);
    return match ? match[1] : 'Unknown';
  }
  
  return 'Unknown';
}

// Main function to collect device info
function collectDeviceInfo() {
  return {
    userAgent: navigator.userAgent,
    deviceType: /Mobile|Android|iPhone|iPod/.test(navigator.userAgent) ? 'mobile' :
                /iPad|Tablet/.test(navigator.userAgent) ? 'tablet' : 'desktop',
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    screenColorDepth: window.screen.colorDepth,
    pixelRatio: window.devicePixelRatio,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    language: navigator.language,
    browser: detectBrowser(),
    browserVersion: detectBrowserVersion(),
    os: detectOS(),
    osVersion: detectOSVersion(),
    platform: navigator.platform,
    deviceVendor: navigator.vendor || 'Unknown',
    deviceModel: 'Unknown' // Can't detect from browser
  };
}

// Example usage in login
async function login(email, password) {
  const deviceInfo = collectDeviceInfo();
  
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email,
      password,
      deviceInfo
    })
  });
  
  return response.json();
}
```

### React Hook Example

```typescript
import { useEffect, useState } from 'react';

interface DeviceInfo {
  userAgent: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  screenResolution: string;
  screenColorDepth: number;
  pixelRatio: number;
  timezone: string;
  language: string;
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  platform: string;
  deviceVendor: string;
  deviceModel: string;
}

export function useDeviceInfo(): DeviceInfo | null {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  useEffect(() => {
    // Helper functions (same as above)
    const detectBrowser = () => {
      const ua = navigator.userAgent;
      if (ua.includes('Chrome') && !ua.includes('Edg')) return 'Chrome';
      if (ua.includes('Firefox')) return 'Firefox';
      if (ua.includes('Safari') && !ua.includes('Chrome')) return 'Safari';
      if (ua.includes('Edg')) return 'Edge';
      return 'Unknown';
    };

    const detectBrowserVersion = () => {
      const ua = navigator.userAgent;
      const browser = detectBrowser();
      let match;
      switch (browser) {
        case 'Chrome':
          match = ua.match(/Chrome\/(\d+\.\d+\.\d+)/);
          break;
        case 'Firefox':
          match = ua.match(/Firefox\/(\d+\.\d+)/);
          break;
        case 'Safari':
          match = ua.match(/Version\/(\d+\.\d+)/);
          break;
        case 'Edge':
          match = ua.match(/Edg\/(\d+\.\d+\.\d+)/);
          break;
        default:
          return 'Unknown';
      }
      return match ? match[1] : 'Unknown';
    };

    const detectOS = () => {
      const ua = navigator.userAgent;
      if (ua.includes('Windows')) return 'Windows';
      if (ua.includes('Mac OS X')) return 'macOS';
      if (ua.includes('iPhone') || ua.includes('iPad')) return 'iOS';
      if (ua.includes('Android')) return 'Android';
      if (ua.includes('Linux')) return 'Linux';
      return 'Unknown';
    };

    const detectOSVersion = () => {
      const ua = navigator.userAgent;
      let match;
      if (ua.includes('Windows NT')) {
        match = ua.match(/Windows NT (\d+\.\d+)/);
        return match ? match[1] : 'Unknown';
      }
      if (ua.includes('Mac OS X')) {
        match = ua.match(/Mac OS X (\d+[._]\d+[._]\d+)/);
        return match ? match[1].replace(/_/g, '.') : 'Unknown';
      }
      if (ua.includes('iPhone OS') || ua.includes('CPU OS')) {
        match = ua.match(/OS (\d+[._]\d+)/);
        return match ? match[1].replace(/_/g, '.') : 'Unknown';
      }
      if (ua.includes('Android')) {
        match = ua.match(/Android (\d+\.\d+)/);
        return match ? match[1] : 'Unknown';
      }
      return 'Unknown';
    };

    setDeviceInfo({
      userAgent: navigator.userAgent,
      deviceType: /Mobile|Android|iPhone|iPod/.test(navigator.userAgent) ? 'mobile' :
                  /iPad|Tablet/.test(navigator.userAgent) ? 'tablet' : 'desktop',
      screenResolution: `${window.screen.width}x${window.screen.height}`,
      screenColorDepth: window.screen.colorDepth,
      pixelRatio: window.devicePixelRatio,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      language: navigator.language,
      browser: detectBrowser(),
      browserVersion: detectBrowserVersion(),
      os: detectOS(),
      osVersion: detectOSVersion(),
      platform: navigator.platform,
      deviceVendor: navigator.vendor || 'Unknown',
      deviceModel: 'Unknown'
    });
  }, []);

  return deviceInfo;
}

// Usage in login component
function LoginForm() {
  const deviceInfo = useDeviceInfo();

  const handleLogin = async (email: string, password: string) => {
    if (!deviceInfo) {
      console.error('Device info not ready');
      return;
    }

    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        password,
        deviceInfo
      })
    });

    return response.json();
  };

  // ... rest of component
}
```

## API Endpoints That Need Device Info

### Required Endpoints
- `POST /api/auth/login` - Login
- `POST /api/auth/register` - Registration
- `POST /api/auth/refresh` - Token refresh

### Example Request

```json
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "deviceInfo": {
    "userAgent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)...",
    "deviceType": "desktop",
    "screenResolution": "1920x1080",
    "screenColorDepth": 24,
    "pixelRatio": 2,
    "timezone": "America/Sao_Paulo",
    "language": "pt-BR",
    "browser": "Chrome",
    "browserVersion": "120.0.0",
    "os": "macOS",
    "osVersion": "10.15.7",
    "platform": "MacIntel",
    "deviceVendor": "Apple Computer, Inc.",
    "deviceModel": "Unknown"
  }
}
```

## Security Benefits

### Device Fingerprinting
The system generates a SHA256 hash from device characteristics to uniquely identify devices:
- Detects if someone tries to use your session token from a different device
- Hybrid approach:
  - **Mobile**: IP changes are allowed (normal behavior), but device must match
  - **Desktop/Tablet**: IP changes trigger risk assessment

### Device Tracking
All device information is stored in the `device_detail` table for:
- Security audit trails
- Suspicious activity detection
- User session management (users can see all logged-in devices)

## Privacy Considerations

- All collected data is used solely for security purposes
- No tracking across websites
- Users can view and revoke device sessions from their account settings
- Data is deleted when sessions expire (30 days)

## Testing

Test with different scenarios:
1. **Normal login**: All fields provided
2. **Mobile login**: Test IP changes
3. **Desktop login**: Test fingerprint consistency
4. **Missing fields**: Only userAgent provided (minimum requirement)

## Notes

- `userAgent` is the only truly required field
- More fields = better security and fraud detection
- MAC address is only available in native mobile apps (not web browsers)
- IP address can be extracted server-side if not provided by client
