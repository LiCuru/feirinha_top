import ActivityLogService, { buildLogFromRequest, safeLog } from '../../src/services/security/activityLogService';
import { prisma } from '../../src/prismaClient';
import { AuthenticatedRequest } from '../../src/middleware/sessionAuth';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

let testUserId: string;
let testUserId2: string;
let testSessionDetailId: string;

beforeAll(async () => {
  const ts = Date.now();
  const [user1, user2] = await Promise.all([
    prisma.usuario.create({ data: { email: `activitytest1-${ts}@example.com`, banned: false } }),
    prisma.usuario.create({ data: { email: `activitytest2-${ts}@example.com`, banned: false } }),
  ]);
  testUserId  = user1.id;
  testUserId2 = user2.id;

  await Promise.all([
    prisma.usuarioNome.create({ data: { usuario_id: testUserId,  nome: 'Activity Test User 1' } }),
    prisma.usuarioNome.create({ data: { usuario_id: testUserId2, nome: 'Activity Test User 2' } }),
  ]);

  const sd = await prisma.sessaoDetail.create({ data: { usuario_id: testUserId } });
  testSessionDetailId = sd.id;
});

afterAll(async () => {
  // Delete activity logs first (they hold FKs to tabela_modificada).
  await prisma.userActivityLog.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
  // Clean up tabela_modificada rows that were created for these users' logs.
  // (Only orphans — cascade is SET NULL so orphan check is a safety net.)
  await prisma.sessaoDetail.deleteMany({ where: { usuario_id: testUserId } });
  await prisma.usuarioLockout.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
  await prisma.twoFactorAttempt.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
  await prisma.loginAttempt.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
  await prisma.usuarioNome.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
  await prisma.usuario.deleteMany({ where: { id: { in: [testUserId, testUserId2] } } });
});

beforeEach(async () => {
  await prisma.userActivityLog.deleteMany({
    where: { OR: [{ usuario_id: testUserId }, { usuario_id: testUserId2 }] },
  });
});

// ─── logActivity ──────────────────────────────────────────────────────────────

describe('logActivity', () => {
  it('logs a basic activity with no touched tables', async () => {
    const result = await ActivityLogService.logActivity({
      usuarioId:  testUserId,
      httpMethod: 'GET',
      endpoint:   '/api/posts',
      statusCode: 200,
    });

    expect(result).not.toBeNull();

    const rows = await prisma.userActivityLog.findMany({ where: { usuario_id: testUserId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].http_method).toBe('GET');
    expect(rows[0].endpoint).toBe('/api/posts');
    expect(rows[0].status_code).toBe(200);
    expect(rows[0].tabela_modificada_id).toBeNull();
  });

  it('logs one row per unique touched table', async () => {
    await ActivityLogService.logActivity({
      usuarioId:  testUserId,
      httpMethod: 'POST',
      endpoint:   '/api/compras',
      statusCode: 201,
      touchedTables: [
        { tableName: 'compra',         rowId: null, operation: 'create' },
        { tableName: 'compra_produto', rowId: null, operation: 'create' },
      ],
    });

    const rows = await prisma.userActivityLog.findMany({ where: { usuario_id: testUserId } });
    // Two unique tables → two log rows
    expect(rows).toHaveLength(2);
    // Both should share the same endpoint
    expect(rows.every(r => r.endpoint === '/api/compras')).toBe(true);
    // Each has a tabela_modificada link
    expect(rows.every(r => r.tabela_modificada_id !== null)).toBe(true);
  });

  it('deduplicates identical (tableName, rowId) pairs', async () => {
    await ActivityLogService.logActivity({
      usuarioId:  testUserId,
      httpMethod: 'PUT',
      endpoint:   '/api/posts/1',
      statusCode: 200,
      touchedTables: [
        { tableName: 'post', rowId: null, operation: 'update' },
        { tableName: 'post', rowId: null, operation: 'update' }, // duplicate
      ],
    });

    const rows = await prisma.userActivityLog.findMany({ where: { usuario_id: testUserId } });
    // Deduplicated → one row
    expect(rows).toHaveLength(1);
  });

  it('links tabela_modificada → tabela for known table names', async () => {
    await ActivityLogService.logActivity({
      usuarioId:     testUserId,
      httpMethod:    'POST',
      endpoint:      '/auth/login',
      statusCode:    401,
      touchedTables: [{ tableName: 'login_attempt', rowId: null, operation: 'create' }],
    });

    const rows = await prisma.userActivityLog.findMany({
      where: { usuario_id: testUserId },
      include: { tabela_modificada: { include: { tabela: true } } },
    }) as any[];

    expect(rows).toHaveLength(1);
    expect(rows[0].tabela_modificada).not.toBeNull();
    expect(rows[0].tabela_modificada.tabela.nome).toBe('login_attempt');
  });

  it('stores sessaoDetailId when provided', async () => {
    await ActivityLogService.logActivity({
      usuarioId:      testUserId,
      httpMethod:     'POST',
      endpoint:       '/auth/login',
      sessaoDetailId: testSessionDetailId,
    });

    const rows = await prisma.userActivityLog.findMany({ where: { usuario_id: testUserId } });
    expect(rows[0].sessao_detail_id).toBe(testSessionDetailId);
  });

  it('throws for an invalid user UUID', async () => {
    await expect(
      ActivityLogService.logActivity({ usuarioId: 'not-a-uuid', httpMethod: 'GET' })
    ).rejects.toThrow();
  });
});

// ─── getActivitiesByUser ──────────────────────────────────────────────────────

// 2026-11-28: a linha do login saía sem sessão (o login cria a sessão, e
// ninguém passava o id dela para o registro).
describe('logAuthenticatedAction — o login grava a sessão que acabou de criar', () => {
  it('grava sessao_id quando quem chama informa a sessão; sem ela, fica nulo', async () => {
    const { SecureSessionService } = await import('../../src/services/auth/sessionServiceSecure');
    const { logAuthenticatedAction } = await import('../../src/middleware/activityLogger');
    const { sessionId } = await SecureSessionService.createSession(testUserId2, { userAgent: 'jest-activity' } as any);
    const req = { method: 'POST', path: '/auth/login', headers: {}, socket: {}, connection: {} } as any;

    await logAuthenticatedAction(testUserId2, req, 200, { sessaoId: sessionId });
    await logAuthenticatedAction(testUserId2, req, 200);

    const linhas = await prisma.userActivityLog.findMany({
      where: { usuario_id: testUserId2, endpoint: '/auth/login' }, orderBy: { timestamp: 'asc' }, select: { sessao_id: true },
    });
    expect(linhas.map((l) => l.sessao_id)).toEqual([sessionId, null]);
    await prisma.sessao.deleteMany({ where: { id: sessionId } });
  });
});

describe('getActivitiesByUser', () => {
  beforeEach(async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',    endpoint: '/api/posts',   statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'PUT',    endpoint: '/api/posts/1', statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'DELETE', endpoint: '/api/posts/1', statusCode: 204 });
  });

  it('returns all activities for the user', async () => {
    const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0) as any[];
    expect(activities.length).toBe(3);
    expect(activities[0].usuario.email).toContain('activitytest1');
    expect(activities[0].usuario.usuario_nomes[0].nome).toBe('Activity Test User 1');
  });

  it('respects limit', async () => {
    const activities = await ActivityLogService.getActivitiesByUser(testUserId, 2, 0);
    expect(activities.length).toBe(2);
  });

  it('respects offset for pagination', async () => {
    const page1 = await ActivityLogService.getActivitiesByUser(testUserId, 2, 0);
    const page2 = await ActivityLogService.getActivitiesByUser(testUserId, 2, 2);
    expect(page1).toHaveLength(2);
    expect(page2).toHaveLength(1);
    expect(page1[0].id).not.toBe(page2[0].id);
  });

  it('orders by timestamp descending', async () => {
    const activities = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0);
    for (let i = 0; i < activities.length - 1; i++) {
      expect(activities[i].timestamp.getTime()).toBeGreaterThanOrEqual(
        activities[i + 1].timestamp.getTime()
      );
    }
  });

  it('returns empty array for user with no activities', async () => {
    const activities = await ActivityLogService.getActivitiesByUser(testUserId2, 10, 0);
    expect(activities).toHaveLength(0);
  });
});

// ─── getActivitiesBySession ───────────────────────────────────────────────────

describe('getActivitiesBySession', () => {
  beforeEach(async () => {
    for (let i = 0; i < 3; i++) {
      await ActivityLogService.logActivity({
        usuarioId:      testUserId,
        httpMethod:     i === 0 ? 'POST' : 'GET',
        endpoint:       i === 0 ? '/auth/login' : '/api/posts',
        sessaoDetailId: testSessionDetailId,
      });
    }
    // One log without the session (should NOT appear)
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET', endpoint: '/api/imagens' });
  });

  it('returns only activities for the given session', async () => {
    const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId);
    expect(activities.length).toBe(3);
    activities.forEach(a => expect(a.sessao_detail_id).toBe(testSessionDetailId));
  });

  it('orders by timestamp ascending', async () => {
    const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId);
    for (let i = 0; i < activities.length - 1; i++) {
      expect(activities[i].timestamp.getTime()).toBeLessThanOrEqual(
        activities[i + 1].timestamp.getTime()
      );
    }
  });

  it('includes usuario data', async () => {
    const activities = await ActivityLogService.getActivitiesBySession(testSessionDetailId) as any[];
    expect(activities[0].usuario.id).toBe(testUserId);
  });
});

// ─── getActivitiesWithFilters ─────────────────────────────────────────────────

describe('getActivitiesWithFilters', () => {
  beforeEach(async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId,  httpMethod: 'POST',   endpoint: '/api/posts',   statusCode: 201 });
    await ActivityLogService.logActivity({ usuarioId: testUserId,  httpMethod: 'GET',    endpoint: '/api/posts',   statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId,  httpMethod: 'DELETE', endpoint: '/api/posts/1', statusCode: 204 });
    await ActivityLogService.logActivity({ usuarioId: testUserId2, httpMethod: 'GET',    endpoint: '/api/imagens', statusCode: 200 });
  });

  it('filters by usuarioId', async () => {
    const activities = await ActivityLogService.getActivitiesWithFilters({ usuarioId: testUserId });
    expect(activities.length).toBe(3);
    activities.forEach(a => expect(a.usuario_id).toBe(testUserId));
  });

  it('filters by httpMethod', async () => {
    const activities = await ActivityLogService.getActivitiesWithFilters({ httpMethod: 'GET' });
    expect(activities.length).toBeGreaterThanOrEqual(2);
    activities.forEach(a => expect(a.http_method).toBe('GET'));
  });

  it('filters by endpoint (partial match)', async () => {
    const activities = await ActivityLogService.getActivitiesWithFilters({ endpoint: '/api/posts' });
    expect(activities.length).toBeGreaterThanOrEqual(1);
    activities.forEach(a => expect(a.endpoint).toContain('/api/posts'));
  });

  it('combines multiple filters', async () => {
    const activities = await ActivityLogService.getActivitiesWithFilters({
      usuarioId: testUserId, httpMethod: 'POST',
    });
    expect(activities.length).toBeGreaterThanOrEqual(1);
    expect(activities[0].usuario_id).toBe(testUserId);
    expect(activities[0].http_method).toBe('POST');
  });
});

// ─── Security-event activity logs (new) ───────────────────────────────────────

describe('logActivity — security event logging', () => {
  it('logs a failed login attempt referencing login_attempt table', async () => {
    // Simulate how LoginAttemptService now calls logActivity on failure
    const attempt = await prisma.loginAttempt.create({
      data: { usuario_id: testUserId, email: 'x@example.com', success: false, failure_reason: 'Invalid password' },
    });

    await ActivityLogService.logActivity({
      usuarioId:     testUserId,
      ipAddress:     '1.2.3.4',
      httpMethod:    'POST',
      endpoint:      '/auth/login',
      statusCode:    401,
      touchedTables: [{ tableName: 'login_attempt', rowId: attempt.id, operation: 'create' }],
    });

    const rows = await prisma.userActivityLog.findMany({
      where:   { usuario_id: testUserId, status_code: 401 },
      include: { tabela_modificada: { include: { tabela: true } } },
    }) as any[];

    expect(rows).toHaveLength(1);
    expect(rows[0].tabela_modificada.tabela.nome).toBe('login_attempt');
    expect(rows[0].tabela_modificada.id_na_tabela_modificada).toBe(attempt.id);
    expect(rows[0].ip_address).toBe('1.2.3.4');

    await prisma.loginAttempt.delete({ where: { id: attempt.id } });
  });

  it('logs an account lockout referencing usuario_lockout table with status 429', async () => {
    const lockout = await prisma.usuarioLockout.create({
      data: { usuario_id: testUserId, locked_until: new Date(Date.now() + 60_000) },
    });

    await ActivityLogService.logActivity({
      usuarioId:     testUserId,
      httpMethod:    'POST',
      endpoint:      '/auth/login',
      statusCode:    429,
      touchedTables: [{ tableName: 'usuario_lockout', rowId: lockout.id, operation: 'create' }],
    });

    const rows = await prisma.userActivityLog.findMany({
      where:   { usuario_id: testUserId, status_code: 429 },
      include: { tabela_modificada: { include: { tabela: true } } },
    }) as any[];

    expect(rows).toHaveLength(1);
    expect(rows[0].tabela_modificada.tabela.nome).toBe('usuario_lockout');
    expect(rows[0].status_code).toBe(429);

    await prisma.usuarioLockout.delete({ where: { id: lockout.id } });
  });

  it('logs a failed 2FA attempt referencing two_factor_attempt table', async () => {
    const tfa = await prisma.twoFactorAttempt.create({
      data: { usuario_id: testUserId, attempt_type: 'login', success: false, failure_reason: 'Invalid 2FA token' },
    });

    await ActivityLogService.logActivity({
      usuarioId:     testUserId,
      httpMethod:    'POST',
      endpoint:      '/auth/2fa/verify-login',
      statusCode:    401,
      touchedTables: [{ tableName: 'two_factor_attempt', rowId: tfa.id, operation: 'create' }],
    });

    const rows = await prisma.userActivityLog.findMany({
      where:   { usuario_id: testUserId, endpoint: '/auth/2fa/verify-login' },
      include: { tabela_modificada: { include: { tabela: true } } },
    }) as any[];

    expect(rows).toHaveLength(1);
    expect(rows[0].tabela_modificada.tabela.nome).toBe('two_factor_attempt');

    await prisma.twoFactorAttempt.delete({ where: { id: tfa.id } });
  });

  it('logs a password reset attempt referencing password_reset_attempt table', async () => {
    const pra = await prisma.passwordResetAttempt.create({
      data: { usuario_id: testUserId, email: 'x@example.com', success: false, failure_reason: 'password_reused' },
    });

    await ActivityLogService.logActivity({
      usuarioId:     testUserId,
      httpMethod:    'POST',
      endpoint:      '/auth/reset-password',
      statusCode:    400,
      touchedTables: [{ tableName: 'password_reset_attempt', rowId: pra.id, operation: 'create' }],
    });

    const rows = await prisma.userActivityLog.findMany({
      where:   { usuario_id: testUserId, endpoint: '/auth/reset-password' },
      include: { tabela_modificada: { include: { tabela: true } } },
    }) as any[];

    expect(rows).toHaveLength(1);
    expect(rows[0].tabela_modificada.tabela.nome).toBe('password_reset_attempt');
    expect(rows[0].status_code).toBe(400);

    await prisma.passwordResetAttempt.delete({ where: { id: pra.id } });
  });
});

// ─── getUserActivityStats ─────────────────────────────────────────────────────

describe('getUserActivityStats', () => {
  beforeEach(async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/posts',   statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/posts',   statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'POST', endpoint: '/api/posts',   statusCode: 201 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'PUT',  endpoint: '/api/imagens', statusCode: 200 });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'POST', endpoint: '/api/error',   statusCode: 500 });
  });

  it('returns the full stats shape', async () => {
    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.periodDays).toBe(30);
    expect(stats.periodStart).toBeInstanceOf(Date);
    expect(stats.httpActivity).toBeDefined();
    expect(stats.loginAttempts).toBeDefined();
    expect(stats.twoFactorAttempts).toBeDefined();
    expect(stats.passwordResetAttempts).toBeDefined();
    expect(stats.lockouts).toBeDefined();
    expect(stats.suspiciousDeviceEvents).toBeDefined();
  });

  it('counts HTTP activity correctly', async () => {
    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.httpActivity.total).toBe(5);
    expect(stats.httpActivity.methodCounts['GET']).toBe(2);
    expect(stats.httpActivity.methodCounts['POST']).toBe(2);
    expect(stats.httpActivity.methodCounts['PUT']).toBe(1);
    expect(stats.httpActivity.endpointCounts['/api/posts']).toBe(3);
  });

  it('returns zero security counts when no security events exist', async () => {
    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.loginAttempts.total).toBe(0);
    expect(stats.twoFactorAttempts.total).toBe(0);
    expect(stats.passwordResetAttempts.total).toBe(0);
    expect(stats.lockouts.count).toBe(0);
  });

  it('counts login attempts correctly', async () => {
    await prisma.loginAttempt.create({ data: { usuario_id: testUserId, email: 'x@test.com', success: true } });
    await prisma.loginAttempt.create({ data: { usuario_id: testUserId, email: 'x@test.com', success: false, failure_reason: 'wrong_password' } });
    await prisma.loginAttempt.create({ data: { usuario_id: testUserId, email: 'x@test.com', success: false, failure_reason: 'account_locked' } });

    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.loginAttempts.total).toBe(3);
    expect(stats.loginAttempts.successfulCount).toBe(1);
    expect(stats.loginAttempts.failedCount).toBe(2);
    expect(stats.loginAttempts.lastSuccessAt).toBeInstanceOf(Date);
    expect(stats.loginAttempts.lastFailureReason).toBe('account_locked');

    await prisma.loginAttempt.deleteMany({ where: { usuario_id: testUserId } });
  });

  it('counts 2FA attempts correctly', async () => {
    await prisma.twoFactorAttempt.create({ data: { usuario_id: testUserId, attempt_type: 'totp', success: true } });
    await prisma.twoFactorAttempt.create({ data: { usuario_id: testUserId, attempt_type: 'totp', success: false, failure_reason: 'invalid_code' } });

    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.twoFactorAttempts.total).toBe(2);
    expect(stats.twoFactorAttempts.successfulCount).toBe(1);
    expect(stats.twoFactorAttempts.failedCount).toBe(1);
    expect(stats.twoFactorAttempts.lastFailureReason).toBe('invalid_code');

    await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: testUserId } });
  });

  it('counts lockouts correctly', async () => {
    await prisma.usuarioLockout.create({
      data: { usuario_id: testUserId, locked_until: new Date(Date.now() + 3_600_000) },
    });

    const stats = await ActivityLogService.getUserActivityStats(testUserId, 30);
    expect(stats.lockouts.count).toBe(1);
    expect(stats.lockouts.lastLockedAt).toBeInstanceOf(Date);

    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: testUserId } });
  });

  it('returns zero http activity for user with no logs', async () => {
    const stats = await ActivityLogService.getUserActivityStats(testUserId2, 30);
    expect(stats.httpActivity.total).toBe(0);
    expect(stats.httpActivity.firstAt).toBeNull();
  });
});

// ─── getActivityTimeline ──────────────────────────────────────────────────────

describe('getActivityTimeline', () => {
  beforeEach(async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/posts'  });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'POST', endpoint: '/api/posts'  });
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET',  endpoint: '/api/imagens' });
  });

  it('returns timeline data grouped by day', async () => {
    const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);
    expect(Array.isArray(timeline)).toBe(true);
    expect(timeline.length).toBeGreaterThan(0);
    timeline.forEach(day => {
      expect(day).toHaveProperty('date');
      expect(day).toHaveProperty('count');
      expect(day).toHaveProperty('methods');
    });
  });

  it('counts activities and methods for today', async () => {
    const timeline = await ActivityLogService.getActivityTimeline(testUserId, 7);
    const today = timeline.find(d => d.date === new Date().toISOString().split('T')[0]);
    expect(today).toBeDefined();
    expect(today!.count).toBe(3);
    expect(today!.methods['GET']).toBe(2);
    expect(today!.methods['POST']).toBe(1);
  });
});

// ─── cleanupOldLogs ───────────────────────────────────────────────────────────

describe('cleanupOldLogs', () => {
  it('returns a number', async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET' });
    const deleted = await ActivityLogService.cleanupOldLogs(90);
    expect(typeof deleted).toBe('number');
    expect(deleted).toBeGreaterThanOrEqual(0);
  });

  it('does not delete recent logs', async () => {
    await ActivityLogService.logActivity({ usuarioId: testUserId, httpMethod: 'GET' });
    await ActivityLogService.cleanupOldLogs(90);
    const remaining = await ActivityLogService.getActivitiesByUser(testUserId, 10, 0);
    expect(remaining.length).toBeGreaterThan(0);
  });
});

// ─── buildLogFromRequest ──────────────────────────────────────────────────────

function makeReq(overrides: Partial<AuthenticatedRequest> = {}): AuthenticatedRequest {
  return {
    user: { id: 'user-uuid-123', email: 'test@example.com' },
    deviceDetailId: 'device-uuid-456',
    ip: '10.0.0.1',
    method: 'GET',
    originalUrl: '/api/posts',
    socket: { remoteAddress: '10.0.0.2' },
    ...overrides,
  } as unknown as AuthenticatedRequest;
}

describe('buildLogFromRequest', () => {
  it('builds a valid ActivityLogInput from a request', () => {
    const entry = buildLogFromRequest(makeReq(), { statusCode: 200 });
    expect(entry).not.toBeNull();
    expect(entry!.usuarioId).toBe('user-uuid-123');
    expect(entry!.deviceDetailId).toBe('device-uuid-456');
    expect(entry!.ipAddress).toBe('10.0.0.1');
    expect(entry!.httpMethod).toBe('GET');
    expect(entry!.endpoint).toBe('/api/posts');
    expect(entry!.statusCode).toBe(200);
  });

  it('returns null when req.user is absent', () => {
    expect(buildLogFromRequest(makeReq({ user: undefined }))).toBeNull();
  });

  it('falls back to socket.remoteAddress when req.ip is absent', () => {
    const entry = buildLogFromRequest(makeReq({ ip: undefined }));
    expect(entry!.ipAddress).toBe('10.0.0.2');
  });

  it('sets optional fields to null when not provided', () => {
    const entry = buildLogFromRequest(makeReq());
    expect(entry!.statusCode).toBeNull();
    expect(entry!.touchedTables).toBeUndefined();
  });

  it('sets deviceDetailId to null when absent on request', () => {
    const entry = buildLogFromRequest(makeReq({ deviceDetailId: undefined } as any));
    expect(entry!.deviceDetailId).toBeNull();
  });
});

describe('safeLog', () => {
  it('does not throw when req.user is absent', () => {
    expect(() => safeLog(makeReq({ user: undefined }))).not.toThrow();
  });

  it('does not throw with a valid request', () => {
    expect(() => safeLog(makeReq(), { statusCode: 201 })).not.toThrow();
  });
});
