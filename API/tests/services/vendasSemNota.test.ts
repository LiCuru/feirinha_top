import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { VendasSemNotaService } from '../../src/services/fiscal/vendasSemNotaService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { UserService } from '../../src/services/user/userService';

// D142 (2026-12-14): (1) a moderação vê, por vendedor, quantas vendas foram
// entregues sem a nota exigida; (2) a pessoa suspensa lê o motivo ao tentar
// entrar, e só depois da senha certa.

let vendedora: any; let outra: any; let compradora: any; let moderadora: any;
const SENHA = 'Senha123!';

async function pedido(vendedorId: string, opts: { status?: string; comEvento?: boolean; chave?: string | null } = {}) {
    const c = await prisma.compra.create({
        data: {
            usuario_comprador_id: compradora.id, usuario_vendedor_id: vendedorId,
            status: opts.status ?? 'entregue', total_amount: 10,
            nota_fiscal_chave: opts.chave ?? null,
        } as any,
        select: { id: true },
    });
    if (opts.comEvento !== false) {
        await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'entregue', para_status: 'entregue', acao: 'entregue_sem_nota', ator_id: vendedorId, nota: 'aviso: perfil' } });
    }
    return c.id;
}

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `semnota-${tag}-${randomUUID()}@example.com`, senha: SENHA });
    [vendedora, outra, compradora, moderadora] = await Promise.all([mk('vend'), mk('outra'), mk('comp'), mk('mod')]);
});

afterAll(async () => {
    const ids = [vendedora.id, outra.id, compradora.id, moderadora.id];
    await prisma.compra.deleteMany({ where: { usuario_comprador_id: compradora.id } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: moderadora.id } });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('VendasSemNotaService.porVendedor', () => {
    it('conta só pedido entregue, avisado e ainda sem nota; ordena por quantidade', async () => {
        await pedido(vendedora.id);
        await pedido(vendedora.id);
        await pedido(vendedora.id, { chave: '1'.repeat(44) });      // nota anexada depois: sai da conta
        await pedido(vendedora.id, { comEvento: false });             // nota não era exigida
        await pedido(vendedora.id, { status: 'pago' });               // ainda não entregue
        await pedido(outra.id);

        const lista = await VendasSemNotaService.porVendedor();
        const daVendedora = lista.find((l) => l.usuario?.id === vendedora.id)!;
        const daOutra = lista.find((l) => l.usuario?.id === outra.id)!;
        expect(daVendedora).toMatchObject({ tipo: 'usuario', quantidade: 2 });
        expect(daVendedora.ultima_em).toBeInstanceOf(Date);
        expect(daOutra.quantidade).toBe(1);
        expect(lista.indexOf(daVendedora)).toBeLessThan(lista.indexOf(daOutra));
        // só nome, @ e contagem
        expect(Object.keys(daVendedora).sort()).toEqual(['grupo', 'quantidade', 'tipo', 'ultima_em', 'usuario']);
    });
});

describe('conta suspensa: o motivo aparece ao tentar entrar', () => {
    it('com a senha certa vê data e motivo; com a senha errada, só "credenciais inválidas"', async () => {
        const motivo = '2 vendas entregues sem a nota fiscal exigida, depois dos avisos.';
        await UsuarioSuspensaoService.suspender(vendedora.id, moderadora.id, motivo);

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
