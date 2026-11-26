import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { UserService } from '../../src/services/user/userService';

// F9 (2026-11-25) — conta VENDEDORA suspensa pela moderação. Antes, a
// suspensão só tirava os anúncios da vitrine: o perfil seguia visível, o link
// direto do anúncio abria e fechava compra, e os pedidos em que a conta era a
// vendedora ficavam de pé. E não havia como suspender sem uma denúncia.

let vendedor: any;
let comprador: any;
let moderadora: any;
let endereco: any;
let slug: string;
let produto: any;
let pendenteId: string;
let pagoId: string;

const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };

async function enderecoEm(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', ...MUNICIPIO, created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e;
}

async function novoProduto() {
    const p: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Alface Crespa',
        descricao: 'Colhida hoje',
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 5 }],
        semente_crioula: false,
    } as any);
    return { ...p, default_tipo_id: p.variantes[0].id };
}

const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status;
const livres = (tipoId: string) => prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } });

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `f9-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `f9-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderadora = await createUserWithPassword({ email: `f9-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
    slug = `f9-vend-${randomUUID().slice(0, 8)}`;
    await prisma.usuario.update({
        where: { id: vendedor.id },
        data: { username_slug: slug, perfil_publico: true, pix_key: 'maria@example.com', pix_key_type: 'email', retirada_local: true },
    });
    await enderecoEm(vendedor.id, '01310-200');
    endereco = await enderecoEm(comprador.id, '01310-100');
    produto = await novoProduto();
    // Um pedido só feito (pendente) e um com o Pix já confirmado por quem vende.
    const pendente: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 2, endereco_id: endereco.id });
    pendenteId = pendente.id;
    const pago: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
    await CompraService.confirmarPagamento(pago.id, vendedor.id);
    pagoId = pago.id;
});

afterAll(async () => {
    const ids = [vendedor.id, comprador.id, moderadora.id];
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('F9 — suspender uma conta vendedora', () => {
    it('antes da suspensão: perfil, anúncio e busca da moderação respondem', async () => {
        expect((await UserService.getUserByUsernameSlug(slug) as any).id).toBe(vendedor.id);
        expect((await ProdutoVendaService.getParaVisitante(produto.id) as any).id).toBe(produto.id);
        // A moderação acha pelo endereço, pelo link inteiro e com @.
        for (const ref of [slug, `https://feirinha.example/u/${slug}/`, `@${slug}`, vendedor.id]) {
            const r = await UsuarioSuspensaoService.buscar(ref);
            expect(r.usuario.id).toBe(vendedor.id);
            expect(r.suspenso).toBe(false);
        }
        const r = await UsuarioSuspensaoService.buscar(slug);
        expect(r.anuncios_ativos).toBe(1);
        expect(r.vendas_em_aberto).toBe(2);
        // Nada de e-mail na resposta da busca.
        expect(JSON.stringify(r)).not.toContain('@example.com');
        await expect(UsuarioSuspensaoService.buscar('conta-que-nao-existe-f9')).rejects.toThrow();
        await expect(UsuarioSuspensaoService.buscar('  ')).rejects.toThrow(/endereço do perfil/);
    });

    it('suspender: o pedido não pago é cancelado com aviso, o pago fica e quem comprou é avisado', async () => {
        expect(await livres(produto.default_tipo_id)).toBe(2);
        await UsuarioSuspensaoService.suspender(vendedor.id, moderadora.id, 'Conta suspensa para verificação de identidade.');

        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(pagoId)).toBe('pago');
        // As 2 unidades reservadas no pedido cancelado voltam ao estoque.
        expect(await livres(produto.default_tipo_id)).toBe(4);

        const avisos = await prisma.notificacao.findMany({ where: { usuario_id: comprador.id }, select: { tipo: true, corpo: true, ref_id: true } });
        const cancelado = avisos.find((a) => a.tipo === 'pedido_cancelado' && a.ref_id === pendenteId);
        expect(cancelado?.corpo).toMatch(/suspensa pela moderação/);
        expect(cancelado?.corpo).toMatch(/guarde o comprovante do Pix/);
        const suspenso = avisos.find((a) => a.tipo === 'vendedor_suspenso' && a.ref_id === pagoId);
        expect(suspenso?.corpo).toMatch(/Guarde o comprovante do Pix/);
        // Aviso automático é só o fato: não promete devolução nem acusa ninguém.
        for (const a of [cancelado, suspenso]) expect(a?.corpo).not.toMatch(/golpe|fraude|boletim|devolução|não recebe nem guarda|não se responsabiliza/i);
    });

    it('suspensa: o perfil some, o link direto do anúncio some e ninguém fecha pedido novo', async () => {
        await expect(UserService.getUserByUsernameSlug(slug)).rejects.toThrow(/não encontrado/);
        await expect(UserService.getUsuarioPublicoById(vendedor.id)).rejects.toThrow();
        await expect(ProdutoVendaService.getParaVisitante(produto.id)).rejects.toThrow();
        await expect(ProdutoVendaService.getParaVisitante(produto.id, comprador.id)).rejects.toThrow();
        await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id }))
            .rejects.toThrow(/não está recebendo pedidos/);
        await expect(CompraService.createFromCart(comprador.id, [{ produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1 }], endereco.id))
            .rejects.toThrow(/não está recebendo pedidos/);
        // A moderação ainda acha a conta (para reverter), marcada como suspensa.
        expect((await UsuarioSuspensaoService.buscar(slug)).suspenso).toBe(true);
    });

    it('reativar: perfil e anúncio voltam, e a compra volta a fechar', async () => {
        await UsuarioSuspensaoService.reativar(vendedor.id, moderadora.id, 'Identidade conferida.');
        const perfil: any = await UserService.getUserByUsernameSlug(slug);
        expect(perfil.id).toBe(vendedor.id);
        // O campo interno da suspensão não vaza na resposta pública.
        expect(perfil).not.toHaveProperty('banned');
        expect((await ProdutoVendaService.getParaVisitante(produto.id) as any).id).toBe(produto.id);
        const c: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
        expect(c.status).toBe('pending');
    });
});
