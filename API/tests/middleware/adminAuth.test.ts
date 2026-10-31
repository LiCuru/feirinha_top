import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { requireAdmin, requireGrant, requireSecurityRead } from '../../src/middleware/adminAuth';

// ─── Fake req/res/next ────────────────────────────────────────────────────────

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = jest.fn((code: number) => { res.statusCode = code; return res; });
  res.json = jest.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

function makeReq(userId?: string) {
  return (userId ? { user: { id: userId } } : {}) as any;
}

async function run(mw: any, userId?: string, headers?: Record<string, string>) {
  const req = makeReq(userId);
  if (headers) req.headers = headers;
  const res = makeRes();
  const next = jest.fn();
  await mw(req, res, next);
  return { res, next };
}

// ─── Fixtures ─────────────────────────────────────────────────────────────────

let gerenciarUserId: string;   // seguranca/gerenciar
let visualizarUserId: string;  // seguranca/visualizar
let noGrantUserId: string;
let bannedAdminId: string;     // has gerenciar grant but banned
let revokedUserId: string;     // gerenciar grant soft-deleted
let ts: number;
let customFuncId: string;
let customAcessoId: string;

beforeAll(async () => {
  ts = Date.now();
  const [g, v, n, b, r] = await Promise.all([
    prisma.usuario.create({ data: { email: `aa-ger-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `aa-vis-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `aa-none-${ts}@test.com` } }),
    prisma.usuario.create({ data: { email: `aa-banned-${ts}@test.com`, banned: true } }),
    prisma.usuario.create({ data: { email: `aa-revoked-${ts}@test.com` } }),
  ]);
  gerenciarUserId = g.id; visualizarUserId = v.id; noGrantUserId = n.id;
  bannedAdminId = b.id; revokedUserId = r.id;

  const [seg, ger, vis] = await Promise.all([
    prisma.funcionalidade.findUniqueOrThrow({ where: { funcionalidade: 'seguranca' } }),
    prisma.acesso.findUniqueOrThrow({ where: { acesso: 'gerenciar' } }),
    prisma.acesso.findUniqueOrThrow({ where: { acesso: 'visualizar' } }),
  ]);

  const [cf, ca] = await Promise.all([
    prisma.funcionalidade.create({ data: { funcionalidade: `aa-func-${ts}` } }),
    prisma.acesso.create({ data: { acesso: `aa-acesso-${ts}` } }),
  ]);
  customFuncId = cf.id; customAcessoId = ca.id;

  await prisma.usuarioFuncionalidadeAcesso.createMany({
    data: [
      { usuario_id: gerenciarUserId,  funcionalidade_id: seg.id, acesso_id: ger.id, granted_by: gerenciarUserId },
      { usuario_id: visualizarUserId, funcionalidade_id: seg.id, acesso_id: vis.id, granted_by: gerenciarUserId },
      { usuario_id: bannedAdminId,    funcionalidade_id: seg.id, acesso_id: ger.id, granted_by: gerenciarUserId },
      { usuario_id: revokedUserId,    funcionalidade_id: seg.id, acesso_id: ger.id, granted_by: gerenciarUserId, deleted_at: new Date() },
      // custom pair for requireGrant
      { usuario_id: gerenciarUserId,  funcionalidade_id: cf.id,  acesso_id: ca.id,  granted_by: gerenciarUserId },
    ],
  });
});

afterAll(async () => {
  const ids = [gerenciarUserId, visualizarUserId, noGrantUserId, bannedAdminId, revokedUserId];
  await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: { in: ids } } });
  await prisma.funcionalidade.deleteMany({ where: { id: customFuncId } });
  await prisma.acesso.deleteMany({ where: { id: customAcessoId } });
  await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

// ─── requireAdmin ─────────────────────────────────────────────────────────────

describe('requireAdmin', () => {
  it('401 sem req.user', async () => {
    const { res, next } = await run(requireAdmin);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('401 quando o usuário não existe no banco', async () => {
    const { res, next } = await run(requireAdmin, '00000000-0000-4000-8000-000000000000');
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('403 sem grant seguranca/gerenciar', async () => {
    const { res, next } = await run(requireAdmin, noGrantUserId);
    expect(res.statusCode).toBe(403);
    expect(res.body.details).toContain('Permissão de administrador necessária');
    expect(next).not.toHaveBeenCalled();
  });

  it('403 com apenas seguranca/visualizar (leitura não basta para escrever)', async () => {
    const { res, next } = await run(requireAdmin, visualizarUserId);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('403 quando o grant foi revogado (deleted_at)', async () => {
    const { res, next } = await run(requireAdmin, revokedUserId);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('403 para usuário banido mesmo com grant', async () => {
    const { res, next } = await run(requireAdmin, bannedAdminId);
    expect(res.statusCode).toBe(403);
    expect(res.body.details).toContain('Usuário banido ou deletado');
    expect(next).not.toHaveBeenCalled();
  });

  it('next() com grant seguranca/gerenciar', async () => {
    const { res, next } = await run(requireAdmin, gerenciarUserId);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });
});

// ─── requireGrant ─────────────────────────────────────────────────────────────

describe('requireGrant(funcionalidade, acesso)', () => {
  it('401 sem req.user', async () => {
    const { res, next } = await run(requireGrant(`aa-func-${ts}`, `aa-acesso-${ts}`));
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('next() quando o usuário tem exatamente o par funcionalidade/acesso', async () => {
    const { res, next } = await run(requireGrant(`aa-func-${ts}`, `aa-acesso-${ts}`), gerenciarUserId);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('403 quando o usuário não tem o par', async () => {
    const { res, next } = await run(requireGrant(`aa-func-${ts}`, `aa-acesso-${ts}`), noGrantUserId);
    expect(res.statusCode).toBe(403);
    expect(res.body.details[0]).toContain(`aa-func-${ts}:aa-acesso-${ts}`);
    expect(next).not.toHaveBeenCalled();
  });

  it('403 quando tem a funcionalidade mas com outro acesso', async () => {
    // gerenciarUser tem seguranca/gerenciar, não seguranca/visualizar
    const { res, next } = await run(requireGrant('seguranca', 'visualizar'), gerenciarUserId);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('403 quando tem o acesso mas em outra funcionalidade', async () => {
    // gerenciarUser tem aa-func/aa-acesso, não seguranca/aa-acesso
    const { res, next } = await run(requireGrant('seguranca', `aa-acesso-${ts}`), gerenciarUserId);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('503 (fail-closed) quando funcionalidade/acesso não existem no seed', async () => {
    const { res, next } = await run(requireGrant('nao-existe-xyz', 'gerenciar'), gerenciarUserId);
    expect(res.statusCode).toBe(503);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─── requireSecurityRead ──────────────────────────────────────────────────────

describe('requireSecurityRead', () => {
  it('401 sem req.user', async () => {
    const { res, next } = await run(requireSecurityRead);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('next() com seguranca/gerenciar', async () => {
    const { next } = await run(requireSecurityRead, gerenciarUserId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('next() com seguranca/visualizar', async () => {
    const { next } = await run(requireSecurityRead, visualizarUserId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('403 sem nenhum dos dois', async () => {
    const { res, next } = await run(requireSecurityRead, noGrantUserId);
    expect(res.statusCode).toBe(403);
    expect(res.body.details[0]).toContain('seguranca:gerenciar ou seguranca:visualizar');
    expect(next).not.toHaveBeenCalled();
  });

  it('403 para banido mesmo com grant', async () => {
    const { res, next } = await run(requireSecurityRead, bannedAdminId);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});

// Administração é pessoal (2026-10-25): com a lente de um grupo ligada
// (header x-grupo-contexto), nenhum grant de plataforma vale — mesmo para
// quem tem o grant.
describe('lente do grupo (x-grupo-contexto)', () => {
  const LENTE = { 'x-grupo-contexto': '11111111-2222-4333-8444-555555555555' };

  it('requireAdmin: 403 sob a lente mesmo com seguranca/gerenciar', async () => {
    const { res, next } = await run(requireAdmin, gerenciarUserId, LENTE);
    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/lente do grupo/);
    expect(next).not.toHaveBeenCalled();
  });

  it('requireSecurityRead: 403 sob a lente mesmo com seguranca/visualizar', async () => {
    const { res, next } = await run(requireSecurityRead, visualizarUserId, LENTE);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('requireGrant: 403 sob a lente mesmo com o par exato', async () => {
    const { res, next } = await run(requireGrant(`aa-func-${ts}`, `aa-acesso-${ts}`), gerenciarUserId, LENTE);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('header vazio não conta como lente: next() com o grant', async () => {
    const { res, next } = await run(requireAdmin, gerenciarUserId, { 'x-grupo-contexto': '  ' });
    expect(res.status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });
});
