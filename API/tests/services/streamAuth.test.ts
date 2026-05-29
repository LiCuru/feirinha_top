import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { SecureSessionService } from '../../src/services/auth/sessionServiceSecure';
import { authenticateStream } from '../../src/middleware/sessionAuth';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers Phase 11c stream auth — both the dedicated `validateStreamSession`
// and the `authenticateStream` Express middleware.
//
// The headline test is `does NOT revoke the session when called without device
// info`. The original Phase 11c bug was that `authenticateStream` used the
// regular `validateSession`, which revokes the session whenever the device
// fingerprint can't be built (line 394–402 in sessionServiceSecure.ts). Since
// `EventSource` can't send `x-device-info`, every bell mount poisoned the
// user's session and took the rest of `/auth/*` down with it. This suite
// pins both layers so the bug can't return.

const TEST_DEVICE = {
    ip: '127.0.0.1',
    userAgent: 'Mozilla/5.0 (Test) StreamAuth/1.0',
    deviceType: 'desktop' as const,
    screenResolution: '1920x1080',
    screenColorDepth: 24,
    pixelRatio: 1,
};

let user: any;
let sessionToken: string;
let sessionId: string;

beforeAll(async () => {
    user = await createUserWithPassword({
        email: `stream-${randomUUID()}@example.com`,
        senha: 'Senha123!',
        email_validado: true,
    });
    const created = await SecureSessionService.createSession(user.id, TEST_DEVICE);
    sessionToken = created.sessionToken;
    sessionId = created.sessionId;
});

afterAll(async () => {
    // Sessions cascade with the user; clear everything in order.
    await prisma.sessao.deleteMany({ where: { usuario_id: user.id } });
    await prisma.usuario.deleteMany({ where: { id: user.id } });
});

afterEach(async () => {
    // Each test asserts session state; reset to baseline (un-revoked, no lockout)
    // so order-of-execution can't flake the suite.
    await prisma.sessao.update({ where: { id: sessionId }, data: { revoked: false, revoked_at: null, revoked_reason: null } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: user.id } });
    await prisma.usuario.update({ where: { id: user.id }, data: { banned: false, deleted_at: null } });
});

// ── Helpers for the middleware tests ──────────────────────────────────────────
function mockReq(overrides: Partial<Request> = {}): Request {
    return {
        headers: {},
        query: {},
        cookies: {},
        ...overrides,
    } as unknown as Request;
}

function mockRes(): { res: Response; status: jest.Mock; json: jest.Mock } {
    const res: any = {};
    // Chainable: status(...).json(...) returns the response object, matching Express.
    const status: jest.Mock = jest.fn((..._args: unknown[]) => res);
    const json: jest.Mock = jest.fn((..._args: unknown[]) => res);
    res.status = status;
    res.json = json;
    return { res: res as Response, status, json };
}

describe('SecureSessionService.validateStreamSession', () => {
    it('regression — does NOT revoke the session when called without device info', async () => {
        // The original Phase 11c bug: EventSource can't send `x-device-info`, so the
        // regular `validateSession` couldn't compute a fingerprint, fired its
        // "missing fingerprint" branch, and revoked the session. We assert the
        // explicit *absence* of that side-effect; a regression that re-routes the
        // SSE handshake through `validateSession` would fail this test.
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(true);
        expect(result.user?.id).toBe(user.id);

        const row = await prisma.sessao.findUnique({ where: { id: sessionId }, select: { revoked: true, revoked_reason: true } });
        expect(row?.revoked).toBe(false);
        expect(row?.revoked_reason).toBeNull();
    });

    it('accepts a token that matches an active session and exposes the user', async () => {
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(true);
        expect(result.user?.email).toBe(user.email);
        expect(result.session?.id).toBe(sessionId);
    });

    it('rejects a token that does not match any session', async () => {
        const result = await SecureSessionService.validateStreamSession('not-a-real-token');
        expect(result.valid).toBe(false);
        expect(result.user).toBeUndefined();
    });

    it('rejects when the session row is already revoked', async () => {
        await prisma.sessao.update({ where: { id: sessionId }, data: { revoked: true, revoked_at: new Date(), revoked_reason: 'test' } });
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(false);
    });

    it('rejects a banned user', async () => {
        await prisma.usuario.update({ where: { id: user.id }, data: { banned: true } });
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(false);
        expect(result.reason).toMatch(/banido|deletado/i);
    });

    it('rejects a soft-deleted user', async () => {
        await prisma.usuario.update({ where: { id: user.id }, data: { deleted_at: new Date() } });
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(false);
    });

    it('rejects a user with an active lockout', async () => {
        await prisma.usuarioLockout.create({
            data: {
                usuario_id: user.id,
                locked_until: new Date(Date.now() + 60_000),
                reason: 'test',
            },
        });
        const result = await SecureSessionService.validateStreamSession(sessionToken);
        expect(result.valid).toBe(false);
        expect(result.reason).toMatch(/bloqueada/i);
    });
});

describe('authenticateStream middleware', () => {
    it('regression — accepts a request with no `x-device-info` header (EventSource shape)', async () => {
        // The bell mounts and EventSource opens `/auth/stream?token=…` — no auth
        // headers, no device info. The middleware must accept it and the session
        // row must stay un-revoked afterwards.
        const req = mockReq({
            headers: { 'user-agent': 'Mozilla/5.0 (Test)' } as any,
            query: { token: sessionToken },
        });
        const { res, status, json } = mockRes();
        const next: NextFunction = jest.fn() as any;

        await authenticateStream(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(status).not.toHaveBeenCalled();
        expect(json).not.toHaveBeenCalled();
        expect(req.user?.id).toBe(user.id);
        expect(req.sessionId).toBe(sessionId);
        expect(req.sessionToken).toBe(sessionToken);

        const row = await prisma.sessao.findUnique({ where: { id: sessionId }, select: { revoked: true } });
        expect(row?.revoked).toBe(false);
    });

    it('accepts the token via the Authorization header (cookie/header fallback path)', async () => {
        const req = mockReq({
            headers: { authorization: `Bearer ${sessionToken}` } as any,
            query: {},
        });
        const { res } = mockRes();
        const next: NextFunction = jest.fn() as any;

        await authenticateStream(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(req.user?.id).toBe(user.id);
    });

    it('401s when no token is provided in any source', async () => {
        const req = mockReq();
        const { res, status, json } = mockRes();
        const next: NextFunction = jest.fn() as any;

        await authenticateStream(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(status).toHaveBeenCalledWith(401);
        const body = json.mock.calls[0]?.[0] as { error?: string } | undefined;
        expect(body?.error).toMatch(/token/i);
    });

    it('401s when the token does not match any active session', async () => {
        const req = mockReq({ query: { token: 'definitely-not-a-real-token' } });
        const { res, status } = mockRes();
        const next: NextFunction = jest.fn() as any;

        await authenticateStream(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(status).toHaveBeenCalledWith(401);
    });

    it('401s when the session has been revoked, but does NOT touch the row', async () => {
        await prisma.sessao.update({ where: { id: sessionId }, data: { revoked: true, revoked_at: new Date(), revoked_reason: 'test' } });

        const req = mockReq({ query: { token: sessionToken } });
        const { res, status } = mockRes();
        const next: NextFunction = jest.fn() as any;

        await authenticateStream(req, res, next);

        expect(next).not.toHaveBeenCalled();
        expect(status).toHaveBeenCalledWith(401);

        // The stream auth must never *cause* a revocation, even on rejection — the
        // revoke flag and reason should be exactly what we set above.
        const row = await prisma.sessao.findUnique({ where: { id: sessionId }, select: { revoked_reason: true } });
        expect(row?.revoked_reason).toBe('test');
    });
});
