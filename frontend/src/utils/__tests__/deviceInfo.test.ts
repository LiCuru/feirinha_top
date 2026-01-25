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

    // Reset screen mock
    Object.defineProperty(window, 'screen', {
      writable: true,
      configurable: true,
      value: {
        width: 1920,
        height: 1080,
      },
    });
  });

  describe('Basic Device Info Collection', () => {
    it('should collect all required device information fields', () => {
      const deviceInfo = collectDeviceInfo();

      expect(deviceInfo).toHaveProperty('user_agent');
      expect(deviceInfo).toHaveProperty('browser');
      expect(deviceInfo).toHaveProperty('browser_version');
      expect(deviceInfo).toHaveProperty('os');
      expect(deviceInfo).toHaveProperty('os_version');
      expect(deviceInfo).toHaveProperty('device_type');
      expect(deviceInfo).toHaveProperty('device_model');
      expect(deviceInfo).toHaveProperty('screen_resolution');
      expect(deviceInfo).toHaveProperty('timezone');
      expect(deviceInfo).toHaveProperty('language');
      expect(deviceInfo).toHaveProperty('platform');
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

    it('should return valid timezone', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.timezone).toBeTruthy();
      expect(typeof deviceInfo.timezone).toBe('string');
      // Timezone should be in IANA format
      expect(deviceInfo.timezone).toMatch(/^[A-Za-z_]+\/[A-Za-z_]+/);
    });

    it('should return valid language', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.language).toBeTruthy();
      expect(typeof deviceInfo.language).toBe('string');
    });

    it('should return valid platform', () => {
      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.platform).toBeTruthy();
      expect(typeof deviceInfo.platform).toBe('string');
    });
  });

  describe('Browser Detection', () => {
    it('should detect Chrome browser', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.browser).toBe('Chrome');
      expect(deviceInfo.browser_version).toBeTruthy();
    });

    it('should detect Firefox browser', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.browser).toBe('Firefox');
    });

    it('should detect Safari browser', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.browser).toBe('Safari');
    });

    it('should detect Edge browser', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.browser).toBe('Edge');
    });

    it('should detect Opera browser', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/105.0.0.0',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.browser).toBe('Opera');
    });
  });

  describe('Operating System Detection', () => {
    it('should detect Windows OS', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.os).toBe('Windows');
    });

    it('should detect MacOS', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.os).toBe('MacOS');
    });

    it('should detect Linux OS', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.os).toBe('Linux');
    });

    it('should detect Android OS', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.os).toBe('Android');
    });

    it('should detect iOS', () => {
      Object.defineProperty(navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      });

      const deviceInfo = collectDeviceInfo();
      expect(deviceInfo.os).toBe('iOS');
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
          value: { width, height },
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

    it('should not return undefined or null values', () => {
      const deviceInfo = collectDeviceInfo();

      Object.values(deviceInfo).forEach(value => {
        expect(value).toBeDefined();
        expect(value).not.toBeNull();
      });
    });

    it('should return strings for all fields', () => {
      const deviceInfo = collectDeviceInfo();

      Object.values(deviceInfo).forEach(value => {
        expect(typeof value).toBe('string');
      });
    });

    it('should handle missing navigator properties gracefully', () => {
      // Simulate missing properties
      const originalNav = window.navigator;
      
      Object.defineProperty(window, 'navigator', {
        writable: true,
        configurable: true,
        value: {
          userAgent: '',
          language: '',
          platform: '',
        },
      });

      const deviceInfo = collectDeviceInfo();
      
      expect(deviceInfo).toBeDefined();
      expect(deviceInfo.browser).toBeTruthy();
      expect(deviceInfo.os).toBeTruthy();
      expect(deviceInfo.device_type).toBeTruthy();

      // Restore
      Object.defineProperty(window, 'navigator', {
        writable: true,
        configurable: true,
        value: originalNav,
      });
    });
  });

  describe('Real-world User Agents', () => {
    const realWorldUAs = [
      {
        name: 'Chrome on Windows 11',
        ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        expected: { browser: 'Chrome', os: 'Windows', device_type: 'desktop' },
      },
      {
        name: 'Safari on iPhone 15',
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        expected: { browser: 'Safari', os: 'iOS', device_type: 'mobile' },
      },
      {
        name: 'Chrome on Samsung Galaxy S23',
        ua: 'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        expected: { browser: 'Chrome', os: 'Android', device_type: 'mobile' },
      },
      {
        name: 'Firefox on Ubuntu',
        ua: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
        expected: { browser: 'Firefox', os: 'Linux', device_type: 'desktop' },
      },
      {
        name: 'Edge on Windows 11',
        ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
        expected: { browser: 'Edge', os: 'Windows', device_type: 'desktop' },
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
        expect(deviceInfo.browser).toBe(expected.browser);
        expect(deviceInfo.os).toBe(expected.os);
        expect(deviceInfo.device_type).toBe(expected.device_type);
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
