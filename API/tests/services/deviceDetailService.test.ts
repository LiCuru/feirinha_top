import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { DeviceDetailService } from '../../src/services/deviceDetailService';

describe('DeviceDetailService', () => {
  let testUserId: string;
  let testDeviceId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-device-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;
  });

  afterEach(async () => {
    if (testDeviceId) {
      await prisma.usuarioBlacklistedDevice.deleteMany({
        where: { device_detail_id: testDeviceId }
      });
      await prisma.sessaoDetail.deleteMany({
        where: { device_detail_id: testDeviceId }
      });
      await prisma.deviceDetail.deleteMany({
        where: { id: testDeviceId }
      });
    }
    if (testUserId) {
      await prisma.usuario.delete({ where: { id: testUserId } });
    }
  });

  describe('createOrUpdateDevice', () => {
    it('should create a new device with fingerprint', async () => {
      const fingerprintData = 'test-fingerprint-unique-123';
      const metadata = {
        user_agent: 'Mozilla/5.0',
        device_type: 'desktop',
        screen_resolution: '1920x1080'
      };

      const device = await DeviceDetailService.createOrUpdateDevice(
        fingerprintData,
        metadata
      );

      testDeviceId = device.id;

      expect(device).toBeDefined();
      expect(device.fingerprint_hash).toBe(
        DeviceDetailService.hashFingerprint(fingerprintData)
      );
      expect(device.user_agent).toBe(metadata.user_agent);
      expect(device.device_type).toBe(metadata.device_type);
    });

    it('should return existing device if fingerprint already exists', async () => {
      const fingerprintData = 'duplicate-fingerprint';
      const metadata = {
        user_agent: 'Test Agent'
      };

      const device1 = await DeviceDetailService.createOrUpdateDevice(
        fingerprintData,
        metadata
      );
      const device2 = await DeviceDetailService.createOrUpdateDevice(
        fingerprintData,
        { user_agent: 'Different Agent' }
      );

      testDeviceId = device1.id;

      expect(device1.id).toBe(device2.id);
      expect(device2.user_agent).toBe('Test Agent');
    });

    it('should handle minimal metadata', async () => {
      const fingerprintData = 'minimal-fingerprint';
      const device = await DeviceDetailService.createOrUpdateDevice(
        fingerprintData,
        {}
      );

      testDeviceId = device.id;

      expect(device).toBeDefined();
      expect(device.user_agent).toBeNull();
    });
  });

  describe('getDeviceById', () => {
    it('should retrieve device by ID', async () => {
      const created = await DeviceDetailService.createOrUpdateDevice(
        'test-id-fingerprint',
        {}
      );
      testDeviceId = created.id;

      const device = await DeviceDetailService.getDeviceById(created.id);

      expect(device).toBeDefined();
      expect(device?.id).toBe(created.id);
    });

    it('should return null for non-existent ID', async () => {
      const device = await DeviceDetailService.getDeviceById(
        '00000000-0000-0000-0000-000000000000'
      );

      expect(device).toBeNull();
    });
  });

  describe('getDeviceByFingerprint', () => {
    it('should retrieve device by fingerprint data', async () => {
      const fingerprintData = 'unique-fingerprint-search';
      const created = await DeviceDetailService.createOrUpdateDevice(
        fingerprintData,
        {}
      );
      testDeviceId = created.id;

      const device = await DeviceDetailService.getDeviceByFingerprint(
        fingerprintData
      );

      expect(device).toBeDefined();
      expect(device?.id).toBe(created.id);
    });

    it('should return null for non-existent fingerprint', async () => {
      const device = await DeviceDetailService.getDeviceByFingerprint(
        'non-existent-fingerprint'
      );

      expect(device).toBeNull();
    });
  });

  describe('getDevicesByUser', () => {
    it('should return devices associated with user sessions', async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(
        'user-device-fingerprint',
        {}
      );
      testDeviceId = device.id;

      const session = await prisma.sessao.create({
        data: {
          usuario_id: testUserId,
          token: 'test-token-hash',
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000)
        }
      });

      await prisma.sessaoDetail.create({
        data: {
          usuario_id: testUserId,
          sessao_id: session.id,
          device_detail_id: device.id
        }
      });

      const devices = await DeviceDetailService.getDevicesByUser(testUserId);

      expect(devices).toHaveLength(1);
      expect(devices[0].id).toBe(device.id);

      await prisma.sessao.delete({ where: { id: session.id } });
    });

    it('should return empty array for user with no devices', async () => {
      const devices = await DeviceDetailService.getDevicesByUser(testUserId);

      expect(devices).toHaveLength(0);
    });
  });

  describe('blacklist operations', () => {
    beforeEach(async () => {
      const device = await DeviceDetailService.createOrUpdateDevice(
        `blacklist-test-${Date.now()}`,
        {}
      );
      testDeviceId = device.id;
    });

    it('should blacklist a device for a user', async () => {
      await DeviceDetailService.blacklistDevice(testUserId, testDeviceId);

      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(
        testUserId,
        testDeviceId
      );

      expect(isBlacklisted).toBe(true);
    });

    it('should check if device is not blacklisted', async () => {
      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(
        testUserId,
        testDeviceId
      );

      expect(isBlacklisted).toBe(false);
    });

    it('should remove device from blacklist', async () => {
      await DeviceDetailService.blacklistDevice(testUserId, testDeviceId);
      await DeviceDetailService.removeFromBlacklist(testUserId, testDeviceId);

      const isBlacklisted = await DeviceDetailService.isDeviceBlacklisted(
        testUserId,
        testDeviceId
      );

      expect(isBlacklisted).toBe(false);
    });

    it('should not affect other users blacklists', async () => {
      const otherUser = await prisma.usuario.create({
        data: {
          email: `other-user-${Date.now()}@example.com`,
          email_validado: true
        }
      });

      await DeviceDetailService.blacklistDevice(testUserId, testDeviceId);

      const isBlacklistedForOther = await DeviceDetailService.isDeviceBlacklisted(
        otherUser.id,
        testDeviceId
      );

      expect(isBlacklistedForOther).toBe(false);

      await prisma.usuario.delete({ where: { id: otherUser.id } });
    });
  });

  describe('hashFingerprint', () => {
    it('should generate consistent hashes', () => {
      const data = 'test-fingerprint';
      const hash1 = DeviceDetailService.hashFingerprint(data);
      const hash2 = DeviceDetailService.hashFingerprint(data);

      expect(hash1).toBe(hash2);
    });

    it('should generate different hashes for different data', () => {
      const hash1 = DeviceDetailService.hashFingerprint('fingerprint1');
      const hash2 = DeviceDetailService.hashFingerprint('fingerprint2');

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('findOrCreateByHash', () => {
    it('should create device when hash does not exist', async () => {
      const uniqueHash = `new-hash-${Date.now()}`;
      const metadata = {
        user_agent: 'Mozilla/5.0 (Test)',
        device_type: 'mobile',
        screen_resolution: '375x812'
      };

      const device = await DeviceDetailService.findOrCreateByHash(uniqueHash, metadata);

      testDeviceId = device.id;

      expect(device).toBeDefined();
      expect(device.fingerprint_hash).toBe(uniqueHash);
      expect(device.user_agent).toBe(metadata.user_agent);
      expect(device.device_type).toBe(metadata.device_type);
    });

    it('should return existing device when hash already exists', async () => {
      const existingHash = `existing-hash-${Date.now()}`;
      const originalMetadata = {
        user_agent: 'Original Agent',
        device_type: 'desktop'
      };

      const device1 = await DeviceDetailService.findOrCreateByHash(existingHash, originalMetadata);
      testDeviceId = device1.id;

      const device2 = await DeviceDetailService.findOrCreateByHash(existingHash, {
        user_agent: 'Different Agent'
      });

      expect(device1.id).toBe(device2.id);
      expect(device2.user_agent).toBe(originalMetadata.user_agent);
    });

    it('should work with minimal metadata', async () => {
      const minimalHash = `minimal-hash-${Date.now()}`;
      
      const device = await DeviceDetailService.findOrCreateByHash(minimalHash, {});

      testDeviceId = device.id;

      expect(device).toBeDefined();
      expect(device.fingerprint_hash).toBe(minimalHash);
    });

    it('should store all device detail fields', async () => {
      const fullHash = `full-hash-${Date.now()}`;
      const fullMetadata = {
        mac_address: 'AA:BB:CC:DD:EE:FF',
        user_agent: 'Mozilla/5.0 (Full Test)',
        device_type: 'tablet',
        screen_resolution: '2048x1536',
        screen_color_depth: 24,
        pixel_ratio: 2,
        installed_fonts_hash: 'fonts-hash-123',
        webgl_renderer: 'Apple GPU'
      };

      const device = await DeviceDetailService.findOrCreateByHash(fullHash, fullMetadata);

      testDeviceId = device.id;

      expect(device.mac_address).toBe(fullMetadata.mac_address);
      expect(device.user_agent).toBe(fullMetadata.user_agent);
      expect(device.device_type).toBe(fullMetadata.device_type);
      expect(device.screen_resolution).toBe(fullMetadata.screen_resolution);
      expect(device.screen_color_depth).toBe(fullMetadata.screen_color_depth);
      expect(device.installed_fonts_hash).toBe(fullMetadata.installed_fonts_hash);
      expect(device.webgl_renderer).toBe(fullMetadata.webgl_renderer);
    });
  });
});
