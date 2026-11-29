import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ActivityLogService } from '../../src/services/security/activityLogService';
import { PwaUsoService, PWA_ENDPOINT_ABERTO, PWA_ENDPOINT_INSTALADO } from '../../src/services/security/pwaUsoService';

// 2026-11-27 — "quantas pessoas usam o app instalado" é lido de
// user_activity_log: conta PESSOAS (não aberturas), separa o período do total
// e ignora requisição recusada e outros endereços.

let a: { id: string };
let b: { id: string };

const log = (usuarioId: string, endpoint: string, statusCode = 204) =>
    ActivityLogService.logActivity({ usuarioId, httpMethod: 'POST', endpoint, statusCode });

beforeAll(async () => {
    a = await createUserWithPassword({ email: `pwa-a-${randomUUID()}@example.com`, senha: 'Senha123!' });
    b = await createUserWithPassword({ email: `pwa-b-${randomUUID()}@example.com`, senha: 'Senha123!' });
});

afterAll(async () => {
    await prisma.userActivityLog.deleteMany({ where: { usuario_id: { in: [a.id, b.id] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [a.id, b.id] } } });
});

describe('PwaUsoService.resumo', () => {
    it('conta pessoas distintas, separa período e total, ignora o que não vale', async () => {
        const antes = await PwaUsoService.resumo(30);

        // A abriu três vezes (conta 1) e o navegador avisou a instalação.
        await log(a.id, PWA_ENDPOINT_ABERTO);
        await log(a.id, PWA_ENDPOINT_ABERTO);
        await log(a.id, PWA_ENDPOINT_ABERTO);
        await log(a.id, PWA_ENDPOINT_INSTALADO);
        // B abriu há 60 dias: entra no total, não no período de 30.
        const antiga = await log(b.id, PWA_ENDPOINT_ABERTO);
        await prisma.userActivityLog.update({
            where: { id: (antiga as { id: string }).id },
            data: { timestamp: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
        });
        // Não contam: recusada (401) e outro endereço.
        await log(b.id, PWA_ENDPOINT_INSTALADO, 401);
        await log(b.id, '/auth/produtos', 200);

        const depois = await PwaUsoService.resumo(30);
        expect(depois.pessoas_no_periodo - antes.pessoas_no_periodo).toBe(1);
        expect(depois.pessoas_total - antes.pessoas_total).toBe(2);
        expect(depois.instalacoes_avisadas - antes.instalacoes_avisadas).toBe(1);
        expect(depois.ultima_abertura).toBeInstanceOf(Date);

        // Período de 90 dias alcança a abertura antiga de B.
        const noventa = await PwaUsoService.resumo(90);
        expect(noventa.pessoas_no_periodo - antes.pessoas_no_periodo).toBe(2);
    });
});
