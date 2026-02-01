import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { DeviceDetailService } from '../../src/services/deviceDetailService';

describe('DeviceDetailService', () => {
  let testUserId: string;
  let testDeviceId: string;
  let testFingerprint: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-device-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;
    testFingerprint = `fingerprint-${Date.now()}`;
  });

  afterEach(async () => {
    if (testDeviceId) {
      await prisma.usuarioBlacklistedDevice.deleteMany({ where: { device_detail_id: testDeviceId } });
      await prisma.deviceDetail.delete({ where: { id: testDeviceId } }).catch(() => {});
    }
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('createOrUpdateDevice', () => {
    it('should create a new device', async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop',
        user_agent: 'Mozilla/5.0'
      });

      testDeviceId = device.id;

      expect(device).toBeDefined();
      expect(device.id).toBeDefined();
      expect(device.fingerprint_hash).toBeDefined();
      expect(device.device_type).toBe('desktop');
    });

    it('should return existing device if fingerprint matches', async () => {
      const device1 = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = device1.id;

      const device2 = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'mobile'
      });

      expect(device2.id).toBe(device1.id);
    });
  });

  describe('getDeviceById', () => {
    it('should retrieve device by id', async () => {
      const created = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = created.id;

      const device = await DeviceDetailService.getDeviceById(testDeviceId);

      expect(device).toBeDefined();
      expect(device?.id).toBe(testDeviceId);
    });

    it('should return null for non-existent device', async () => {
      const device = await DeviceDetailService.getDeviceById('00000000-0000-0000-0000-000000000000');
      expect(device).toBeNull();
    });
  });

  describe('getDeviceByFingerprint', () => {
    it('should retrieve device by fingerprint', async () => {
      const created = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = created.id;

      const device = await DeviceDetailService.getDeviceByFingerprint(testFingerprint);

      expect(device).toBeDefined();
      expect(device?.id).toBe(testDeviceId);
    });

    it('should return null for non-existent fingerprint', async () => {
      const device = await DeviceDetailService.getDeviceByFingerprint('non-existent-fingerprint');
      expect(device).toBeNull();
    });
  });

  describe('blacklist operations', () => {
    it('should blacklist a device for user', async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = device.id;

      await DeviceDetailService.blacklistDevice(testUserId, testDeviceId);

      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(testUserId, testDeviceId);
      expect(isBlacklisted).toBe(true);
    });

    it('should remove device from blacklist', async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = device.id;

      await DeviceDetailService.blacklistDevice(testUserId, testDeviceId);
      await DeviceDetailService.removeFromBlacklist(testUserId, testDeviceId);

      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(testUserId, testDeviceId);
      expect(isBlacklisted).toBe(false);
    });

    it('should check non-blacklisted device', async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(testFingerprint, {
        device_type: 'desktop'
      });
      testDeviceId = device.id;

      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(testUserId, testDeviceId);
      expect(isBlacklisted).toBe(false);
    });
  });

  describe('hashFingerprint', () => {
    it('should generate consistent hashes', () => {
      const hash1 = DeviceDetailService.hashFingerprint('test-fingerprint');
      const hash2 = DeviceDetailService.hashFingerprint('test-fingerprint');

      expect(hash1).toBe(hash2);
    });

    it('should generate different hashes for different fingerprints', () => {
      const hash1 = DeviceDetailService.hashFingerprint('fingerprint1');
      const hash2 = DeviceDetailService.hashFingerprint('fingerprint2');

      expect(hash1).not.toBe(hash2);
    });
  });
});
