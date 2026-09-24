import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { SessionThreatDetector } from '../../src/services/security/threatDetection/detectors/SessionThreatDetector';

// concurrent_session_anomaly: além de "3 faixas de IP", o alerta carrega o
// SNAPSHOT das sessões simultâneas — IP, localidade (prefixo), dispositivo
// (tipo · navegador · SO), criada em, último uso — e marca a sessão atual.
// Só é avaliado quando uma sessão nasce (isLoginSuccess / isNewSession).

let user: any; let deviceIds: string[] = []; let sessaoIds: string[] = [];

beforeAll(async () => {
    user = await createUserWithPassword({ email: `std-${randomUUID()}@example.com`, senha: 'Senha123!' });
    const uas = [
        'Mozilla/5.0 (Linux; Android 14; SM-A566) AppleWebKit/537.36 Chrome/128.0 Mobile Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36',
        'Mozilla/5.0 (Android 13; Mobile; rv:129.0) Gecko/129.0 Firefox/129.0',
    ];
    const ips = ['177.10.1.1', '200.20.2.2', '189.30.3.3'];
    for (let i = 0; i < 3; i++) {
        const d = await prisma.deviceDetail.create({ data: { fingerprint_hash: 'fp-' + randomUUID(), user_agent: uas[i], device_type: i === 1 ? 'desktop' : 'mobile' } as any, select: { id: true } });
        deviceIds.push(d.id);
        const s = await prisma.sessao.create({
            data: { usuario_id: user.id, token: 'tok-' + randomUUID(), expires_at: new Date(Date.now() + 86400000), ip_address: ips[i], device_type: i === 1 ? 'desktop' : 'mobile', device_detail_id: d.id, last_used_at: new Date() },
            select: { id: true },
        });
        sessaoIds.push(s.id);
    }
});

afterAll(async () => {
    await prisma.sessao.deleteMany({ where: { usuario_id: user.id } });
    await prisma.deviceDetail.deleteMany({ where: { id: { in: deviceIds } } });
    await prisma.usuario.deleteMany({ where: { id: user.id } });
});

describe('SessionThreatDetector — concurrent_session_anomaly', () => {
    it('3 sessões em 3 faixas → detecta e devolve o snapshot das sessões com a atual marcada', async () => {
        const r = await SessionThreatDetector.detect({ usuarioId: user.id, sessionId: sessaoIds[0], isLoginSuccess: true });
        expect(r.threatDetected).toBe(true);
        expect(r.reason).toBe('concurrent_session_anomaly');
        const d: any = r.details;
        expect(d.activeSessions).toBe(3);
        expect(d.locations.length).toBe(3);
        expect(d.sessoes).toHaveLength(3);
        const atual = d.sessoes.find((s: any) => s.id === sessaoIds[0]);
        expect(atual.atual).toBe(true);
        expect(atual.ip).toBe('177.10.1.1');
        expect(atual.localidade).toBe('São Paulo, BR');
        expect(atual.dispositivo).toMatch(/mobile · Chrome · Android/);
        expect(atual.criada_em).toBeInstanceOf(Date);
        const win = d.sessoes.find((s: any) => s.id === sessaoIds[1]);
        expect(win.dispositivo).toMatch(/desktop · Chrome · Windows/);
        expect(win.atual).toBe(false);
        const fx = d.sessoes.find((s: any) => s.id === sessaoIds[2]);
        expect(fx.dispositivo).toMatch(/Firefox · Android/);
    });

    it('2 sessões na mesma faixa → nada', async () => {
        await prisma.sessao.update({ where: { id: sessaoIds[2] }, data: { revoked: true, revoked_at: new Date() } });
        await prisma.sessao.update({ where: { id: sessaoIds[1] }, data: { ip_address: '177.10.9.9' } });
        const r = await SessionThreatDetector.detect({ usuarioId: user.id, sessionId: sessaoIds[0], isLoginSuccess: true });
        expect(r.reason).not.toBe('concurrent_session_anomaly');
    });
});
