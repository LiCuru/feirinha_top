
// tests/userController.test.ts - Basic Integration Test
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';

describe('Basic API Integration', () => {
  let testData: any;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  it('GET /usuarios não existe mais: não há lista pública de pessoas (D116, 2026-12-05)', async () => {
    const response = await request(app).get('/usuarios');
    expect(response.status).toBe(404);
    const publicos = await request(app).get('/usuarios/publicos');
    expect(publicos.status).not.toBe(200);
  });

  it('should have proper CORS headers', async () => {
    const response = await request(app)
      .get('/recursos')
      .set('Origin', 'http://localhost:5173'); // Need to send Origin to get CORS headers
    expect(response.headers).toHaveProperty('access-control-allow-origin');
  });

  it('should handle 404 for non-existent routes', async () => {
    const response = await request(app).get('/nonexistent-endpoint');
    expect(response.status).toBe(404);
  });
});