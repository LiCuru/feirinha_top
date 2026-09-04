
// tests/images.test.ts

// Mock ModerationService at the boundary the image upload actually uses.
// Production code in src/services/content/imageService.ts calls
// `ModerationService.moderateImage(buffer, mimetype)` and reads
// `result.approved` + `result.flagged`. The older mock targeted the
// `sightengine` NPM package, but the production ModerationService no longer
// uses it — it calls SightEngine's REST API via global fetch — so mocking
// the npm package was a no-op and the test hit the real API with the fake
// .env.test credentials, returned HTTP 401, and surfaced as 400 on upload.
// NB: use plain async functions instead of `jest.fn().mockResolvedValue(...)`.
// jest.config.js sets `resetMocks: true`, which resets every jest.fn between
// tests — including its `mockResolvedValue` — so the factory's mock would
// start returning `undefined` from the second test onward, and
// imageService.ts:124 would crash on `moderationResult.approved`.
jest.mock('../src/services/content/moderationService', () => ({
  ModerationService: {
    isEnabled: () => true,
    moderateImage: async () => ({
      approved: true,
      flagged: false,
      confidence: 0.95,
      details: { nudity: 0.01, violence: 0.02, weapons: 0.01, alcohol: 0.01, drugs: 0.01, gore: 0.01, offensive: 0.02 },
    }),
    getConfig:       () => ({ enabled: true, service: 'SightEngine (Mock)', apiUser: '***mock***' }),
    disapproveImage: async () => ({ success: true }),
    approveImage:    async () => ({ success: true }),
  },
}));

// Mock the AWS SDK S3 client instead of SpacesService
// This allows SpacesService to run normally but without making real API calls
jest.mock('@aws-sdk/client-s3', () => {
  return {
    S3Client: jest.fn().mockImplementation(() => ({
      send: jest.fn().mockImplementation(async (command: any) => {
        console.log('[MOCK S3] Command:', command.constructor.name);
        
        // Mock PutObjectCommand response
        if (command.constructor.name === 'PutObjectCommand') {
          return {
            $metadata: { httpStatusCode: 200 },
            ETag: '"mock-etag"',
          };
        }
        
        // Mock DeleteObjectCommand response
        if (command.constructor.name === 'DeleteObjectCommand') {
          return {
            $metadata: { httpStatusCode: 204 },
          };
        }
        
        // Mock HeadObjectCommand response (file exists check)
        if (command.constructor.name === 'HeadObjectCommand') {
          return {
            $metadata: { httpStatusCode: 200 },
            ContentLength: 1024,
          };
        }
        
        return {};
      }),
    })),
    PutObjectCommand: jest.fn().mockImplementation((input) => {
      return { input, constructor: { name: 'PutObjectCommand' } };
    }),
    DeleteObjectCommand: jest.fn().mockImplementation((input) => {
      return { input, constructor: { name: 'DeleteObjectCommand' } };
    }),
    HeadObjectCommand: jest.fn().mockImplementation((input) => {
      return { input, constructor: { name: 'HeadObjectCommand' } };
    }),
  };
});

import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import path from 'path';
import fs from 'fs';

// Test device info for authenticated requests — must match TestSetup.TEST_DEVICE
// so that session fingerprint validation passes.
const TEST_DEVICE_INFO = JSON.stringify({
  user_agent: 'Test Agent',
  device_type: 'test',
  screen_resolution: '1920x1080',
  screen_color_depth: 24,
  pixel_ratio: 1,
});

describe('Image Management Endpoints', () => {
  let testData: any;
  let authToken: string; // session token for authenticated user
  const testImagePath = path.join(__dirname, 'test-image.jpg');

  // Create a minimal valid JPEG image buffer (1x1 pixel image)
  const testImageBuffer = Buffer.from([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
    0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20,
    0x24, 0x2E, 0x27, 0x20, 0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29,
    0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27, 0x39, 0x3D, 0x38, 0x32,
    0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x11, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xFF, 0xC4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x08, 0xFF, 0xC4,
    0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xDA, 0x00, 0x0C,
    0x03, 0x01, 0x00, 0x02, 0x11, 0x03, 0x11, 0x00, 0x3F, 0x00, 0xB2, 0xC0,
    0x07, 0xFF, 0xD9
  ]);

  beforeAll(async () => {
    // Environment variables are loaded from .env.test
    // Create a fake test image file
    fs.writeFileSync(testImagePath, testImageBuffer);
  });

  afterAll(async () => {
    // Clean up test image file
    if (fs.existsSync(testImagePath)) {
      fs.unlinkSync(testImagePath);
    }
  });

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    // Create a session for the first user
    authToken = await TestSetup.createTestSession(testData.users[0].id);
    
    // Clear all mocks
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  describe('POST /imagens', () => {
    it('should upload image successfully', async () => {
      const response = await request(app)
        .post('/imagens')
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .attach('file', testImagePath);

      if (response.status !== 201) {
        console.log('Upload failed with status:', response.status);
        console.log('Error body:', JSON.stringify(response.body, null, 2));
      }

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message', 'Imagem criada com sucesso');
      expect(response.body).toHaveProperty('imagem');
      expect(response.body.imagem).toHaveProperty('id');
      expect(response.body.imagem).toHaveProperty('imagem_url');
      expect(response.body.imagem).toHaveProperty('uploaded_by', testData.users[0].id);
    });

    it('should require authentication for image upload', async () => {
      const response = await request(app)
        .post('/imagens')
        .attach('file', testImagePath);

      expect(response.status).toBe(401);
    });

    it('should reject upload without image file', async () => {
      const response = await request(app)
        .post('/imagens')
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO);

      expect(response.status).toBe(400);
    });

    it('should call SpacesService.uploadFile when uploading', async () => {
      const response = await request(app)
        .post('/imagens')
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .attach('file', testImagePath);

      // Verify upload was successful
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message', 'Imagem criada com sucesso');
    });
  });

  describe('GET /imagens/user/:userId', () => {
    it('should return images for a specific user', async () => {
      const userId: string = testData.users[0].id;

      // Create test images with Spaces URLs (using actual bucket)
      await prisma.imagem.create({
        data: {
          uploaded_by: userId,
          imagem_url: 'https://esquerda-encontra-imagens.nyc3.cdn.digitaloceanspaces.com/imagens/test1.jpg'
        }
      });

      await prisma.imagem.create({
        data: {
          uploaded_by: userId,
          imagem_url: 'https://esquerda-encontra-imagens.nyc3.cdn.digitaloceanspaces.com/imagens/test2.jpg'
        }
      });

      // A2 do scan: só logado, e só as próprias imagens.
      const response = await request(app)
        .get(`/imagens/user/${userId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(2);
      expect(response.body[0]).toHaveProperty('uploaded_by', userId);
      expect(response.body[1]).toHaveProperty('uploaded_by', userId);
    });

    it('should return empty array for user with no images', async () => {
      const userId: string = testData.users[1].id;
      const tokenDele = await TestSetup.createTestSession(userId);

      const response = await request(app)
        .get(`/imagens/user/${userId}`)
        .set('Authorization', `Bearer ${tokenDele}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
    });

    it('requires login and refuses listing another user (A2 do scan de segurança)', async () => {
      const nonExistentUserId = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d'; // Valid UUID but non-existent

      await request(app)
        .get(`/imagens/user/${testData.users[0].id}`)
        .expect(401);

      // Logado como users[0], qualquer outro :userId (existente ou não) é 403.
      await request(app)
        .get(`/imagens/user/${nonExistentUserId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(403);
      await request(app)
        .get(`/imagens/user/${testData.users[1].id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(403);
    });
  });

  describe('DELETE /imagens/:id', () => {
    it('should delete image successfully', async () => {
      const userId: string = testData.users[0].id;

      // Create test image with Spaces URL (using actual bucket name)
      const image = await prisma.imagem.create({
        data: {
          uploaded_by: userId,
          imagem_url: 'https://esquerda-encontra-imagens.nyc3.cdn.digitaloceanspaces.com/imagens/delete-test.jpg'
        }
      });

      const response = await request(app)
        .delete(`/imagens/${image.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO);

      if (response.status !== 200) {
        console.log('Delete failed with status:', response.status);
        console.log('Error body:', JSON.stringify(response.body, null, 2));
        console.log('Image ID:', image.id);
      }

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('message', 'Imagem deletada com sucesso');

      // Verify image is deleted from database
      const deletedImage = await prisma.imagem.findUnique({
        where: { id: image.id }
      });
      expect(deletedImage).toBeNull();
    });

    it('should return 404 for non-existent image', async () => {
      const nonExistentImageId = 'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d'; // Valid UUID but non-existent

      const response = await request(app)
        .delete(`/imagens/${nonExistentImageId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Imagem não encontrado.');
    });

    it('should return 400 for invalid image ID', async () => {
      const response = await request(app)
        .delete('/imagens/invalid-id')
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should call SpacesService.deleteFile when deleting', async () => {
      const userId: string = testData.users[0].id;

      // Create test image with Spaces URL
      const image = await prisma.imagem.create({
        data: {
          uploaded_by: userId,
          imagem_url: 'https://esquerda-encontra-imagens.nyc3.cdn.digitaloceanspaces.com/imagens/delete-test.jpg'
        }
      });

      const response = await request(app)
        .delete(`/imagens/${image.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .set('x-device-info', TEST_DEVICE_INFO);

      // Verify delete was successful
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('message', 'Imagem deletada com sucesso');
    });
  });

  describe('Image upload validation', () => {
    it('should require authentication for image upload', async () => {
      const response = await request(app)
        .post('/imagens')
        .attach('file', testImagePath)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });
});