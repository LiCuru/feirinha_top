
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

  it('GET /usuarios should return a list of usuarios', async () => {
    const response = await request(app).get('/usuarios');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(0);
  });

  it('GET /posts should return a list of posts', async () => {
    const response = await request(app).get('/posts');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it('should have proper CORS headers', async () => {
    const response = await request(app)
      .get('/usuarios')
      .set('Origin', 'http://localhost:5173'); // Need to send Origin to get CORS headers
    expect(response.headers).toHaveProperty('access-control-allow-origin');
  });

  it('should handle 404 for non-existent routes', async () => {
    const response = await request(app).get('/nonexistent-endpoint');
    expect(response.status).toBe(404);
  });
});