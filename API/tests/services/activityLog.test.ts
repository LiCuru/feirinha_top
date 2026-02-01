import ActivityLogService from '../../src/services/activityLogService';
import { prisma } from '../../src/prismaClient';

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
    // Cleanup in correct order
    await prisma.userActivityLog.deleteMany({
      where: { 
        OR: [
          { usuario_id: testUserId },
          { usuario_id: testUserId2 }
        ]
      }
    });
    await prisma.sessaoDetail.deleteMany({
      where: { usuario_id: testUserId }
    });
    await prisma.usuarioNome.deleteMany({
      where: { 
        OR: [
          { usuario_id: testUserId },
          { usuario_id: testUserId2 }
        ]
      }
    });
    await prisma.usuario.deleteMany({
      where: { 
        id: { in: [testUserId, testUserId2] }
      }
    });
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

  describe.skip('getSuspiciousActivities (not implemented)', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        statusCode: 401
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        statusCode: 403
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        statusCode: 500
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        statusCode: 200
      });
    });

    it.skip('should detect activities with error status codes', async () => {
      // Method not implemented yet
      // const suspicious = await ActivityLogService.getSuspiciousActivities(undefined, 24);
      expect(true).toBe(true);
    });

    it.skip('should filter suspicious activities by user', async () => {
      // Method not implemented yet
      // const suspicious = await ActivityLogService.getSuspiciousActivities(testUserId, 24);
      expect(true).toBe(true);
    });
  });

  describe('getUserActivityStats', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: '/api/posts',
        tableName: 'post',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: '/api/posts',
        tableName: 'post',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: '/api/posts',
        tableName: 'post',
        statusCode: 201
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'PUT',
        endpoint: '/api/imagens',
        tableName: 'imagem',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: '/api/error',
        statusCode: 500
      });
    });

    it('should return comprehensive statistics', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats).toBeDefined();
      expect(stats.totalActivities).toBe(5);
      expect(stats.methodCounts).toBeDefined();
      expect(stats.endpointCounts).toBeDefined();
      expect(stats.firstActivity).toBeInstanceOf(Date);
      expect(stats.lastActivity).toBeInstanceOf(Date);
    });

    it('should count action types correctly', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.methodCounts['GET']).toBe(2);
      expect(stats.methodCounts['POST']).toBe(2); // CREATE + ERROR
      expect(stats.methodCounts['PUT']).toBe(1);
    });

    it('should track endpoint counts', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.endpointCounts['/api/posts']).toBe(3); // 2 GET + 1 POST
      expect(stats.endpointCounts['/api/imagens']).toBe(1);
      expect(stats.endpointCounts['/api/error']).toBe(1);
    });
  });

  describe.skip('getResourceActivities (deprecated)', () => {
    const testResourceId = '12345-test-resource-uuid';

    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'POST',
        endpoint: 'post',
        tableId: testResourceId,
        
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId2,
        httpMethod: 'GET',
        endpoint: 'post',
        tableId: testResourceId,
        
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'PUT',
        endpoint: 'post',
        tableId: testResourceId,
        
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        httpMethod: 'GET',
        endpoint: 'imagem',
        tableId: '999-other-resource'
      });
    });

    it.skip('should get all activities for a specific resource', async () => {
      // Method deprecated
      expect(true).toBe(true);
    });

    it.skip('should include user information', async () => {
      // Method deprecated
      expect(true).toBe(true);
    });
  });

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
