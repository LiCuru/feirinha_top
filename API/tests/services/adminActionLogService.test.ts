import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { AdminActionLogService } from '../../src/services/security/adminActionLogService';

let adminA: string;
let adminB: string;
let targetUser: string;

beforeAll(async () => {
  const ts = Date.now();
  const [a, b, t] = await Promise.all([
    prisma.usuario.create({ data: { email: `aal-a-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `aal-b-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `aal-t-${ts}@test.com` } }),
  ]);
  adminA = a.id; adminB = b.id; targetUser = t.id;
});

afterAll(async () => {
  await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: [adminA, adminB] } } });
  await prisma.usuario.deleteMany({ where: { id: { in: [adminA, adminB, targetUser] } } });
});

describe('AdminActionLogService.record', () => {
  it('registra ação com admin, alvo, motivo, metadata e IP', async () => {
    await AdminActionLogService.record({
      adminId: adminA,
      action: 'lock_account',
      targetType: 'usuario',
      targetId: targetUser,
      reason: 'Tentativas suspeitas',
      metadata: { attempts: 7, source: 'dashboard' },
      ipAddress: '203.0.113.10',
    });

    const row = await prisma.adminActionLog.findFirst({
      where: { admin_id: adminA, action: 'lock_account', target_id: targetUser },
    });
    expect(row).not.toBeNull();
    expect(row!.target_type).toBe('usuario');
    expect(row!.reason).toBe('Tentativas suspeitas');
    expect(row!.metadata).toEqual({ attempts: 7, source: 'dashboard' });
    expect(row!.ip_address).toBe('203.0.113.10');
    expect(row!.created_at).toBeInstanceOf(Date);
  });

  it('campos opcionais ausentes viram null', async () => {
    await AdminActionLogService.record({ adminId: adminA, action: 'minimal_action' });

    const row = await prisma.adminActionLog.findFirst({
      where: { admin_id: adminA, action: 'minimal_action' },
    });
    expect(row).not.toBeNull();
    expect(row!.target_type).toBeNull();
    expect(row!.target_id).toBeNull();
    expect(row!.reason).toBeNull();
    expect(row!.metadata).toBeNull();
    expect(row!.ip_address).toBeNull();
  });

  it('é best-effort: falha no banco não propaga (admin inexistente viola FK)', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      AdminActionLogService.record({
        adminId: '00000000-0000-4000-8000-000000000000',
        action: 'ghost',
      })
    ).resolves.toBeUndefined();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

describe('AdminActionLogService.list', () => {
  beforeAll(async () => {
    await AdminActionLogService.record({ adminId: adminB, action: 'unblock_ip', targetType: 'ip', targetId: '198.51.100.1' });
    await AdminActionLogService.record({ adminId: adminB, action: 'disable_2fa', targetType: 'usuario', targetId: targetUser });
  });

  it('filtra por adminId', async () => {
    const rows = await AdminActionLogService.list({ adminId: adminB });
    expect(rows.length).toBe(2);
    expect(rows.every(r => r.admin_id === adminB)).toBe(true);
  });

  it('filtra por targetId (cruzando admins)', async () => {
    const rows = await AdminActionLogService.list({ targetId: targetUser });
    const admins = new Set(rows.map(r => r.admin_id));
    expect(admins.has(adminA)).toBe(true);
    expect(admins.has(adminB)).toBe(true);
    expect(rows.every(r => r.target_id === targetUser)).toBe(true);
  });

  it('combina adminId + targetId', async () => {
    const rows = await AdminActionLogService.list({ adminId: adminB, targetId: targetUser });
    expect(rows.length).toBe(1);
    expect(rows[0].action).toBe('disable_2fa');
  });

  it('ordena do mais recente para o mais antigo', async () => {
    const rows = await AdminActionLogService.list({ adminId: adminB });
    expect(rows[0].action).toBe('disable_2fa');
    expect(rows[1].action).toBe('unblock_ip');
    expect(rows[0].created_at.getTime()).toBeGreaterThanOrEqual(rows[1].created_at.getTime());
  });

  it('respeita limit e o clampa entre 1 e 200', async () => {
    const one = await AdminActionLogService.list({ adminId: adminB, limit: 1 });
    expect(one.length).toBe(1);

    const zero = await AdminActionLogService.list({ adminId: adminB, limit: 0 });
    expect(zero.length).toBe(1); // clamp para 1

    const spy = jest.spyOn(prisma.adminActionLog, 'findMany');
    await AdminActionLogService.list({ adminId: adminB, limit: 5000 });
    expect((spy.mock.calls[0][0] as any).take).toBe(200);
    spy.mockRestore();
  });
});
