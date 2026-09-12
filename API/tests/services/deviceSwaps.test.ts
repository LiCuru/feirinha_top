import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { SecurityDashboardService } from '../../src/services/security/securityDashboardService';

// ── About this suite ─────────────────────────────────────────────────────────
// getDeviceSwaps cruza, para cada sessão revogada por 'fingerprint_mismatch', o
// dispositivo legítimo (device_detail_id) e o suspeito (suspicious_device_id) —
// os dois já gravados em sessao_detail quando o validateSession detecta a troca.
// O teste monta um incidente à mão (device legítimo + device suspeito + a linha
// de sessao_detail que os amarra) e confere que a comparação sai com as
// diferenças campo a campo, e que sessões revogadas por outro motivo não entram.

let user: any;
const ids: string[] = [];

async function novoDevice(fields: Partial<{
    fingerprint_hash: string; user_agent: string; device_type: string;
    screen_resolution: string; screen_color_depth: number; mac_address: string;
}>): Promise<string> {
    const d = await prisma.deviceDetail.create({
        data: { fingerprint_hash: randomUUID().replace(/-/g, ''), ...fields },
        select: { id: true },
    });
    return d.id;
}

async function novaSessao(): Promise<string> {
    const s = await prisma.sessao.create({
        data: { usuario_id: user.id, token: `tok-${randomUUID()}`, expires_at: new Date(Date.now() + 3600_000) },
        select: { id: true },
    });
    ids.push(s.id);
    return s.id;
}

beforeAll(async () => {
    user = await createUserWithPassword({ email: `swap-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await prisma.sessaoDetail.deleteMany({ where: { usuario_id: user.id } });
    await prisma.sessao.deleteMany({ where: { usuario_id: user.id } });
    // device_detail rows criados no teste: apagados via cascade não existe; remover os órfãos deste teste
    await prisma.usuario.deleteMany({ where: { id: user.id } });
});

describe('SecurityDashboardService.getDeviceSwaps', () => {
    it('cruza device legítimo e suspeito e calcula as diferenças', async () => {
        const legitId = await novoDevice({
            user_agent: 'Mozilla/5.0 (Android 14) Chrome/120', device_type: 'mobile',
            screen_resolution: '1080x2400', mac_address: 'AA:BB:CC:DD:EE:01',
        });
        const suspId = await novoDevice({
            user_agent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/121', device_type: 'desktop',
            screen_resolution: '1920x1080', mac_address: 'AA:BB:CC:DD:EE:99',
        });
        const sessaoId = await novaSessao();
        await prisma.sessaoDetail.create({
            data: {
                usuario_id: user.id, sessao_id: sessaoId,
                device_detail_id: legitId, suspicious_device_id: suspId,
                revoked: true, revoked_at: new Date(), revoked_reason: 'fingerprint_mismatch',
            },
        });

        const swaps = await SecurityDashboardService.getDeviceSwaps(90, 100);
        const inc = swaps.find((s) => s.sessaoId === sessaoId);
        expect(inc).toBeDefined();
        expect(inc!.legitimo?.id).toBe(legitId);
        expect(inc!.suspeito?.id).toBe(suspId);
        expect(inc!.email).toBe(user.email);

        const campos = inc!.diferencas.map((d) => d.campo);
        expect(campos).toEqual(expect.arrayContaining(['user_agent', 'device_type', 'screen_resolution', 'mac_address']));
        const ua = inc!.diferencas.find((d) => d.campo === 'user_agent')!;
        expect(ua.legitimo).toContain('Android');
        expect(ua.suspeito).toContain('Windows');
    });

    it('ignora sessões revogadas por outro motivo', async () => {
        const legitId = await novoDevice({ user_agent: 'UA-legit', device_type: 'mobile' });
        const suspId = await novoDevice({ user_agent: 'UA-susp', device_type: 'desktop' });
        const sessaoId = await novaSessao();
        await prisma.sessaoDetail.create({
            data: {
                usuario_id: user.id, sessao_id: sessaoId,
                device_detail_id: legitId, suspicious_device_id: suspId,
                revoked: true, revoked_at: new Date(), revoked_reason: 'user_logout',
            },
        });
        const swaps = await SecurityDashboardService.getDeviceSwaps(90, 100);
        expect(swaps.find((s) => s.sessaoId === sessaoId)).toBeUndefined();
    });

    it('respeita a janela de dias', async () => {
        const legitId = await novoDevice({ user_agent: 'UA-old-legit' });
        const suspId = await novoDevice({ user_agent: 'UA-old-susp' });
        const sessaoId = await novaSessao();
        const antigo = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000);
        await prisma.sessaoDetail.create({
            data: {
                usuario_id: user.id, sessao_id: sessaoId,
                device_detail_id: legitId, suspicious_device_id: suspId,
                revoked: true, revoked_at: antigo, revoked_reason: 'fingerprint_mismatch',
            },
        });
        const recentes = await SecurityDashboardService.getDeviceSwaps(30, 100);
        expect(recentes.find((s) => s.sessaoId === sessaoId)).toBeUndefined();
        const amplos = await SecurityDashboardService.getDeviceSwaps(365, 100);
        expect(amplos.find((s) => s.sessaoId === sessaoId)).toBeDefined();
    });
});
