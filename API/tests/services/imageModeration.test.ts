import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { ModerationService } from '../../src/services/content/moderationService';

describe('ModerationService', () => {
  let testUserId: string;
  let testImageId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: {
        email: `test-moderation-${Date.now()}@example.com`,
        email_validado: true
      }
    });
    testUserId = user.id;

    const image = await prisma.imagem.create({
      data: {
        imagem_url: 'https://example.com/test-image.jpg',
        uploaded_by: testUserId
      }
    });
    testImageId = image.id;
  });

  afterEach(async () => {
    await prisma.imagem.deleteMany({ where: { uploaded_by: testUserId } });
    await prisma.usuario.delete({ where: { id: testUserId } }).catch(() => {});
  });

  describe('isEnabled', () => {
    it('should return moderation service status', () => {
      const enabled = ModerationService.isEnabled();
      expect(typeof enabled).toBe('boolean');
    });
  });

  describe('getConfig', () => {
    it('should return moderation configuration', () => {
      const config = ModerationService.getConfig();
      expect(config).toBeDefined();
      expect(config).toHaveProperty('enabled');
    });
  });

  describe('disapproveImage', () => {
    it('should mark image as disapproved', async () => {
      await ModerationService.disapproveImage(
        testImageId,
        'Inappropriate content',
        testUserId
      );

      const image = await prisma.imagem.findUnique({
        where: { id: testImageId }
      });

      expect(image?.approved).toBe(false);
    });
  });

  describe('approveImage', () => {
    it('should mark image as approved', async () => {
      await ModerationService.approveImage(testImageId, testUserId);

      const image = await prisma.imagem.findUnique({
        where: { id: testImageId }
      });

      expect(image?.approved).toBe(true);
    });
  });
});
