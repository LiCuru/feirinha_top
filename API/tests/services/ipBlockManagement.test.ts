/**
 * IP Block Management Tests
 * 
 * Tests for manual IP blocking, unblocking, and management functions
 */

import { SuspiciousActivityAutoActionService } from '../../src/services/security/suspiciousActivityAutoActionService';
import { prisma } from '../testPrismaClient';

describe('IP Block Management', () => {
  let testUser: any;
  let testIPAddress: string;

  beforeAll(async () => {
    // Create test user for manual blocks
    testUser = await prisma.usuario.create({
      data: {
        email: `ipblock-test-${Date.now()}@test.com`,
        username_slug: null,
      },
    });

    testIPAddress = `192.168.1.${Math.floor(Math.random() * 255)}`;
  });

  afterAll(async () => {
    // Clean up
    await prisma.ipBlock.deleteMany({ where: { ip_address: testIPAddress } });
    if (testUser) {
      await prisma.usuario.deleteMany({ where: { id: testUser.id } });
    }
  });

  beforeEach(async () => {
    // Clean up IP blocks before each test
    await prisma.ipBlock.deleteMany({ where: { ip_address: testIPAddress } });
  });

  describe('Manual IP Blocking', () => {
    it('should manually block an IP address', async () => {
      const blockId = await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Manual block for testing',
        testUser.id,
        24 // 24 hours
      );

      expect(blockId).toBeDefined();

      // Verify block was created
      const block = await prisma.ipBlock.findUnique({
        where: { id: blockId },
      });

      expect(block).not.toBeNull();
      expect(block?.ip_address).toBe(testIPAddress);
      expect(block?.reason).toBe('Manual block for testing');
      expect(block?.blocked_by).toBe(testUser.id);
      expect(block?.risk_score).toBe(10); // Manual blocks are critical
      expect(block?.unblocked_at).toBeNull();
    });

    it('should create block with correct expiry time', async () => {
      const durationHours = 6;
      const beforeBlock = Date.now();

      const blockId = await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Short duration block',
        testUser.id,
        durationHours
      );

      const afterBlock = Date.now();

      const block = await prisma.ipBlock.findUnique({
        where: { id: blockId },
      });

      const expectedExpiry = beforeBlock + durationHours * 60 * 60 * 1000;
      const actualExpiry = block!.expires_at.getTime();

      // Allow 10 second tolerance
      expect(actualExpiry).toBeGreaterThanOrEqual(expectedExpiry - 10000);
      expect(actualExpiry).toBeLessThanOrEqual(afterBlock + durationHours * 60 * 60 * 1000 + 10000);
    });

    it('should verify blocked IP is detected', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test block',
        testUser.id,
        24
      );

      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(true);
    });
  });

  describe('Manual IP Unblocking', () => {
    it('should manually unblock an IP address', async () => {
      // First, block the IP
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test block',
        testUser.id,
        24
      );

      // Verify it's blocked
      let isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(true);

      // Unblock it
      const count = await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'False positive'
      );

      expect(count).toBe(1);

      // Verify it's no longer blocked
      isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(false);
    });

    it('should set unblock metadata correctly', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test block',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock reason test'
      );

      const block = await prisma.ipBlock.findFirst({
        where: { ip_address: testIPAddress },
      });

      expect(block?.unblocked_at).not.toBeNull();
      expect(block?.unblocked_by).toBe(testUser.id);
      expect(block?.unblock_reason).toBe('Unblock reason test');
    });

    it('should unblock multiple active blocks for same IP', async () => {
      // Create multiple blocks
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Block 1',
        testUser.id,
        24
      );
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Block 2',
        testUser.id,
        24
      );

      // Verify both exist
      const activeBlocks = await prisma.ipBlock.count({
        where: {
          ip_address: testIPAddress,
          unblocked_at: null,
        },
      });
      expect(activeBlocks).toBe(2);

      // Unblock all
      const count = await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock all'
      );

      expect(count).toBe(2);

      // Verify IP is no longer blocked
      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(false);
    });

    it('should return 0 when unblocking non-blocked IP', async () => {
      const count = await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Nothing to unblock'
      );

      expect(count).toBe(0);
    });
  });

  describe('isIPBlocked', () => {
    it('should return false for non-blocked IP', async () => {
      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(false);
    });

    it('should return true for active block', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test block',
        testUser.id,
        24
      );

      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(true);
    });

    it('should return false for expired block', async () => {
      // Create a block that expires immediately
      await prisma.ipBlock.create({
        data: {
          ip_address: testIPAddress,
          blocked_at: new Date(Date.now() - 2000),
          expires_at: new Date(Date.now() - 1000), // Expired 1 second ago
          reason: 'Expired block',
          risk_score: 5,
          blocked_by: testUser.id,
        },
      });

      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(false);
    });

    it('should return false for unblocked IP', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test block',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock test'
      );

      const isBlocked = await SuspiciousActivityAutoActionService.isIPBlocked(testIPAddress);
      expect(isBlocked).toBe(false);
    });
  });

  describe('getActiveIPBlocks', () => {
    it('should return all active IP blocks', async () => {
      const ip1 = `${testIPAddress}.1`;
      const ip2 = `${testIPAddress}.2`;

      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        ip1,
        'Block 1',
        testUser.id,
        24
      );
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        ip2,
        'Block 2',
        testUser.id,
        24
      );

      const activeBlocks = await SuspiciousActivityAutoActionService.getActiveIPBlocks();

      const ourBlocks = activeBlocks.filter(b => 
        b.ip_address === ip1 || b.ip_address === ip2
      );

      expect(ourBlocks.length).toBeGreaterThanOrEqual(2);

      // Clean up
      await prisma.ipBlock.deleteMany({ where: { ip_address: { in: [ip1, ip2] } } });
    });

    it('should not include expired blocks', async () => {
      // Create expired block
      await prisma.ipBlock.create({
        data: {
          ip_address: testIPAddress,
          blocked_at: new Date(Date.now() - 2000),
          expires_at: new Date(Date.now() - 1000),
          reason: 'Expired',
          blocked_by: testUser.id,
        },
      });

      const activeBlocks = await SuspiciousActivityAutoActionService.getActiveIPBlocks();
      const expiredBlock = activeBlocks.find(b => b.ip_address === testIPAddress);

      expect(expiredBlock).toBeUndefined();
    });

    it('should not include unblocked IPs', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock'
      );

      const activeBlocks = await SuspiciousActivityAutoActionService.getActiveIPBlocks();
      const unblockedIP = activeBlocks.find(b => b.ip_address === testIPAddress);

      expect(unblockedIP).toBeUndefined();
    });
  });

  describe('getIPBlockHistory', () => {
    it('should return full history for an IP', async () => {
      // Create, unblock, create again
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'First block',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'First unblock'
      );

      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Second block',
        testUser.id,
        24
      );

      const history = await SuspiciousActivityAutoActionService.getIPBlockHistory(testIPAddress);

      expect(history.length).toBe(2);
      expect(history[0].reason).toBe('Second block');
      expect(history[0].unblocked_at).toBeNull();
      expect(history[1].reason).toBe('First block');
      expect(history[1].unblocked_at).not.toBeNull();
    });

    it('should include related user information', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Test',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock'
      );

      const history = await SuspiciousActivityAutoActionService.getIPBlockHistory(testIPAddress);

      expect(history[0].blocked_by_user).toBeDefined();
      expect(history[0].blocked_by_user.email).toBe(testUser.email);
      expect(history[0].unblocked_by_user).toBeDefined();
      expect(history[0].unblocked_by_user.email).toBe(testUser.email);
    });

    it('should return empty array for never-blocked IP', async () => {
      const history = await SuspiciousActivityAutoActionService.getIPBlockHistory(
        '255.255.255.255'
      );

      expect(history).toEqual([]);
    });
  });

  describe('cleanupExpiredIPBlocks', () => {
    it('should delete expired blocks', async () => {
      // Create expired block
      await prisma.ipBlock.create({
        data: {
          ip_address: testIPAddress,
          blocked_at: new Date(Date.now() - 2000),
          expires_at: new Date(Date.now() - 1000),
          reason: 'Expired',
          blocked_by: testUser.id,
        },
      });

      const count = await SuspiciousActivityAutoActionService.cleanupExpiredIPBlocks();

      expect(count).toBeGreaterThanOrEqual(1);

      // Verify it was deleted
      const block = await prisma.ipBlock.findFirst({
        where: { ip_address: testIPAddress },
      });

      expect(block).toBeNull();
    });

    it('should not delete active blocks', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Active block',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.cleanupExpiredIPBlocks();

      const block = await prisma.ipBlock.findFirst({
        where: { ip_address: testIPAddress },
      });

      expect(block).not.toBeNull();
    });

    it('should not delete manually unblocked records', async () => {
      await SuspiciousActivityAutoActionService.manuallyBlockIP(
        testIPAddress,
        'Block',
        testUser.id,
        24
      );

      await SuspiciousActivityAutoActionService.manuallyUnblockIP(
        testIPAddress,
        testUser.id,
        'Unblock'
      );

      // Create expired time to test cleanup logic
      await prisma.ipBlock.updateMany({
        where: { ip_address: testIPAddress },
        data: { expires_at: new Date(Date.now() - 1000) },
      });

      await SuspiciousActivityAutoActionService.cleanupExpiredIPBlocks();

      // Should still exist because it was manually unblocked
      const block = await prisma.ipBlock.findFirst({
        where: { ip_address: testIPAddress },
      });

      expect(block).not.toBeNull();
      expect(block?.unblocked_at).not.toBeNull();
    });
  });
});
