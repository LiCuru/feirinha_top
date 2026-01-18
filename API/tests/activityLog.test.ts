import ActivityLogService from '../src/services/activityLogService';
import { prisma } from '../src/prismaClient';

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
        actionType: 'CREATE', // Not stored, but accepted for compatibility
        resourceType: 'post',
        resourceId: '123',
        urlPath: '/api/posts',
        httpMethod: 'POST',
        statusCode: 201,
        sessaoDetailId: testSessionDetailId
      });

      expect(activity).toBeDefined();
      expect(activity.usuario_id).toBe(testUserId);
      expect(activity.table_name).toBe('post');
      expect(activity.table_id).toBe('123');
      expect(activity.endpoint).toBe('/api/posts');
      expect(activity.http_method).toBe('POST');
      expect(activity.status_code).toBe(201);
      expect(activity.sessao_detail_id).toBe(testSessionDetailId);
      expect(activity.timestamp).toBeInstanceOf(Date);
    });

    it('should log activity with only required fields', async () => {
      const activity = await ActivityLogService.logActivity({
        usuarioId: testUserId,
        actionType: 'VIEW'
      });

      expect(activity).toBeDefined();
      expect(activity.usuario_id).toBe(testUserId);
      expect(activity.table_name).toBeNull();
      expect(activity.table_id).toBeNull();
      expect(activity.sessao_detail_id).toBeNull();
    });

    it('should log multiple activities for the same user', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '1',
        urlPath: '/api/posts/1',
        httpMethod: 'GET'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '1',
        urlPath: '/api/posts/1',
        httpMethod: 'PUT'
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
          actionType: 'VIEW'
        })
      ).rejects.toThrow();
    });
  });

  describe('getActivitiesByUser', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '1',
        urlPath: '/api/posts/1',
        httpMethod: 'GET',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '2',
        urlPath: '/api/posts/2',
        httpMethod: 'PUT',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '3',
        urlPath: '/api/posts/3',
        httpMethod: 'DELETE',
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
        expect(activities[i].timestamp!.getTime()).toBeGreaterThanOrEqual(
          activities[i + 1].timestamp!.getTime()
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
        urlPath: '/auth/login',
        httpMethod: 'POST',
        sessaoDetailId: testSessionDetailId
      });

      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0) as any[];
      const loginActivity = activities.find(a => a.endpoint === '/auth/login');

      expect(loginActivity).toBeDefined();
      expect(loginActivity!.sessao_detail).toBeDefined();
      expect(loginActivity!.sessao_detail!.id).toBe(testSessionDetailId);
    });
  });

  describe('getActivitiesBySession', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/auth/login',
        httpMethod: 'POST',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'GET',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/auth/logout',
        httpMethod: 'POST',
        sessaoDetailId: testSessionDetailId
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'imagem',
        urlPath: '/api/images',
        httpMethod: 'GET'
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
        expect(activities[i].timestamp!.getTime()).toBeLessThanOrEqual(
          activities[i + 1].timestamp!.getTime()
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
        resourceType: 'post',
        resourceId: '100',
        urlPath: '/api/posts',
        httpMethod: 'POST',
        statusCode: 201
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '100',
        urlPath: '/api/posts/100',
        httpMethod: 'GET',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: '100',
        urlPath: '/api/posts/100',
        httpMethod: 'DELETE',
        statusCode: 204
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId2,
        resourceType: 'imagem',
        resourceId: '50',
        urlPath: '/api/images/50',
        httpMethod: 'GET',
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

    it('should filter by resource type (table_name)', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        resourceType: 'post'
      });

      expect(activities.length).toBe(3);
      activities.forEach(activity => {
        expect(activity.table_name).toBe('post');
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

    it('should combine multiple filters', async () => {
      const activities = await ActivityLogService.getActivitiesWithFilters({
        usuarioId: testUserId,
        resourceType: 'post',
        httpMethod: 'POST'
      });

      expect(activities.length).toBe(1);
      expect(activities[0].usuario_id).toBe(testUserId);
      expect(activities[0].table_name).toBe('post');
      expect(activities[0].http_method).toBe('POST');
    });
  });

  describe('getSuspiciousActivities', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/auth/login',
        httpMethod: 'POST',
        statusCode: 401
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/admin',
        httpMethod: 'GET',
        statusCode: 403
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/posts',
        httpMethod: 'GET',
        statusCode: 500
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/posts',
        httpMethod: 'GET',
        statusCode: 200
      });
    });

    it('should detect activities with error status codes', async () => {
      const suspicious = await ActivityLogService.getSuspiciousActivities(undefined, 24);

      expect(suspicious.length).toBeGreaterThanOrEqual(3);
      suspicious.forEach(activity => {
        const hasErrorCode = activity.status_code && activity.status_code >= 400;
        expect(hasErrorCode).toBeTruthy();
      });
    });

    it('should filter suspicious activities by user', async () => {
      const suspicious = await ActivityLogService.getSuspiciousActivities(testUserId, 24);

      expect(suspicious.length).toBeGreaterThanOrEqual(3);
      suspicious.forEach(activity => {
        expect(activity.usuario_id).toBe(testUserId);
      });
    });
  });

  describe('getUserActivityStats', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'GET',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'GET',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'POST',
        statusCode: 201
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'imagem',
        urlPath: '/api/images',
        httpMethod: 'PUT',
        statusCode: 200
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/error',
        httpMethod: 'GET',
        statusCode: 500
      });
    });

    it('should return comprehensive statistics', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats).toBeDefined();
      expect(stats.totalActivities).toBe(5);
      expect(stats.httpMethods).toBeDefined();
      expect(stats.statusCodes).toBeDefined();
      expect(typeof stats.successRate).toBe('number');
      expect(stats.errorCount).toBeGreaterThanOrEqual(1);
      expect(stats.firstActivity).toBeInstanceOf(Date);
      expect(stats.lastActivity).toBeInstanceOf(Date);
    });

    it('should count HTTP methods correctly', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.httpMethods['GET']).toBe(3);
      expect(stats.httpMethods['POST']).toBe(1);
      expect(stats.httpMethods['PUT']).toBe(1);
    });

    it('should calculate success rate correctly', async () => {
      const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);

      expect(stats.successRate).toBe(80); // 4/5 = 80%
      expect(stats.errorCount).toBe(1);
    });
  });

  describe('getResourceActivities', () => {
    const testResourceId = '12345-test-resource-uuid';

    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: testResourceId,
        urlPath: '/api/posts',
        httpMethod: 'POST'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId2,
        resourceType: 'post',
        resourceId: testResourceId,
        urlPath: `/api/posts/${testResourceId}`,
        httpMethod: 'GET'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        resourceId: testResourceId,
        urlPath: `/api/posts/${testResourceId}`,
        httpMethod: 'PUT'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'imagem',
        resourceId: '999-other-resource',
        urlPath: '/api/images/999',
        httpMethod: 'GET'
      });
    });

    it('should get all activities for a specific resource', async () => {
      const activities = await ActivityLogService.getResourceActivities('post', testResourceId, 50);

      expect(activities.length).toBe(3);
      activities.forEach(activity => {
        expect(activity.table_name).toBe('post');
        expect(activity.table_id).toBe(testResourceId);
      });
    });

    it('should include user information', async () => {
      const activities = await ActivityLogService.getResourceActivities('post', testResourceId, 50) as any[];

      activities.forEach(activity => {
        expect(activity.usuario).toBeDefined();
        expect(activity.usuario.id).toBeDefined();
        expect(activity.usuario.email).toBeDefined();
        expect(activity.usuario.usuario_nomes).toHaveLength(1);
      });
    });
  });

  describe('getActivityTimeline', () => {
    beforeEach(async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'GET'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'post',
        urlPath: '/api/posts',
        httpMethod: 'POST'
      });

      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        resourceType: 'imagem',
        urlPath: '/api/images',
        httpMethod: 'GET'
      });
    });

    it('should return timeline data grouped by day', async () => {
      const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);

      expect(Array.isArray(timeline)).toBeTruthy();
      expect(timeline.length).toBeGreaterThan(0);
      
      timeline.forEach(day => {
        expect(day).toHaveProperty('date');
        expect(day).toHaveProperty('count');
        expect(day).toHaveProperty('actions');
        expect(typeof day.count).toBe('number');
        expect(typeof day.actions).toBe('object');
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
  });

  describe('cleanupOldLogs', () => {
    it('should delete logs older than specified days', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/test',
        httpMethod: 'GET'
      });

      const deletedCount = await ActivityLogService.cleanupOldLogs(90);
      
      expect(typeof deletedCount).toBe('number');
      expect(deletedCount).toBeGreaterThanOrEqual(0);
    });

    it('should not delete recent logs', async () => {
      await ActivityLogService.logActivity({
        usuarioId: testUserId,
        urlPath: '/api/test',
        httpMethod: 'GET',
        resourceType: 'test_resource'
      });

      await ActivityLogService.cleanupOldLogs(90);

      const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0);
      
      const recentActivity = activities.find(a => a.table_name === 'test_resource');
      expect(recentActivity).toBeDefined();
    });
  });
});
