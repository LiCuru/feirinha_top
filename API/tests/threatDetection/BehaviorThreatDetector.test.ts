/**
 * BehaviorThreatDetector Tests
 */

import { BehaviorThreatDetector } from '../../src/services/security/threatDetection/detectors/BehaviorThreatDetector';
import { ThreatDetectionContext } from '../../src/services/security/threatDetection/types';

describe('BehaviorThreatDetector', () => {
  describe('Bot Detection', () => {
    it('should detect headless browser user agents', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/91.0.4472.124 Safari/537.36',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
      expect(result.riskScore).toBe(6);
      expect(result.recommendedAction).toBe('captcha_required');
    });

    it('should detect Puppeteer user agents', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.0.0 Safari/537.36 Puppeteer',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
    });

    it('should detect Selenium user agents', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Selenium/4.0',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
    });

    it('should detect curl/wget requests', async () => {
      const botUAs = [
        'curl/7.68.0',
        'Wget/1.20.3 (linux-gnu)',
        'python-requests/2.25.1',
      ];

      for (const ua of botUAs) {
        const context: ThreatDetectionContext = { userAgent: ua };
        const result = await BehaviorThreatDetector.detect(context);
        expect(result.threatDetected).toBe(true);
        expect(result.reason).toBe('bot_detected');
      }
    });

    it('should not flag legitimate browsers', async () => {
      const legitimateUAs = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Safari/605.1.15',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      ];

      for (const ua of legitimateUAs) {
        const context: ThreatDetectionContext = { userAgent: ua };
        const result = await BehaviorThreatDetector.detect(context);
        expect(result.threatDetected).toBe(false);
      }
    });
  });

  describe('Suspicious User Agent Detection', () => {
    it('should detect empty user agents', async () => {
      const context: ThreatDetectionContext = {
        userAgent: '',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
      expect(result.riskScore).toBe(5);
    });

    it('should detect minimal Mozilla string', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'Mozilla/5.0',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
    });

    it('should detect "unknown" user agents', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'unknown',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('bot_detected');
    });
  });

  describe('Unusual Access Time Detection', () => {
    it('should detect early morning access (2-5 AM)', async () => {
      // Mock current time to be 3 AM
      const mockDate = new Date();
      mockDate.setHours(3, 0, 0, 0);
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      const context: ThreatDetectionContext = {
        userProfile: {
          id: 'test-user',
          email: 'test@example.com',
          created_at: new Date(),
          typical_access_hours: [9, 10, 11, 12, 13, 14, 15, 16, 17],
        },
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('unusual_access_time');
      expect(result.riskScore).toBe(4);
      expect(result.details).toHaveProperty('currentHour', 3);

      jest.restoreAllMocks();
    });

    it('should not flag typical access hours', async () => {
      const mockDate = new Date();
      mockDate.setHours(14, 0, 0, 0); // 2 PM
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      const context: ThreatDetectionContext = {
        userProfile: {
          id: 'test-user',
          email: 'test@example.com',
          created_at: new Date(),
          typical_access_hours: [9, 10, 11, 12, 13, 14, 15, 16, 17],
        },
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);

      jest.restoreAllMocks();
    });

    it('should flag 2-5 AM even without typical hours', async () => {
      const mockDate = new Date();
      mockDate.setHours(4, 0, 0, 0); // 4 AM
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      const context: ThreatDetectionContext = {
        userProfile: {
          id: 'test-user',
          email: 'test@example.com',
          created_at: new Date(),
        },
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(true);
      expect(result.reason).toBe('unusual_access_time');

      jest.restoreAllMocks();
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing user agent', async () => {
      const context: ThreatDetectionContext = {
        usuarioId: 'test-user',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle null user agent', async () => {
      const context: ThreatDetectionContext = {
        userAgent: null as any,
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });

    it('should handle missing user profile for time check', async () => {
      const context: ThreatDetectionContext = {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.threatDetected).toBe(false);
    });
  });

  describe('Detection Priority', () => {
    it('should prioritize bot detection over unusual time', async () => {
      const mockDate = new Date();
      mockDate.setHours(3, 0, 0, 0);
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      const context: ThreatDetectionContext = {
        userAgent: 'curl/7.68.0',
        userProfile: {
          id: 'test-user',
          email: 'test@example.com',
          created_at: new Date(),
          typical_access_hours: [9, 10, 11],
        },
      };

      const result = await BehaviorThreatDetector.detect(context);

      expect(result.reason).toBe('bot_detected');
      expect(result.riskScore).toBe(6);

      jest.restoreAllMocks();
    });
  });
});
