import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { VendasSemNotaService } from '../../src/services/fiscal/vendasSemNotaService';
import { destinosDe } from '../../src/services/marketplace/notificacaoService';
import { EMAIL_CATEGORIA_POR_TIPO } from '../../src/services/marketplace/notificacaoService';
import { CATEGORIAS_EMAIL } from '../../src/services/infra/emailAvisoService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { UserService } from '../../src/services/user/userService';

// D142 (2026-12-14) e D178 (2026-12-27): a aba Notas fiscais mostra, por
// vendedor ou grupo, as entregas há 7 dias ou mais sem a nota exigida, e a
// moderação recebe um aviso só por entrega. (Uma conta com a marca antiga
// `banned` ainda lê o motivo ao tentar entrar.)

let vendedora: any; let outra: any; let compradora: any; let moderadora: any;
const SENHA = 'Senha123!';

const haDias = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
async function pedido(vendedorId: string, opts: { status?: string; comEvento?: boolean; chave?: string | null; dias?: number } = {}) {
    const c = await prisma.compra.create({
        data: {
            usuario_comprador_id: compradora.id, usuario_vendedor_id: vendedorId,
            status: opts.status ?? 'entregue', total_amount: 10,
            nota_fiscal_chave: opts.chave ?? null,
        } as any,
        select: { id: true },
    });
    if (opts.comEvento !== false) {
        await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'entregue', para_status: 'entregue', acao: 'entregue_sem_nota', ator_id: vendedorId, nota: 'aviso: perfil', criado_em: haDias(opts.dias ?? 8) } });
    }
    return c.id;
}

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `semnota-${tag}-${randomUUID()}@example.com`, senha: SENHA });
    [vendedora, outra, compradora, moderadora] = await Promise.all([mk('vend'), mk('outra'), mk('comp'), mk('mod')]);
});

afterAll(async () => {
    // O último teste tenta entrar com senha errada, e o login grava o registro
    // de atividade sem esperar. O afterAll geral (tests/setup.ts) roda antes
    // deste e desliga o Prisma; num computador lento (o do GitHub) o
    // desligamento ainda está em curso aqui, e a primeira consulta falhava com
    // "Engine is not yet connected". O $connect espera o desligamento terminar
    // e religa.
    await prisma.$connect();
    const ids = [vendedora.id, outra.id, compradora.id, moderadora.id];
    await prisma.compra.deleteMany({ where: { usuario_comprador_id: compradora.id } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: moderadora.id } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('VendasSemNotaService.porVendedor', () => {
    it('conta só pedido entregue, avisado e ainda sem nota; quem espera há mais tempo vem primeiro', async () => {
        await pedido(vendedora.id, { dias: 20 });
        await pedido(vendedora.id);
        await pedido(vendedora.id, { dias: 6 });                      // ainda dentro dos 7 dias
        const aut = await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: vendedora.id, status: 'aprovada' } as any });
        await pedido(vendedora.id, { chave: '1'.repeat(44) });      // nota anexada depois: sai da conta
        await pedido(vendedora.id, { comEvento: false });             // nota não era exigida
        await pedido(vendedora.id, { status: 'pago' });               // ainda não entregue
        await pedido(outra.id);

        const lista = await VendasSemNotaService.porVendedor();
        const daVendedora = lista.find((l) => l.usuario?.id === vendedora.id)!;
        const daOutra = lista.find((l) => l.usuario?.id === outra.id)!;
        expect(daVendedora).toMatchObject({ tipo: 'usuario', quantidade: 2, autorizacao_id: aut.id });
        expect(daVendedora.mais_antiga_em!.getTime()).toBeLessThan(haDias(19).getTime());
        expect(daOutra).toMatchObject({ quantidade: 1, autorizacao_id: null });
        expect(lista.indexOf(daVendedora)).toBeLessThan(lista.indexOf(daOutra));
        // só nome, @ e contagem
        expect(Object.keys(daVendedora).sort()).toEqual(['autorizacao_id', 'grupo', 'mais_antiga_em', 'quantidade', 'tipo', 'usuario']);
    });
});

describe('VendasSemNotaService.avisarAtrasadas', () => {
    it('um aviso só, quando a entrega completa 7 dias; com a nota cadastrada antes, nenhum', async () => {
        const f = await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' } }) ?? await prisma.funcionalidade.create({ data: { funcionalidade: 'moderacao' } });
        const a = await prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }) ?? await prisma.acesso.create({ data: { acesso: 'gerenciar' } });
        await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderadora.id, funcionalidade_id: f.id, acesso_id: a.id, granted_by: moderadora.id } });
        const avisos = () => prisma.notificacao.findMany({ where: { usuario_id: moderadora.id, tipo: 'moderacao_nota_atrasada' }, orderBy: { created_at: 'asc' } });

        // As que já estavam atrasadas saem todas num aviso só; de novo, nada.
        expect(await VendasSemNotaService.avisarAtrasadas()).toBeGreaterThanOrEqual(3);
        expect(await avisos()).toHaveLength(1);
        expect(await VendasSemNotaService.avisarAtrasadas()).toBe(0);

        // Uma entrega de hoje: hoje não avisa, daqui a 8 dias sim (com a de 6 dias do teste acima).
        const nova = await pedido(outra.id, { dias: 0 });
        const comNota = await pedido(outra.id, { dias: 0 });
        expect(await VendasSemNotaService.avisarAtrasadas()).toBe(0);
        await prisma.compra.update({ where: { id: comNota }, data: { nota_fiscal_chave: '2'.repeat(44) } });
        expect(await VendasSemNotaService.avisarAtrasadas(haDias(-8))).toBe(2);
        const [, segundo] = await avisos();
        // Aparece na tela bloqueada: sem nome nem valor, e sem falar em prazo da lei.
        expect(segundo!.corpo).toBe('2 entregas completaram 7 dias sem a nota fiscal exigida. Veja em Notas fiscais.');
        expect((await destinosDe([segundo as any]))[0]!.url).toBe('/moderacao?aba=notas');
        expect(EMAIL_CATEGORIA_POR_TIPO.moderacao_nota_atrasada).toBe('notas_atrasadas');
        expect(CATEGORIAS_EMAIL).toHaveProperty('notas_atrasadas');
        expect(await prisma.compraStatusEvento.count({ where: { compra_id: nova, acao: 'aviso_nota_atrasada' } })).toBe(1);
    });
});

describe('conta suspensa (marca antiga): o motivo aparece ao tentar entrar', () => {
    it('com a senha certa vê data e motivo; com a senha errada, só "credenciais inválidas"', async () => {
        const motivo = '2 vendas entregues sem a nota fiscal exigida, depois dos avisos.';
        await prisma.usuario.update({ where: { id: vendedora.id }, data: { banned: true, banned_at: new Date(), banned_by: moderadora.id, banned_motivo: motivo } });

        const msg = await UsuarioSuspensaoService.mensagemParaQuemTentaEntrar(vendedora.id);
        const linhas = msg.split('\n');
        expect(linhas[0]).toBe('Conta suspensa pela moderação.');
        expect(msg).toContain(`Motivo: ${motivo}`);
        expect(msg).toMatch(/Suspensa em \d{2}\/\d{2}\/\d{4}\./);
        expect(msg).toContain('item 17');

        const u = await prisma.usuario.findUniqueOrThrow({ where: { id: vendedora.id }, select: { email: true } });
        await expect(UserService.login(u.email, SENHA, { ip: '127.0.0.1' } as any)).rejects.toThrow(motivo);
        await expect(UserService.login(u.email, 'SenhaErrada9!', { ip: '127.0.0.1' } as any)).rejects.not.toThrow(motivo);
    });
});
