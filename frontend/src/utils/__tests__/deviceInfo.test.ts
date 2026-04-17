import { describe, it, expect, beforeEach, vi } from 'vitest';
import { collectDeviceInfo, type DeviceInfo } from '../deviceInfo';

describe('collectDeviceInfo', () => {
  // Store original values
  let originalUserAgent: string;
  let originalLanguage: string;
  let originalPlatform: string;

  beforeEach(() => {
    // Store originals
    originalUserAgent = navigator.userAgent;
    originalLanguage = navigator.language;
    originalPlatform = navigator.platform;

    // Reset screen mock with all required properties
    Object.defineProperty(window, 'screen', {
      writable: true,
      configurable: true,
      value: {
        width: 1920,
        height: 1080,
        colorDepth: 24,
      },
    });

    // Mock devicePixelRatio
    Object.defineProperty(window, 'devicePixelRatio', {
      writable: true,
      configurable: true,
      value: 1,
    });
  });

  describe('Basic Device Info Collection', () => {
    it('should collect all required device information fields', () => {
      const deviceInfo = collectDeviceInfo();

      expect(deviceInfo).toHaveProperty('fingerprint_hash');
      expect(deviceInfo).toHaveProperty('user_agent');
      expect(deviceInfo).toHaveProperty('device_type');
      expect(deviceInfo).toHaveProperty('screen_resolution');
      expect(deviceInfo).toHaveProperty('screen_color_depth');
      expect(deviceInfo).toHaveProperty('pixel_ratio');
    });

    it('should return valid user agent string', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.user_agent).toBeTruthy();
      expect(typeof deviceInfo.user_agent).toBe('string');
      expect(deviceInfo.user_agent.length).toBeGreaterThan(0);
    });

    it('should return valid screen resolution', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.screen_resolution).toMatch(/^\d+x\d+$/);
      expect(deviceInfo.screen_resolution).toBe('1920x1080');
    });

    it('should return valid screen color depth', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.screen_color_depth).toBeTruthy();
      expect(typeof deviceInfo.screen_color_depth).toBe('number');
      expect(deviceInfo.screen_color_depth).toBeGreaterThan(0);
    });

    it('should return normalized pixel ratio', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.pixel_ratio).toBe(1);
      expect(typeof deviceInfo.pixel_ratio).toBe('number');
    });

    it('should return valid fingerprint hash', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.fingerprint_hash).toBeTruthy();
      expect(typeof deviceInfo.fingerprint_hash).toBe('string');
      expect(deviceInfo.fingerprint_hash.length).toBeGreaterThan(0);
    });
  });

  describe('Fingerprint Stability', () => {
    it('should return same fingerprint regardless of browser zoom', () => {
      // Simulate different devicePixelRatio values (browser zoom changes this)
      const info1 = collectDeviceInfo();
      
      // Change devicePixelRatio (as if user zoomed)
      Object.defineProperty(window, 'devicePixelRatio', {
        writable: true,
        configurable: true,
        value: 2.0,
      });
      
      const info2 = collectDeviceInfo();
      
      // Fingerprints should match because we normalize pixelRatio to 1
      expect(info1.fingerprint_hash).toBe(info2.fingerprint_hash);
      expect(info1.pixel_ratio).toBe(1);
      expect(info2.pixel_ratio).toBe(1);
    });

    it('should include user agent in fingerprint', () => {
      const ua1 = 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0.0.0';
      const ua2 = 'Mozilla/5.0 (Macintosh) Safari/605.1.15';
      
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: ua1,
      });
      const info1 = collectDeviceInfo();
      
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: ua2,
      });
      const info2 = collectDeviceInfo();
      
      // Different user agents should produce different fingerprints
      expect(info1.fingerprint_hash).not.toBe(info2.fingerprint_hash);
    });
  });

  describe('Device Type Detection', () => {
    it('should detect desktop device', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.device_type).toBe('desktop');
    });

    it('should detect mobile device', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.device_type).toBe('mobile');
    });

    it('should detect tablet device', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.device_type).toBe('tablet');
    });

    it('should detect Android mobile', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.device_type).toBe('mobile');
    });

    it('should detect Android tablet', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Linux; Android 13; Pixel Tablet) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.device_type).toBe('tablet');
    });
  });

  describe('Screen Resolution', () => {
    it('should handle different screen sizes', () => {
      const testCases = [
        { width: 1920, height: 1080, expected: '1920x1080' },
        { width: 2560, height: 1440, expected: '2560x1440' },
        { width: 1366, height: 768, expected: '1366x768' },
        { width: 375, height: 667, expected: '375x667' }, // iPhone SE
        { width: 390, height: 844, expected: '390x844' }, // iPhone 12/13
      ];

      testCases.forEach(({ width, height, expected }) => {
        Object.defineProperty(window, 'screen', {
          writable: true,
          configurable: true,
          value: { width, height, colorDepth: 24 },
        });

        const deviceInfo = collectDeviceInfo();
        expect(deviceInfo.screen_resolution).toBe(expected);
      });
    });
  });

  describe('Data Integrity', () => {
    it('should return consistent data on multiple calls', () => {
      const info1 = collectDeviceInfo();
      const info2 = collectDeviceInfo();

      expect(info1).toEqual(info2);
    });

    it('should not return undefined or null for required fields', () => {
      const deviceInfo = collectDeviceInfo();

      expect(deviceInfo.fingerprint_hash).toBeDefined();
      expect(deviceInfo.user_agent).toBeDefined();
      expect(deviceInfo.device_type).toBeDefined();
      expect(deviceInfo.screen_resolution).toBeDefined();
      expect(deviceInfo.screen_color_depth).toBeDefined();
      expect(deviceInfo.pixel_ratio).toBeDefined();
    });

    it('should return correct types for all fields', () => {
      const deviceInfo = collectDeviceInfo();

      expect(typeof deviceInfo.fingerprint_hash).toBe('string');
      expect(typeof deviceInfo.user_agent).toBe('string');
      expect(typeof deviceInfo.device_type).toBe('string');
      expect(typeof deviceInfo.screen_resolution).toBe('string');
      expect(typeof deviceInfo.screen_color_depth).toBe('number');
      expect(typeof deviceInfo.pixel_ratio).toBe('number');
    });

    it('should handle minimal browser environment', () => {
      const deviceInfo = collectDeviceInfo();
      
      // Should always have a user agent
      expect(deviceInfo.user_agent).toBeTruthy();
      // Should always detect a device type
      expect(['mobile', 'tablet', 'desktop']).toContain(deviceInfo.device_type);
      // Should always have a fingerprint
      expect(deviceInfo.fingerprint_hash).toBeTruthy();
    });
  });

  describe('Real-world User Agents', () => {
    const realWorldUAs = [
      {
        name: 'Chrome on Windows 11',
        ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        expected: { device_type: 'desktop' },
      },
      {
        name: 'Safari on iPhone 15',
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        expected: { device_type: 'mobile' },
      },
      {
        name: 'Chrome on Samsung Galaxy S23',
        ua: 'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        expected: { device_type: 'mobile' },
      },
      {
        name: 'Firefox on Ubuntu',
        ua: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
        expected: { device_type: 'desktop' },
      },
      {
        name: 'Edge on Windows 11',
        ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
        expected: { device_type: 'desktop' },
      },
      {
        name: 'iPad Pro',
        ua: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        expected: { device_type: 'tablet' },
      },
    ];

    realWorldUAs.forEach(({ name, ua, expected }) => {
      it(`should correctly parse: ${name}`, () => {
        Object.defineProperty(navigator, 'userAgent', {
          writable: true,
          configurable: true,
          value: ua,
        });

        const deviceInfo = collectDeviceInfo();
        expect(deviceInfo.user_agent).toBe(ua);
        expect(deviceInfo.device_type).toBe(expected.device_type);
        expect(deviceInfo.fingerprint_hash).toBeTruthy();
        expect(deviceInfo.pixel_ratio).toBe(1);
      });
    });
  });

  describe('TypeScript Type Safety', () => {
    it('should match DeviceInfo interface', () => {
      const deviceInfo = collectDeviceInfo();
      
      // Type assertion to ensure it matches the interface
      const typedInfo: DeviceInfo = deviceInfo;
      expect(typedInfo).toBeDefined();
    });
  });
});
