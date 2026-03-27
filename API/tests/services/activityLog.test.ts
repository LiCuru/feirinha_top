import ActivityLogService, { buildLogFromRequest, safeLog } from '../../src/services/activityLogService';
import { prisma } from '../../src/prismaClient';
import { Request } from 'express';

describe('Activity Log Service', () => {
  let testUserId: string;
  let testUserId2: string;
  let testSessionDetailId: string;

  beforeAll(async () => {
    // Create test users
    const user1 = await prisma.usuario.create({
      data: {
        email: `activitytest1-${Date.now()}@example.com`,
        banned: false
      }
    });
    testUserId = user1.id;

    const user2 = await prisma.usuario.create({
      data: {
        email: `activitytest2-${Date.now()}@example.com`,
        banned: false
      }
    });
    testUserId2 = user2.id;

    // Create user names
    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUserId,
        nome: 'Activity Test User 1'
      }
    });

    await prisma.usuarioNome.create({
      data: {
        usuario_id: testUserId2,
        nome: 'Activity Test User 2'
      }
    });

    // Create a session detail for testing
    const sessionDetail = await prisma.sessaoDetail.create({
      data: {
        usuario_id: testUserId
      }
    });
    testSessionDetailId = sessionDetail.id;
  });

  afterAll(async () => {
    const userIds = { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] };
    const userIdIn = { id: { in: [testUserId, testUserId2] } };

    await prisma.userActivityLog.deleteMany({ where: userIds });
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUserId } });
    await prisma.usuarioLockout.deleteMany({ where: userIds });
    await prisma.twoFactorAttempt.deleteMany({ where: userIds });
    await prisma.loginAttempt.deleteMany({ where: userIds });
    await prisma.usuarioNome.deleteMany({ where: userIds });
    await prisma.usuario.deleteMany({ where: userIdIn });
  });

  // Clean up activity logs before each test
  beforeEach(async () => {
    await prisma.userActivityLog.deleteMany({
      where: { 
        OR: [
          { usuario_id: testUserId },
          { usuario_id: testUserId2 }
        ]
      }
    });
  });

  describe('logActivity', () => {
    it('should log a user activity with all fields', async () => {
      const activity = await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: '/api/posts',
        statusCode: 201,
        tableName: 'post',
        tableId: '123',
        ipAddress: '192.168.1.1',
        sessaoDetailId: testSessionDetailId
      });

      expect(activity).toBeDefined();
      expect(activity.usuario_id).toBe(testUserId);
      expect(activity.http_method).toBe('POST');
      expect(activity.endpoint).toBe('/api/posts');
      expect(activity.status_code).toBe(201);
      expect(activity.table_name).toBe('post');
      expect(activity.table_id).toBe('123');
      expect(activity.sessao_detail_id).toBe(testSessionDetailId);
      expect(activity.timestamp).toBeInstanceOf(Date);
    });

    it('should log activity with only required fields', async () => {
      const activity = await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET'
      });

      expect(activity).toBeDefined();
      expect(activity.usuario_id).toBe(testUserId);
      expect(activity.http_method).toBe('GET');
      expect(activity.table_name).toBeNull();
      expect(activity.table_id).toBeNull();
      expect(activity.sessao_detail_id).toBeNull();
    });

    it('should log multiple activities for the same user', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'post',
        tableId: '1'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'PUT',
        endpoint: 'post',
        tableId: '1'
      });

      const activities = await prisma.userActivityLog.findMany({
        where: { usuario_id: testUserId }
      });

      expect(activities).toHaveLength(2);
    });

    it('should throw error for invalid user ID', async () => {
      await expect(
        ActivityLogService.logActivity({
          usuarioId: 'invalid-uuid-string', // Invalid ID
          httpMethod: 'GET'
        })
      ).rejects.toThrow();
    });
  });

  describe('getActivitiesByUser', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'post',
        tableId: '1',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'PUT',
        endpoint: 'post',
        tableId: '2',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'DELETE',
        endpoint: 'post',
        tableId: '3',
        statusCode: 204
      });
    });

    it('should get all activities for a user', async () => {
      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0) as any[];

      expect(activities.length).toBe(3);
      expect(activities[0].usuario_id).toBe(testUserId);
      expect(activities[0].usuario).toBeDefined();
      expect(activities[0].usuario.email).toContain('activitytest1');
      expect(activities[0].usuario.usuario_nomes).toHaveLength(1);
      expect(activities[0].usuario.usuario_nomes[0].nome).toBe('Activity Test User 1');
    });

    it('should respect limit parameter', async () => {
      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 2, 0);
      expect(activities.length).toBe(2);
    });

    it('should respect offset parameter', async () => {
      const activitiesPage1 = await ActivityLogService.getActivitiesByUser(testUserId, 2, 0);
      const activitiesPage2 = await ActivityLogService.getActivitiesByUser(testUserId, 2, 2);

      expect(activitiesPage1.length).toBe(2);
      expect(activitiesPage2.length).toBe(1);
      expect(activitiesPage1[0].id).not.toBe(activitiesPage2[0].id);
    });

    it('should order activities by timestamp descending', async () => {
      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0);

      expect(activities.length).toBeGreaterThan(1);
      for (let i = 0; i < activities.length - 1; i++) {
        expect(activities[i].timestamp.getTime()).toBeGreaterThanOrEqual(
          activities[i + 1].timestamp.getTime()
        );
      }
    });

    it('should return empty array for user with no activities', async () => {
      const activities = await ActivityLogService.getActivitiesByUser(testUserId2, 10, 0);
      expect(activities).toHaveLength(0);
    });

    it('should include session detail when available', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: '/auth/login',
        sessaoDetailId: testSessionDetailId
      });

      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0) as any[];
      const loginActivity = activities.find(a => a.http_method === 'POST' && a.endpoint === '/auth/login');

      expect(loginActivity).toBeDefined();
      expect(loginActivity!.sessao_detail_id).toBe(testSessionDetailId);
    });
  });

  describe('getActivitiesBySession', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'post',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'imagem'
      });
    });

    it('should get all activities for a session', async () => {
      const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId);

      expect(activities.length).toBe(3);
      activities.forEach(activity => {
        expect(activity.sessao_detail_id).toBe(testSessionDetailId);
      });
    });

    it('should order activities by timestamp ascending', async () => {
      const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId);

      expect(activities.length).toBeGreaterThan(1);
      for (let i = 0; i < activities.length - 1; i++) {
        expect(activities[i].timestamp.getTime()).toBeLessThanOrEqual(
          activities[i + 1].timestamp.getTime()
        );
      }
    });

    it('should include usuario data', async () => {
      const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId) as any[];

      expect(activities[0].usuario).toBeDefined();
      expect(activities[0].usuario.id).toBe(testUserId);
      expect(activities[0].usuario.usuario_nomes).toHaveLength(1);
    });
  });

  describe('getActivitiesWithFilters', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: '/api/posts',
        tableName: 'post',
        tableId: '100',
        statusCode: 201
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: '/api/posts/100',
        tableName: 'post',
        tableId: '100',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'DELETE',
        endpoint: '/api/posts/100',
        tableName: 'post',
        tableId: '100',
        statusCode: 204
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId2,
        httpMethod: 'GET',
        endpoint: '/api/imagens/50',
        tableName: 'imagem',
        tableId: '50',
        statusCode: 200
      });
    });

    it('should filter by user ID', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        usuarioId: testUserId
      });

      expect(activities.length).toBe(3);
      activities.forEach(activity => {
        expect(activity.usuario_id).toBe(testUserId);
      });
    });

    it('should filter by HTTP method', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        httpMethod: 'GET'
      });

      expect(activities.length).toBeGreaterThanOrEqual(2);
      activities.forEach(activity => {
        expect(activity.http_method).toBe('GET');
      });
    });

    it('should filter by endpoint', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        endpoint: '/api/posts'
      });

      expect(activities.length).toBeGreaterThanOrEqual(1);
      activities.forEach(activity => {
        expect(activity.endpoint).toContain('/api/posts');
      });
    });

    it('should combine multiple filters', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        usuarioId: testUserId,
        httpMethod: 'POST'
      });

      expect(activities.length).toBeGreaterThanOrEqual(1);
      expect(activities[0].usuario_id).toBe(testUserId);
      expect(activities[0].http_method).toBe('POST');
    });
  });

  // Note: getSuspiciousActivities tests removed - method not implemented

  describe('getUserActivityStats', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/posts',   statusCode: 200 });
      await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/posts',   statusCode: 200 });
      await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'POST', endpoint: '/api/posts',   statusCode: 201 });
      await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'PUT',  endpoint: '/api/imagens', statusCode: 200 });
      await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'POST', endpoint: '/api/error',   statusCode: 500 });
    });

    it('should return the full stats shape', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats).toBeDefined();
      expect(stats.periodDays).toBe(30);
      expect(stats.periodStart).toBeInstanceOf(Date);
      expect(stats.httpActivity).toBeDefined();
      expect(stats.loginAttempts).toBeDefined();
      expect(stats.twoFactorAttempts).toBeDefined();
      expect(stats.passwordResetAttempts).toBeDefined();
      expect(stats.lockouts).toBeDefined();
      expect(stats.suspiciousDeviceEvents).toBeDefined();
    });

    it('should count HTTP activity correctly', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.httpActivity.total).toBe(5);
      expect(stats.httpActivity.methodCounts['GET']).toBe(2);
      expect(stats.httpActivity.methodCounts['POST']).toBe(2);
      expect(stats.httpActivity.methodCounts['PUT']).toBe(1);
      expect(stats.httpActivity.endpointCounts['/api/posts']).toBe(3);
      expect(stats.httpActivity.endpointCounts['/api/imagens']).toBe(1);
      expect(stats.httpActivity.firstAt).toBeInstanceOf(Date);
      expect(stats.httpActivity.lastAt).toBeInstanceOf(Date);
    });

    it('should return zero security counts when no security events exist', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.loginAttempts.total).toBe(0);
      expect(stats.loginAttempts.successfulCount).toBe(0);
      expect(stats.loginAttempts.failedCount).toBe(0);
      expect(stats.loginAttempts.lastSuccessAt).toBeNull();
      expect(stats.twoFactorAttempts.total).toBe(0);
      expect(stats.passwordResetAttempts.total).toBe(0);
      expect(stats.lockouts.count).toBe(0);
      expect(stats.suspiciousDeviceEvents.count).toBe(0);
    });

    it('should count login attempts correctly', async () => {
      await prisma.loginAttempt.create({
        data: { usuario_id: testUserId, email: `activitytest1-${testUserId}@example.com`, success: true }
      });
      await prisma.loginAttempt.create({
        data: { usuario_id: testUserId, email: `activitytest1-${testUserId}@example.com`, success: false, failure_reason: 'wrong_password' }
      });
      await prisma.loginAttempt.create({
        data: { usuario_id: testUserId, email: `activitytest1-${testUserId}@example.com`, success: false, failure_reason: 'account_locked' }
      });

      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.loginAttempts.total).toBe(3);
      expect(stats.loginAttempts.successfulCount).toBe(1);
      expect(stats.loginAttempts.failedCount).toBe(2);
      expect(stats.loginAttempts.lastSuccessAt).toBeInstanceOf(Date);
      expect(stats.loginAttempts.lastFailureAt).toBeInstanceOf(Date);
      // lastFailureReason is from the most recent failure (account_locked was inserted last)
      expect(stats.loginAttempts.lastFailureReason).toBe('account_locked');

      await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUserId } });
    });

    it('should count 2FA attempts correctly', async () => {
      await prisma.twoFactorAttempt.create({
        data: { usuario_id: testUserId, attempt_type: 'totp', success: true }
      });
      await prisma.twoFactorAttempt.create({
        data: { usuario_id: testUserId, attempt_type: 'totp', success: false, failure_reason: 'invalid_code' }
      });

      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.twoFactorAttempts.total).toBe(2);
      expect(stats.twoFactorAttempts.successfulCount).toBe(1);
      expect(stats.twoFactorAttempts.failedCount).toBe(1);
      expect(stats.twoFactorAttempts.lastFailureReason).toBe('invalid_code');

      await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUserId } });
    });

    it('should count lockouts correctly', async () => {
      await prisma.usuarioLockout.create({
        data: {
          usuario_id: testUserId,
          locked_until: new Date(Date.now() + 60 * 60 * 1000),
          failed_attempts_count: 5
        }
      });

      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.lockouts.count).toBe(1);
      expect(stats.lockouts.lastLockedAt).toBeInstanceOf(Date);
      expect(stats.lockouts.lastLockedUntil).toBeInstanceOf(Date);

      await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUserId } });
    });

    it('should return zero http activity for user with no logs', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId2, 30);

      expect(stats.httpActivity.total).toBe(0);
      expect(stats.httpActivity.firstAt).toBeNull();
      expect(stats.httpActivity.lastAt).toBeNull();
    });
  });

  // Note: getResourceActivities tests removed - method deprecated

  describe('getActivityTimeline', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'post'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: 'post'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'imagem'
      });
    });

    it('should return timeline data grouped by day', async () => {
      const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);

      expect(Array.isArray(timeline)).toBeTruthy();
      expect(timeline.length).toBeGreaterThan(0);
      
      timeline.forEach(day => {
        expect(day).toHaveProperty('date');
        expect(day).toHaveProperty('count');
        expect(day).toHaveProperty('methods');
        expect(typeof day.count).toBe('number');
        expect(typeof day.methods).toBe('object');
      });
    });

    it('should count activities per day correctly', async () => {
      const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);

      const today = timeline.find(day => 
        day.date === new Date().toISOString().split('T')[0]
      );

      expect(today).toBeDefined();
      expect(today!.count).toBe(3);
    });

    it('should count HTTP methods per day', async () => {
      const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);

      const today = timeline.find(day => 
        day.date === new Date().toISOString().split('T')[0]
      );

      expect(today).toBeDefined();
      expect(today!.methods['GET']).toBe(2);
      expect(today!.methods['POST']).toBe(1);
    });
  });

  describe('cleanupOldLogs', () => {
    it('should delete logs older than specified days', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET'
      });

      const deletedCount = await ActivityLogService.cleanupOldLogs(90);
      
      expect(typeof deletedCount).toBe('number');
      expect(deletedCount).toBeGreaterThanOrEqual(0);
    });

    it('should not delete recent logs', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        
      });

      await ActivityLogService.cleanupOldLogs(90);

      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0);
      
      expect(activities.length).toBeGreaterThan(0);
    });
  });
});

// ---------------------------------------------------------------------------
// Controller helper unit tests (no DB required)
// ---------------------------------------------------------------------------

function makeReq(overrides: Partial<Request> = {}): Request {
  return {
    user: { id: 'user-uuid-123', email: 'test@example.com' },
    deviceDetailId: 'device-uuid-456',
    ip: '10.0.0.1',
    method: 'GET',
    originalUrl: '/api/posts',
    socket: { remoteAddress: '10.0.0.2' },
    ...overrides,
  } as unknown as Request;
}

describe('buildLogFromRequest', () => {
  it('should build a full ActivityLogInput from a request', () => {
    const req = makeReq();
    const entry = buildLogFromRequest(req, { statusCode: 200, tableName: 'post', tableId: 'p1' });

    expect(entry).not.toBeNull();
    expect(entry!.usuarioId).toBe('user-uuid-123');
    expect(entry!.deviceDetailId).toBe('device-uuid-456');
    expect(entry!.ipAddress).toBe('10.0.0.1');
    expect(entry!.httpMethod).toBe('GET');
    expect(entry!.endpoint).toBe('/api/posts');
    expect(entry!.statusCode).toBe(200);
    expect(entry!.tableName).toBe('post');
    expect(entry!.tableId).toBe('p1');
  });

  it('should return null when req.user is absent', () => {
    const req = makeReq({ user: undefined });
    expect(buildLogFromRequest(req)).toBeNull();
  });

  it('should fall back to socket.remoteAddress when req.ip is absent', () => {
    const req = makeReq({ ip: undefined });
    const entry = buildLogFromRequest(req);
    expect(entry!.ipAddress).toBe('10.0.0.2');
  });

  it('should set optional extra fields to null when not provided', () => {
    const req = makeReq();
    const entry = buildLogFromRequest(req);

    expect(entry!.statusCode).toBeNull();
    expect(entry!.tableName).toBeNull();
    expect(entry!.tableId).toBeNull();
  });

  it('should set deviceDetailId to null when absent on request', () => {
    const req = makeReq({ deviceDetailId: undefined });
    const entry = buildLogFromRequest(req);
    expect(entry!.deviceDetailId).toBeNull();
  });
});

describe('safeLog', () => {
  it('should not throw when req.user is absent', () => {
    const req = makeReq({ user: undefined });
    expect(() => safeLog(req)).not.toThrow();
  });

  it('should not throw when called with a valid request', () => {
    const req = makeReq();
    expect(() => safeLog(req, { statusCode: 201 })).not.toThrow();
  });
});
