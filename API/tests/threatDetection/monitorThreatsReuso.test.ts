import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// monitorThreats vem logo depois de authenticateSession em 66 rotas, e
// validateSession já roda os mesmos detectores. Garante que o middleware
// REAPROVEITA esse resultado (2026-11-22) em vez de repetir as consultas, e que
// o registro continua completo: nota >= 7 já foi gravada na sessão; nota menor
// é gravada aqui.
const detectThreats = jest.fn<any>();
const recordAndRespondToThreat = jest.fn<any>();
jest.mock('../../src/services/security/threatDetection/ThreatDetectionService', () => ({
  ThreatDetectionService: {
    detectThreats: (...a: any[]) => detectThreats(...a),
    recordAndRespondToThreat: (...a: any[]) => recordAndRespondToThreat(...a),
    shouldBlockAccess: async () => ({ blocked: false }),
  },
}));

import { monitorThreats } from '../../src/middleware/threatDetection';

const reqBase = () => ({
  headers: { 'user-agent': 'Mozilla/5.0 Test' }, ip: '203.0.113.9', socket: { remoteAddress: '203.0.113.9' },
  user: { id: 'u1', email: 'a@example.com' }, deviceDetailId: 'd1',
} as any);

describe('monitorThreats — reaproveita a detecção feita em validateSession', () => {
  beforeEach(() => {
    detectThreats.mockResolvedValue({ threatDetected: false, riskScore: 0 });
    recordAndRespondToThreat.mockResolvedValue(undefined);
  });

  it('com resultado da sessão: não roda os detectores de novo e expõe threatInfo', async () => {
    const req = reqBase();
    req.sessionThreat = { threatDetected: false, riskScore: 0, reason: '', recorded: false };
    const next = jest.fn();
    await monitorThreats(req, {} as any, next);
    expect(detectThreats).not.toHaveBeenCalled();
    expect(recordAndRespondToThreat).not.toHaveBeenCalled();
    expect(req.threatInfo).toEqual({ detected: false, riskScore: 0, reason: '' });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ameaça de nota baixa (não gravada na sessão) é gravada aqui, uma vez', async () => {
    const req = reqBase();
    req.sessionThreat = { threatDetected: true, riskScore: 4, reason: 'x', recorded: false };
    await monitorThreats(req, {} as any, jest.fn());
    expect(detectThreats).not.toHaveBeenCalled();
    expect(recordAndRespondToThreat).toHaveBeenCalledTimes(1);
    expect(recordAndRespondToThreat.mock.calls[0][1]).toMatchObject({ usuarioId: 'u1', deviceDetailId: 'd1' });
    expect(req.threatInfo).toMatchObject({ detected: true, riskScore: 4 });
  });

  it('ameaça de nota alta já gravada na sessão não é gravada em dobro', async () => {
    const req = reqBase();
    req.sessionThreat = { threatDetected: true, riskScore: 9, reason: 'y', recorded: true };
    await monitorThreats(req, {} as any, jest.fn());
    expect(recordAndRespondToThreat).not.toHaveBeenCalled();
    expect(req.threatInfo).toMatchObject({ detected: true, riskScore: 9 });
  });

  it('sem resultado da sessão: roda os detectores como antes', async () => {
    const req = reqBase();
    const next = jest.fn();
    await monitorThreats(req, {} as any, next);
    expect(detectThreats).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
