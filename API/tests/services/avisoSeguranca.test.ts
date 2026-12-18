import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { SecurityAlertService, type SecurityAlert } from '../../src/services/security/securityAlertService';
import { TIPO_AVISO_SEGURANCA, textoDoAviso } from '../../src/services/security/avisoSegurancaService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';

// 2026-12-18: alerta de segurança novo (crítico ou aviso) notifica quem tem seguranca/gerenciar.
let admin: string, comum: string;
const PREFIXO = `teste-aviso-${Date.now()}`;
const alerta = (nome: string, severity: SecurityAlert['severity']): SecurityAlert => ({
    id: `${PREFIXO}-${nome}`, chave: `${PREFIXO}:${nome}`, type: 'repeated_threat', severity,
    title: `Ameaça repetida de 203.0.113.9 contra fulana@example.com`, description: 'detalhe que não pode ir para a tela bloqueada',
    timestamp: new Date(),
});
const avisosDe = (usuarioId: string) => prisma.notificacao.findMany({ where: { usuario_id: usuarioId, tipo: TIPO_AVISO_SEGURANCA }, orderBy: { created_at: 'asc' } });

beforeAll(async () => {
    const ts = Date.now();
    const [a, c] = await Promise.all([
        prisma.usuario.create({ data: { email: `aviso-seg-admin-${ts}@test.com` } }),
        prisma.usuario.create({ data: { email: `aviso-seg-comum-${ts}@test.com` } }),
    ]);
    admin = a.id; comum = c.id;
    const [f, g] = await Promise.all([
        prisma.funcionalidade.findUniqueOrThrow({ where: { funcionalidade: 'seguranca' } }),
        prisma.acesso.findUniqueOrThrow({ where: { acesso: 'gerenciar' } }),
    ]);
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: admin, funcionalidade_id: f.id, acesso_id: g.id, granted_by: admin } });
});

afterAll(async () => {
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [admin, comum] } } });
    await prisma.securityAlertHistorico.deleteMany({ where: { chave: { startsWith: PREFIXO } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: admin } });
    await prisma.usuario.deleteMany({ where: { id: { in: [admin, comum] } } });
});

describe('Aviso de alerta de segurança', () => {
    it('alerta crítico novo avisa quem tem seguranca/gerenciar, e só ela; o texto não traz detalhe', async () => {
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical')]);
        const meus = await avisosDe(admin);
        expect(meus).toHaveLength(1);
        expect(meus[0]!.titulo).toBe('Alerta de segurança');
        expect(meus[0]!.corpo).toBe('Novo alerta: 1 crítico. Abra a aba Segurança para ver.');
        expect(`${meus[0]!.titulo} ${meus[0]!.corpo}`).not.toMatch(/203\.0\.113|example\.com|Ameaça/);
        expect(await avisosDe(comum)).toHaveLength(0);
        // O toque leva à aba Segurança, na lente pessoal.
        const [visto] = await NotificacaoService.list(admin, { limit: 5 });
        expect((visto as any).url).toBe('/seguranca');
    });

    it('o mesmo alerta continuar aberto não avisa de novo', async () => {
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical')]);
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical')]);
        expect(await avisosDe(admin)).toHaveLength(1);
    });

    it('alerta só informativo não avisa', async () => {
        await prisma.notificacao.updateMany({ where: { usuario_id: admin }, data: { lida: true } });
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical'), alerta('i', 'info')]);
        expect(await avisosDe(admin)).toHaveLength(1);
    });

    it('depois de lido o anterior, alertas novos no mesmo cálculo viram um aviso só, com a contagem', async () => {
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical'), alerta('i', 'info'), alerta('y', 'warning'), alerta('z', 'critical'), alerta('w', 'warning')]);
        const meus = await avisosDe(admin);
        expect(meus).toHaveLength(2);
        expect(meus[1]!.corpo).toBe('Novos alertas: 1 crítico e 2 avisos. Abra a aba Segurança para ver.');
    });

    it('com um aviso recente ainda não lido, a rajada seguinte não toca de novo', async () => {
        await SecurityAlertService.registrarHistorico([alerta('x', 'critical'), alerta('y', 'warning'), alerta('z', 'critical'), alerta('w', 'warning'), alerta('novo', 'critical')]);
        expect(await avisosDe(admin)).toHaveLength(2);
    });

    it('o texto concorda em número', () => {
        expect(textoDoAviso(2, 0).corpo).toBe('Novos alertas: 2 críticos. Abra a aba Segurança para ver.');
        expect(textoDoAviso(0, 1).corpo).toBe('Novo alerta: 1 aviso. Abra a aba Segurança para ver.');
    });
});
