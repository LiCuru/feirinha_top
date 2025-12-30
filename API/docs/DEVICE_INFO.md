# Device Info Utility

## Overview
The `deviceInfo.ts` utility provides a centralized function to extract device and browser information from HTTP requests. This is useful for session management, login tracking, and security monitoring.

## Location
`/src/utils/deviceInfo.ts`

## Usage

### Basic Usage

```typescript
import { getDeviceInfo } from '../utils/deviceInfo';

// In your controller or service
const deviceInfo = getDeviceInfo(req);
console.log(deviceInfo);
// Output:
// {
//   deviceType: 'mobile',
//   devicePlatform: 'Android',
//   browserName: 'Chrome',
//   deviceName: 'Samsung SM-G991B'
// }
```

### Example: Session Creation

```typescript
import { SessionService } from '../services/sessionService';
import { getDeviceInfo } from '../utils/deviceInfo';

export const loginUsuario = async (req: Request, res: Response) => {
    // ... authentication logic ...
    
    // Create session with device info
    const deviceInfo = getDeviceInfo(req);
    const sessionToken = await SessionService.createSession(user.id, deviceInfo);
    
    res.json({ sessionToken });
};
```

### Example: Login Attempt Tracking

```typescript
import { getDeviceInfo } from '../utils/deviceInfo';

export const trackLoginAttempt = async (req: Request, userId: number, success: boolean) => {
    const deviceInfo = getDeviceInfo(req);
    
    await prisma.login_attempt.create({
        data: {
            usuario_id: userId,
            success: success,
            device_type: deviceInfo.deviceType,
            device_platform: deviceInfo.devicePlatform,
            browser_name: deviceInfo.browserName,
            device_name: deviceInfo.deviceName,
            // ... other fields
        }
    });
};
```

## Return Type

```typescript
interface DeviceInfo {
    deviceType?: string;      // 'mobile', 'tablet', or 'desktop'
    devicePlatform?: string;  // 'Android', 'iOS', 'Windows', 'macOS', 'Linux', or 'Unknown'
    browserName?: string;     // 'Chrome', 'Firefox', 'Safari', 'Edge', 'Opera', etc.
    browserFamily?: string;   // 'Chromium', 'Gecko', 'WebKit', 'Trident', 'Presto', or 'Unknown'
    deviceName?: string;      // Device model/name extracted from user agent
}
```

## Detected Information

### Device Type
- **mobile**: Smartphones
- **tablet**: Tablets and iPads
- **desktop**: Desktop computers and laptops

### Device Platform
- **Android**: Android devices
- **iOS**: iPhones, iPads, iPods
- **Windows**: Windows PCs
- **macOS**: Mac computers
- **Linux**: Linux systems
- **Unknown**: Unrecognized platforms

### Browser Name
- **Chrome**: Google Chrome
- **Firefox**: Mozilla Firefox
- **Safari**: Apple Safari
- **Edge**: Microsoft Edge
- **Opera**: Opera browser
- **Internet Explorer**: IE/Trident
- **Unknown**: Unrecognized browsers

### Browser Family
Browser families group browsers by their underlying rendering engine:
- **Chromium**: Chrome, Edge (modern), Opera (modern), Brave, Vivaldi, and other Chromium-based browsers
- **Gecko**: Firefox and Firefox-based browsers
- **WebKit**: Safari and WebKit-based browsers
- **Trident**: Internet Explorer
- **Presto**: Old Opera versions (pre-2013)
- **Unknown**: Unrecognized browser engine

### Device Name
Attempts to extract the specific device model from the User-Agent string:
- iPhone models (e.g., "iPhone 14")
- iPad models
- Android device models (e.g., "Samsung SM-G991B")
- Falls back to "Unknown Device" if unable to parse

## Implementation Details

The function uses the `User-Agent` header from the HTTP request to parse device information. It includes helper functions for:
- `getDeviceType()`: Determines if the device is mobile, tablet, or desktop
- `getDevicePlatform()`: Identifies the operating system
- `getBrowserName()`: Identifies the specific browser being used
- `getBrowserFamily()`: Identifies the browser rendering engine family (Chromium, Gecko, WebKit, etc.)
- `getDeviceName()`: Extracts the specific device model/name

## Notes

- All fields are optional and may return `undefined` or "Unknown" if the information cannot be determined
- The function is designed to be defensive and won't throw errors on malformed User-Agent strings
- Device detection is based on common patterns in User-Agent strings and may not be 100% accurate for all devices

## Related Tables

This utility is used to populate device information in:
- `sessao` table: Tracks device info for active sessions
- `login_attempt` table: Records device info for login attempts
