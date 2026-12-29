import { describe, it, expect, beforeEach, afterEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { TetoVendasService } from '../../src/services/marketplace/tetoVendasService';
import { destinosDe } from '../../src/services/marketplace/notificacaoService';

// D179 (2026-12-27): teto de vendas pagas e ainda não entregues. Começa em
// R$ 600, passa a R$ 2.000 quando 5 pessoas diferentes recebem sem reclamação e acaba
// com 10 pessoas e 3 meses. Pedido acima do teto espera a moderação liberar.
const DIA = 24 * 60 * 60 * 1000;
const haDias = (n: number) => new Date(Date.now() - n * DIA);
let vendedor: any; let comprador: any; let outro: any; let moderadora: any;
let tipoId: string; let endC: string; let endO: string;

async function enderecoDe(userId: string) {
    const e = await prisma.endereco.create({ data: { cep: '30110-000', localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}
const comprar = (q: number, quem = comprador, end = endC): Promise<any> => CompraService.create(quem.id, { produto_unidade_tipo_id: tipoId, quantidade: q, endereco_id: end });
const carrinho = (q: number): Promise<any[]> => CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: q }], endC);
const dono = () => ({ usuario_vendedor_id: vendedor.id, grupo_vendedor_id: null });
const teto = async () => (await TetoVendasService.tetoDe(dono())).teto;
const aberto = () => TetoVendasService.emAberto(dono());
/** Pedido já entregue há N dias, direto no banco. */
async function entregue(dias: number, opts: { valor?: number; metodo?: string; acao?: string; quem?: string; grupo?: string } = {}) {
    const c = await prisma.compra.create({ data: {
        usuario_comprador_id: opts.quem ?? comprador.id, usuario_vendedor_id: vendedor.id, grupo_vendedor_id: opts.grupo ?? null, status: 'entregue', total_amount: opts.valor ?? 50, frete_metodo: opts.metodo ?? 'retirada',
        pagamento: { create: { pix_amount: opts.valor ?? 50, pix_status: 'paid', paid_at: haDias(dias + 1) } },
    } as any, select: { id: true } });
    await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'conferido', para_status: 'entregue', acao: 'entregar', criado_em: haDias(dias) } });
    if (opts.acao) await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'entregue', para_status: 'entregue', acao: opts.acao, criado_em: haDias(0) } });
    return c.id;
}
let extras: string[] = [];
/** Compradores diferentes, sem senha (só para contar entregas). */
async function pessoas(n: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) ids.push((await prisma.usuario.create({ data: { email: `teto-x-${randomUUID()}@example.com` } as any, select: { id: true } })).id);
    extras.push(...ids);
    return ids;
}
const avisos = (id: string) => prisma.notificacao.findMany({ where: { usuario_id: id } });
const pedidosDeLiberacao = () => prisma.vendaTetoLiberacao.findMany({ where: { usuario_vendedor_id: vendedor.id, comprador_id: { not: null } } });

beforeEach(async () => {
    process.env.MARKETPLACE_TETO_INICIAL = '600';
    delete process.env.MARKETPLACE_TETO_SEGUNDO;
    [vendedor, comprador, outro, moderadora] = await Promise.all(['v', 'c', 'o', 'm'].map((t) => createUserWithPassword({ email: `teto-${t}-${randomUUID()}@example.com`, senha: 'Senha123!' })));
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'v@example.com', pix_key_type: 'email', retirada_local: true, username_slug: `teto-${randomUUID().slice(0, 8)}` } });
    [, endC, endO] = await Promise.all([enderecoDe(vendedor.id), enderecoDe(comprador.id), enderecoDe(outro.id)]);
    const p: any = await ProdutoVendaService.create(vendedor.id, { titulo: 'Colcha', perecivel: false, unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 100, quantidade_inicial: 60 }] } as any);
    tipoId = p.variantes[0].id;
    const f = await prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' } }) ?? await prisma.funcionalidade.create({ data: { funcionalidade: 'moderacao' } });
    const a = await prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }) ?? await prisma.acesso.create({ data: { acesso: 'gerenciar' } });
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderadora.id, funcionalidade_id: f.id, acesso_id: a.id, granted_by: moderadora.id } });
});
afterEach(async () => {
    const ids = [vendedor.id, comprador.id, outro.id, moderadora.id, ...extras];
    extras = [];
    await prisma.compra.deleteMany({ where: { usuario_vendedor_id: vendedor.id } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedor.id } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.denuncia.deleteMany({ where: { denunciante_id: { in: ids } } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});
afterAll(() => { process.env.MARKETPLACE_TETO_INICIAL = '0'; });

describe('D179 — o teto', () => {
    it('conta o Pix aberto e o pago; acima de R$ 600 o pedido vai para a fila, sem nascer', async () => {
        const c1 = await comprar(3);
        await CompraService.confirmarPagamento(c1.id, vendedor.id);
        expect(await aberto()).toBe(300);
        await comprar(3, outro, endO);
        expect(await aberto()).toBe(600);
        await expect(comprar(1)).rejects.toMatchObject({ code: 'PEDIDO_AGUARDA_LIBERACAO' });
        await expect(comprar(1)).rejects.toThrow(/Avisaremos você quando puder pagar/);
        expect(await prisma.compra.count({ where: { usuario_vendedor_id: vendedor.id } })).toBe(2);
        // Tentar de novo não abre outra linha nem avisa outra vez.
        expect(await pedidosDeLiberacao()).toHaveLength(1);
        expect((await avisos(moderadora.id)).filter((n) => n.tipo === 'moderacao_pedido_grande')).toHaveLength(1);
        expect((await avisos(vendedor.id)).filter((n) => n.tipo === 'venda_aguarda_liberacao')).toHaveLength(1);
    });

    it('dois compradores ao mesmo tempo não passam os dois pelo último espaço', async () => {
        const r = await Promise.allSettled([comprar(4), comprar(4, outro, endO)]);
        expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
        expect(await aberto()).toBe(400);
    });

    it('pelo carrinho: liberado, passa uma vez, sem tomar o lugar das outras vendas', async () => {
        await expect(carrinho(8)).rejects.toMatchObject({ code: 'PEDIDO_AGUARDA_LIBERACAO' });
        const [l] = await pedidosDeLiberacao();
        await TetoVendasService.liberarPedido(l!.id, moderadora.id);
        await expect(TetoVendasService.liberarPedido(l!.id, moderadora.id)).rejects.toThrow(/já foi liberado/);
        const aviso = (await avisos(comprador.id)).find((n) => n.tipo === 'compra_liberada')!;
        expect([...(await destinosDe([aviso as any])).values()][0]).toMatchObject({ url: '/mercado?carrinho=1', lente: 'eu' });
        const [c] = await carrinho(8);
        // Reabrir o carrinho devolve o mesmo Pix; mudar a quantidade para menos reaproveita a liberação.
        expect((await carrinho(8))[0].id).toBe(c.id);
        const [menor] = await carrinho(7);
        await CompraService.confirmarPagamento(menor.id, vendedor.id);
        await comprar(6, outro, endO);
        await expect(carrinho(8)).rejects.toMatchObject({ code: 'PEDIDO_AGUARDA_LIBERACAO' });
    });

    it('a entrega só libera o valor depois de 7 dias (15 no despacho) e com reclamação não libera', async () => {
        await entregue(6, { valor: 10 });
        await entregue(8, { valor: 20 });
        await entregue(8, { valor: 40, metodo: 'correios' });
        await entregue(16, { valor: 80, metodo: 'correios' });
        const reclamado = await entregue(30, { valor: 160, acao: 'nao_recebi' });
        expect(await aberto()).toBe(210);
        await TetoVendasService.resolverQueixa(reclamado, moderadora.id);
        expect(await aberto()).toBe(50);
        await expect(TetoVendasService.resolverQueixa(reclamado, moderadora.id)).rejects.toThrow(/já foi resolvida/);
    });

    it('600 → 2.000 com 5 entregas → sem teto com 10 entregas e 3 meses; denúncia procedente recomeça', async () => {
        const gente = await pessoas(11);
        for (let i = 0; i < 12; i++) await entregue(100); // a mesma pessoa conta uma vez
        for (const q of gente.slice(0, 3)) await entregue(20, { quem: q });
        await entregue(3, { quem: gente[3] }); // ainda não assentou
        await entregue(20, { quem: gente[4], acao: 'nao_recebi' });
        expect(await TetoVendasService.tetoDe(dono())).toMatchObject({ teto: 600, pessoas: 4 });
        await entregue(20, { quem: gente[5] });
        expect(await teto()).toBe(2000);
        for (const q of gente.slice(6, 10)) await entregue(20, { quem: q });
        expect(await teto()).toBe(2000); // 9 pessoas
        await entregue(20, { quem: gente[10] });
        expect(await teto()).toBeNull();
        await prisma.denuncia.create({ data: { usuario_id: vendedor.id, denunciante_id: comprador.id, motivo: 'golpe' } as any });
        expect(await teto()).toBeNull(); // pendente não tira nada de ninguém
        await prisma.denuncia.updateMany({ where: { usuario_id: vendedor.id }, data: { status: 'procedente', reviewed_at: new Date() } });
        expect(await teto()).toBe(600);
    });

    it('10 pessoas sem 3 meses ainda têm teto; no grupo, compra de quem é do grupo não conta', async () => {
        const gente = await pessoas(10);
        for (const q of gente) await entregue(20, { quem: q });
        expect(await teto()).toBe(2000);
        const g: any = await GrupoService.create(vendedor.id, { nome: 'Grupo Teto', slug: `teto-g-${randomUUID().slice(0, 8)}` } as any);
        await entregue(20, { grupo: g.id, quem: vendedor.id });
        await entregue(20, { grupo: g.id, quem: gente[0] });
        expect(await TetoVendasService.tetoDe({ usuario_vendedor_id: null, grupo_vendedor_id: g.id })).toMatchObject({ teto: 600, pessoas: 1 });
        await prisma.compra.deleteMany({ where: { grupo_vendedor_id: g.id } });
        await prisma.grupo.delete({ where: { id: g.id } });
    });

    it('"Tirar o teto" e "Voltar o teto"; zero no ambiente desliga tudo', async () => {
        await TetoVendasService.definirSemTeto('usuario', vendedor.id, true, moderadora.id);
        await comprar(9);
        await TetoVendasService.definirSemTeto('usuario', vendedor.id, false, moderadora.id);
        await expect(comprar(1)).rejects.toMatchObject({ code: 'PEDIDO_AGUARDA_LIBERACAO' });
        process.env.MARKETPLACE_TETO_INICIAL = '0';
        await comprar(1);
    });
});

describe('D179 — "Não recebi" e "Ver a compra"', () => {
    it('pago e atrasado: avisa quem vende e a moderação uma vez; a moderação vê a compra, sem dado pessoal', async () => {
        const c = await comprar(2);
        await CompraService.confirmarPagamento(c.id, vendedor.id);
        await expect(CompraService.naoRecebi(c.id, comprador.id)).rejects.toThrow(/ainda está no prazo/);
        await expect(TetoVendasService.verCompra(c.id, moderadora.id)).rejects.toThrow(/reclamação ou denúncia/);
        await prisma.pagamentoPix.update({ where: { compra_id: c.id }, data: { paid_at: haDias(8) } });
        expect(((await CompraService.getById(c.id, comprador.id)) as any).nao_recebi).toEqual({ pode: true, avisado: false });
        await expect(CompraService.naoRecebi(c.id, outro.id)).rejects.toThrow();
        const depois: any = await CompraService.naoRecebi(c.id, comprador.id);
        expect(depois).toMatchObject({ status: 'pago', nao_recebi: { pode: false, avisado: true } });
        await expect(CompraService.naoRecebi(c.id, comprador.id)).rejects.toThrow(/já foi avisada/);
        expect((await avisos(moderadora.id)).filter((n) => n.tipo === 'moderacao_nao_recebi')).toHaveLength(1);
        expect((await avisos(vendedor.id)).filter((n) => n.tipo === 'pedido_nao_entregue')).toHaveLength(1);

        const vista = await TetoVendasService.verCompra(c.id, moderadora.id);
        expect(vista).toMatchObject({ total: 200, pago: true, itens: [{ titulo: 'Colcha', quantidade: 2 }] });
        expect(JSON.stringify(vista)).not.toMatch(/endereco|cep|cpf|whatsapp|email/i);
        expect(await prisma.adminActionLog.count({ where: { admin_id: moderadora.id, action: 'ver_compra', target_id: c.id } })).toBe(1);

        const painel = await TetoVendasService.painel();
        expect(painel.queixas.find((q) => q.compra_id === c.id)).toMatchObject({ valor: 200, motivo: 'nao_recebi', vendedor: { tipo: 'usuario', id: vendedor.id } });
        expect(painel.vendedores.find((v) => v.id === vendedor.id)).toMatchObject({ em_aberto: 200, teto: 600 });
        expect(painel.pago_nao_entregue).toBeGreaterThanOrEqual(200);
    });

    it('devolução sem resposta: conta bloqueada para sempre não vira "reembolsado"; sem bloqueio, vira', async () => {
        const preparar = async () => {
            const id = await entregue(1);
            await prisma.compra.update({ where: { id }, data: { status: 'devolucao_solicitada' } });
            await prisma.compraStatusEvento.create({ data: { compra_id: id, de_status: 'entregue', para_status: 'devolucao_solicitada', acao: 'solicitar_devolucao', criado_em: haDias(9) } });
            return id;
        };
        const status = async (id: string) => (await prisma.compra.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
        const livre = await preparar();
        await CompraService.autoAceitarDevolucoesSilenciosas();
        expect(await status(livre)).toBe('reembolsado');
        const presa = await preparar();
        await prisma.usuarioLockout.create({ data: { usuario_id: vendedor.id, locked_until: new Date(Date.now() + 100 * 365 * DIA) } as any });
        await CompraService.autoAceitarDevolucoesSilenciosas();
        await CompraService.autoAceitarDevolucoesSilenciosas();
        expect(await status(presa)).toBe('devolucao_solicitada');
        const doComprador = (await avisos(comprador.id)).filter((n) => n.ref_id === presa);
        expect(doComprador).toHaveLength(1);
        expect(doComprador[0]!.corpo).toMatch(/Guarde o comprovante do Pix/);
        expect((await TetoVendasService.painel()).queixas.some((q) => q.compra_id === presa && q.motivo === 'devolucao_sem_conta')).toBe(true);
    });
});
