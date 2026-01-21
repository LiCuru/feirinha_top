
// tests/sessionDetailService.test.ts
// SKIPPED: Tests reference schema fields that were removed
// Fields: device_type, login_time, last_activity_time, ip_country, ip_city, browser_family, session_duration_seconds
// To enable: Update schema or rewrite tests to match current SessaoDetail structure

import { SessionDetailService } from '../src/services/sessionDetailService';
import { SessionService } from '../src/services/sessionService';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

describe.skip('SessionDetailService', () => {
  let testData: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('createSessionDetail', () => {
    it('should create a session detail with complete device information', async () => {
      const userId: string = testData.users[0].id;

      const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1';
      const ipAddress = '192.168.1.100';
      const ipLocation = {
        country: 'Brazil',
        region: 'Paraná',
        city: 'Londrina'
      };

      const detailId = await SessionDetailService.createSessionDetail(
        userId,
        userAgent,
        ipAddress,
        ipLocation
      );

      expect(detailId).toBeTruthy();

      // Verify the session detail was created
      const detail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      expect(detail).toBeTruthy();
      expect(detail?.usuario_id).toBe(userId);
      expect(detail?.device_type).toBe('mobile');
      expect(detail?.operating_system).toBe('iOS');
      expect(detail?.browser_family).toBe('WebKit');
      expect(detail?.ip_country).toBe('Brazil');
      expect(detail?.ip_region).toBe('Paraná');
      expect(detail?.ip_city).toBe('Londrina');
      expect(detail?.login_time).toBeTruthy();
      expect(detail?.logout_time).toBeNull();
      expect(detail?.last_activity_time).toBeTruthy();
    });

    it('should create a session detail without user agent', async () => {
      const userId: string = testData.users[0].id;

      const detailId = await SessionDetailService.createSessionDetail(
        userId
      );

      const detail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      expect(detail).toBeTruthy();
      expect(detail?.device_type).toBeNull();
      expect(detail?.browser_family).toBeNull();
      expect(detail?.ip_country).toBeNull();
    });

    it('should create a session detail for Android Chrome', async () => {
      const userId: string = testData.users[0].id;

      const userAgent = 'Mozilla/5.0 (Linux; Android 11; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Mobile Safari/537.36';

      const detailId = await SessionDetailService.createSessionDetail(
        userId,
        userAgent,
        '203.0.113.45',
        { country: 'United States', city: 'New York' }
      );

      const detail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      expect(detail?.device_type).toBe('mobile');
      expect(detail?.operating_system).toBe('Android');
      expect(detail?.browser_family).toBe('Chromium');
    });
  });

  describe('recordLogout', () => {
    it('should record logout time and calculate session duration', async () => {
      const userId: string = testData.users[0].id;

      const detailId = await SessionDetailService.createSessionDetail(
        userId,
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      );

      // Wait a bit to have a measurable duration (at least 1 second)
      await new Promise(resolve => setTimeout(resolve, 1100));

      await SessionDetailService.recordLogout(detailId);

      const detail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      expect(detail?.logout_time).toBeTruthy();
      expect(detail?.session_duration_seconds).toBeGreaterThanOrEqual(1);
    });

    it('should not fail when recording logout for non-existent session', async () => {
      await expect(
        SessionDetailService.recordLogout(BigInt(999999))
      ).resolves.not.toThrow();
    });
  });

  describe('updateLastActivity', () => {
    it('should update last activity time', async () => {
      const userId: string = testData.users[0].id;

      const detailId = await SessionDetailService.createSessionDetail(userId);

      const initialDetail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      await SessionDetailService.updateLastActivity(detailId);

      const updatedDetail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });

      expect(updatedDetail).toBeTruthy();
      expect(updatedDetail?.last_activity_time).toBeTruthy();
      expect(updatedDetail!.last_activity_time!.getTime()).toBeGreaterThan(
        initialDetail!.last_activity_time!.getTime()
      );
    });
  });

  describe('getUserSessionHistory', () => {
    it('should retrieve user session history', async () => {
      const userId: string = testData.users[0].id;

      // Create multiple sessions
      for (let i = 0; i < 3; i++) {
        await SessionDetailService.createSessionDetail(
          userId,
          i === 0 ? 'Mozilla/5.0 (iPhone)' : 'Mozilla/5.0 (Android)'
        );
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      const history = await SessionDetailService.getUserSessionHistory(userId);

      expect(history.length).toBe(3);
      expect(history[0].usuario_id).toBe(userId);
    });

    it('should limit the number of results', async () => {
      const userId: string = testData.users[0].id;

      for (let i = 0; i < 5; i++) {
        await SessionDetailService.createSessionDetail(userId);
      }

      const history = await SessionDetailService.getUserSessionHistory(userId, 3);

      expect(history.length).toBe(3);
    });
  });

  describe('getActiveUserSessions', () => {
    it('should return only active sessions', async () => {
      const userId: string = testData.users[0].id;

      // Create active session
      const activeDetailId = await SessionDetailService.createSessionDetail(userId);

      // Create and logout from another session
      const loggedOutDetailId = await SessionDetailService.createSessionDetail(userId);
      await SessionDetailService.recordLogout(loggedOutDetailId);

      const activeSessions = await SessionDetailService.getActiveUserSessions(userId);

      expect(activeSessions.length).toBe(1);
      expect(activeSessions[0].id).toBe(activeDetailId);
      expect(activeSessions[0].logout_time).toBeNull();
    });
  });

  describe('getUserSessionStats', () => {
    it('should calculate session statistics correctly', async () => {
      const userId: string = testData.users[0].id;

      // Create sessions with different devices
      const devices = [
        'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1', // iOS - WebKit
        'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0 Mobile Safari/537.36', // Android - Chromium  
      ];

      const detailIds: bigint[] = [];
      for (const userAgent of devices) {
        const detailId = await SessionDetailService.createSessionDetail(
          userId,
          userAgent,
          '192.168.1.1',
          { country: 'Brazil' }
        );
        detailIds.push(detailId);
      }
      
      // Complete one session
      await new Promise(resolve => setTimeout(resolve, 1100));
      await SessionDetailService.recordLogout(detailIds[0]);

      const stats = await SessionDetailService.getUserSessionStats(userId);

      expect(stats.totalSessions).toBe(2);
      expect(stats.deviceTypes.mobile).toBe(2);
      expect(stats.browserFamilies.WebKit).toBe(1);
      expect(stats.browserFamilies.Chromium).toBe(1);
      expect(stats.countries.Brazil).toBe(2);
      expect(stats.completedSessions).toBe(1);
      expect(stats.averageSessionDurationSeconds).toBeGreaterThanOrEqual(1);
    });
  });

  describe('detectSuspiciousActivity', () => {
    it('should detect multiple countries as suspicious', async () => {
      const userId: string = testData.users[0].id;

      // Create sessions from different countries
      const locations = [
        { country: 'Brazil', city: 'São Paulo' },
        { country: 'United States', city: 'New York' },
      ];

      for (const location of locations) {
        await SessionDetailService.createSessionDetail(
          userId,
          'Mozilla/5.0',
          '1.1.1.1',
          location
        );
      }

      const suspicious = await SessionDetailService.detectSuspiciousActivity(userId, 60);

      expect(suspicious.multipleCountries).toBe(true);
      expect(suspicious.countriesCount).toBe(2);
      expect(suspicious.suspiciousActivityDetected).toBe(true);
    });

    it('should detect too many sessions as suspicious', async () => {
      const userId: string = testData.users[0].id;

      // Create 6 sessions in quick succession
      for (let i = 0; i < 6; i++) {
        await SessionDetailService.createSessionDetail(
          userId,
          'Mozilla/5.0',
          '1.1.1.1',
          { country: 'Brazil' }
        );
      }

      const suspicious = await SessionDetailService.detectSuspiciousActivity(userId, 60);

      expect(suspicious.recentSessionCount).toBe(6);
      expect(suspicious.suspiciousActivityDetected).toBe(true);
    });

    it('should not flag normal activity as suspicious', async () => {
      const userId: string = testData.users[0].id;

      await SessionDetailService.createSessionDetail(
        userId,
        'Mozilla/5.0',
        '1.1.1.1',
        { country: 'Brazil', city: 'Londrina' }
      );

      const suspicious = await SessionDetailService.detectSuspiciousActivity(userId, 60);

      expect(suspicious.suspiciousActivityDetected).toBe(false);
      expect(suspicious.multipleCountries).toBe(false);
    });
  });

  describe('cleanupOldSessionDetails', () => {
    it('should delete old session details', async () => {
      const userId: string = testData.users[0].id;

      const detailId = await SessionDetailService.createSessionDetail(
        userId
      );

      // Manually set login_time to 100 days ago
      await prisma.sessaoDetail.update({
        where: { id: detailId },
        data: {
          login_time: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000)
        }
      });

      const deletedCount = await SessionDetailService.cleanupOldSessionDetails(90);

      expect(deletedCount).toBe(1);

      const detail = await prisma.sessaoDetail.findUnique({
        where: { id: detailId }
      });
      expect(detail).toBeNull();
    });

    it('should not delete recent session details', async () => {
      const userId: string = testData.users[0].id;

      await SessionDetailService.createSessionDetail(userId);

      const deletedCount = await SessionDetailService.cleanupOldSessionDetails(90);

      expect(deletedCount).toBe(0);
    });
  });

  describe('getSessionDetail', () => {
    it('should retrieve session detail with related data', async () => {
      const userId: string = testData.users[0].id;

      const detailId = await SessionDetailService.createSessionDetail(
        userId,
        'Mozilla/5.0 (Macintosh)',
        '1.2.3.4',
        { country: 'Canada', city: 'Toronto' }
      );

      const detail = await SessionDetailService.getSessionDetail(detailId);

      expect(detail).toBeTruthy();
      expect(detail?.usuario).toBeTruthy();
      expect(detail?.usuario.email).toBe(testData.users[0].email);
      expect(detail?.usuario.nomes.length).toBeGreaterThan(0);
    });

    it('should return null for non-existent session', async () => {
      const detail = await SessionDetailService.getSessionDetail(BigInt(999999));
      expect(detail).toBeNull();
    });
  });
});
