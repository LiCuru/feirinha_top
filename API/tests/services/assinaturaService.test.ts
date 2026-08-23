import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { AssinaturaService, PLANOS } from '../../src/services/marketplace/assinaturaService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';

// ── About this suite ─────────────────────────────────────────────────────────
// Mensalidade de quem vende (D35, SPRINT_COBRANCA): faixa por membros; status
// derivado (nenhuma/ativa/cortesia/vencida); renovar soma período; E2E único;
// gate em anunciar ligado/desligado por COBRANCA_ATIVA; notificações; varredura
// de vencimento; lista do operador.

const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };
let vendedor: any; let operador: any; let criador: any; let membro1: any; let membro2: any;
let grupoId: string;

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
    const prev: Record<string, string | undefined> = {};
    for (const k of Object.keys(vars)) { prev[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { await fn(); } finally { for (const k of Object.keys(vars)) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } }
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: criador.id, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}
async function anunciar() {
    return ProdutoVendaService.create(vendedor.id, {
        titulo: 'Geleia teste', perecivel: false,
        unidades_tipo: [{ unidade: 'pote', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: 2 }],
    } as any);
}

beforeAll(async () => {
    const mk = (t: string) => createUserWithPassword({ email: `ass-${t}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [vendedor, operador, criador, membro1, membro2] = await Promise.all([mk('vend'), mk('op'), mk('criador'), mk('m1'), mk('m2')]);
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { cpf: '52998224725', pix_key: 'ass@pix.test', pix_key_type: 'email', retirada_local: true } });
    const e = await prisma.endereco.create({ data: { cep: '80010-001', ...MUNICIPIO, created_by: vendedor.id }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedor.id, endereco_id: e.id, modified_by: vendedor.id, modification_type: 'CREATE' } });
    const g = await GrupoService.create(criador.id, { nome: 'Grupo Assinatura' });
    grupoId = g.id;
});

afterAll(async () => {
    const ids = [vendedor.id, operador.id, criador.id, membro1.id, membro2.id];
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedor.id } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: vendedor.id } });
    await prisma.assinatura.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: grupoId }] } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await prisma.assinatura.deleteMany({ where: { OR: [{ usuario_id: vendedor.id }, { grupo_id: grupoId }] } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [vendedor.id, criador.id] } } });
});

describe('planos e membros', () => {
    it('faixa por membros: 1–10 / 11–25 / 26+', () => {
        expect(AssinaturaService.planoDoGrupo(1)).toBe('grupo_ate_10');
        expect(AssinaturaService.planoDoGrupo(10)).toBe('grupo_ate_10');
        expect(AssinaturaService.planoDoGrupo(11)).toBe('grupo_ate_25');
        expect(AssinaturaService.planoDoGrupo(25)).toBe('grupo_ate_25');
        expect(AssinaturaService.planoDoGrupo(26)).toBe('grupo_acima');
        expect(PLANOS.individual.valor_centavos).toBe(2500);
    });

    it('contarMembros = criador + grants ativos aceitos, distintos', async () => {
        expect(await AssinaturaService.contarMembros(grupoId)).toBe(1);
        await grant(membro1.id, 'producao', 'visualizar');
        await grant(membro1.id, 'produtos', 'visualizar');
        await grant(membro2.id, 'producao', 'visualizar');
        expect(await AssinaturaService.contarMembros(grupoId)).toBe(3);
        const r = await AssinaturaService.resumoGrupo(grupoId);
        expect(r.plano_sugerido).toBe('grupo_ate_10');
        expect(r.situacao).toBe('nenhuma');
    });
});

describe('registrar e status', () => {
    it('pessoa: paga 1 mês → ativa; renovar antes soma a partir do fim; cortesia zera valor', async () => {
        const a = await AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'individual', tipo: 'paga', meses: 1, atorId: operador.id });
        expect(a.valor_centavos).toBe(2500);
        let s = await AssinaturaService.statusDe({ usuarioId: vendedor.id });
        expect(s.situacao).toBe('ativa');
        expect(s.dias_restantes).toBeGreaterThan(25);
        const b = await AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'individual', tipo: 'paga', meses: 2, valorCentavos: 4000, atorId: operador.id });
        expect(b.valido_de.getTime()).toBe(a.valido_ate.getTime());
        expect(b.valor_centavos).toBe(4000);
        s = await AssinaturaService.statusDe({ usuarioId: vendedor.id });
        expect(s.dias_restantes).toBeGreaterThan(85);
        const c = await AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'individual', tipo: 'cortesia', meses: 12, motivo: 'grupo-parceiro', atorId: operador.id });
        expect(c.valor_centavos).toBe(0);
        expect((await AssinaturaService.statusDe({ usuarioId: vendedor.id })).situacao).toBe('cortesia');
        // notificação para a pessoa
        const n = await prisma.notificacao.findMany({ where: { usuario_id: vendedor.id, tipo: 'assinatura_registrada' } });
        expect(n.length).toBe(3);
    });

    it('grupo: plano de grupo, membros_na_data, avisa criador; plano errado → 400', async () => {
        await expect(AssinaturaService.registrar({ alvo: { grupoId }, plano: 'individual', tipo: 'paga', meses: 1, atorId: operador.id })).rejects.toThrow(/individual/);
        await expect(AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'grupo_ate_10', tipo: 'paga', meses: 1, atorId: operador.id })).rejects.toThrow(/individual/);
        const r = await AssinaturaService.registrar({ alvo: { grupoId }, plano: 'grupo_ate_10', tipo: 'paga', meses: 1, pixE2e: 'E' + 'A'.repeat(31), atorId: operador.id });
        expect(r.membros_na_data).toBe(3);
        expect(r.valor_centavos).toBe(12000);
        await expect(AssinaturaService.registrar({ alvo: { grupoId }, plano: 'grupo_ate_10', tipo: 'paga', meses: 1, pixE2e: 'E' + 'A'.repeat(31), atorId: operador.id })).rejects.toThrow(/já foi usado/);
        await expect(AssinaturaService.registrar({ alvo: { grupoId }, plano: 'grupo_ate_10', tipo: 'paga', meses: 1, pixE2e: 'xyz', atorId: operador.id })).rejects.toThrow(/E2E/);
        const n = await prisma.notificacao.findMany({ where: { usuario_id: criador.id, tipo: 'assinatura_registrada' } });
        expect(n.length).toBe(1);
    });

    it('vencida é derivado da última linha', async () => {
        const passado = new Date(Date.now() - 40 * 86400_000);
        await prisma.assinatura.create({ data: { usuario_id: vendedor.id, plano: 'individual', tipo: 'paga', valor_centavos: 2500, valido_de: new Date(passado.getTime() - 30 * 86400_000), valido_ate: passado, marcado_por: operador.id } });
        const s = await AssinaturaService.statusDe({ usuarioId: vendedor.id });
        expect(s.situacao).toBe('vencida');
        expect(s.dias_restantes).toBeLessThan(0);
        // renovar depois de vencida começa AGORA, não no fim da antiga
        const r = await AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'individual', tipo: 'paga', meses: 1, atorId: operador.id });
        expect(r.valido_de.getTime()).toBeGreaterThan(passado.getTime());
        expect((await AssinaturaService.statusDe({ usuarioId: vendedor.id })).situacao).toBe('ativa');
    });
});

describe('gate em anunciar', () => {
    it('COBRANCA_ATIVA desligado: anuncia sem assinatura', async () => {
        await withEnv({ COBRANCA_ATIVA: undefined }, async () => {
            const p: any = await anunciar();
            expect(p.id).toBeTruthy();
        });
    });

    it('ligado: sem assinatura → recusa com a chave Pix; vencida → "venceu em"; cortesia/ativa → passa', async () => {
        await withEnv({ COBRANCA_ATIVA: 'true', COBRANCA_PIX_CHAVE: 'cnpj@feirinha.test' }, async () => {
            await expect(anunciar()).rejects.toThrow(/ainda não tem assinatura.*cnpj@feirinha\.test/);
            const passado = new Date(Date.now() - 86400_000);
            await prisma.assinatura.create({ data: { usuario_id: vendedor.id, plano: 'individual', tipo: 'paga', valor_centavos: 2500, valido_de: new Date(passado.getTime() - 30 * 86400_000), valido_ate: passado, marcado_por: operador.id } });
            await expect(anunciar()).rejects.toThrow(/venceu em/);
            await AssinaturaService.registrar({ alvo: { usuarioId: vendedor.id }, plano: 'individual', tipo: 'cortesia', meses: 1, atorId: operador.id });
            const p: any = await anunciar();
            expect(p.id).toBeTruthy();
        });
    });
});

describe('varredura e lista', () => {
    it('avisa 7 dias antes e no vencimento, uma vez; só com COBRANCA_ATIVA', async () => {
        const em3 = new Date(Date.now() + 3 * 86400_000);
        await prisma.assinatura.create({ data: { usuario_id: vendedor.id, plano: 'individual', tipo: 'paga', valor_centavos: 2500, valido_de: new Date(Date.now() - 27 * 86400_000), valido_ate: em3, marcado_por: operador.id } });
        expect(await AssinaturaService.avisarVencimentos()).toBe(0);
        await withEnv({ COBRANCA_ATIVA: 'true' }, async () => {
            expect(await AssinaturaService.avisarVencimentos()).toBe(1);
            expect(await AssinaturaService.avisarVencimentos()).toBe(0);
            const n = await prisma.notificacao.findFirst({ where: { usuario_id: vendedor.id, tipo: 'assinatura_vence' } });
            expect(n?.titulo).toMatch(/vence em 3 dias/);
        });
    });

    it('lista do operador traz o alvo com situação e faixa sugerida; filtro por situação', async () => {
        await AssinaturaService.registrar({ alvo: { grupoId }, plano: 'grupo_ate_10', tipo: 'cortesia', meses: 2, atorId: operador.id });
        const todos = await AssinaturaService.listar();
        const g = todos.find((x) => x.alvo.tipo === 'grupo' && x.alvo.id === grupoId);
        expect(g).toMatchObject({ situacao: 'cortesia', membros: 3, plano_sugerido: 'grupo_ate_10', valor_sugerido_centavos: 12000 });
        const soCortesia = await AssinaturaService.listar({ situacao: 'cortesia' });
        expect(soCortesia.every((x) => x.situacao === 'cortesia')).toBe(true);
        expect(soCortesia.some((x) => x.alvo.id === grupoId)).toBe(true);
        const hist = await AssinaturaService.historico({ grupoId });
        expect(hist.length).toBeGreaterThanOrEqual(1);
    });
});
