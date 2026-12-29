import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { lockUser } from '../../src/controllers/accessGrant.controllers';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';

// D178 (2026-12-27) — sem suspensão nem quarentena. Duas medidas:
//   - revogar a venda (pessoa ou grupo): anúncios fora do ar, pedidos sem
//     pagamento cancelados com aviso; os pagos seguem até a entrega;
//   - bloquear a conta para sempre (Segurança), que também revoga a venda.
// O bloqueio por minutos não mexe na venda.

let vendedor: any;
let comprador: any;
let moderadora: any;
let endereco: any;
let slug: string;
let produto: any;
let pendenteId: string;
let comprovadoId: string;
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
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 6 }],
        semente_crioula: false,
    } as any);
    return { ...p, default_tipo_id: p.variantes[0].id };
}

const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status;
const livres = (tipoId: string) => prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } });

beforeEach(async () => {
    vendedor = await createUserWithPassword({ email: `d178-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `d178-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    moderadora = await createUserWithPassword({ email: `d178-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
    slug = `d178-vend-${randomUUID().slice(0, 8)}`;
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
    // E um com comprovante enviado, esperando quem vende conferir.
    const comprovado: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id });
    const img = await prisma.imagem.create({ data: { imagem_url: `d178-${randomUUID()}`, uploaded_by: comprador.id }, select: { id: true } });
    await CompraService.anexarComprovante(comprovado.id, comprador.id, img.id);
    comprovadoId = comprovado.id;
});

afterEach(async () => {
    const ids = [vendedor.id, comprador.id, moderadora.id];
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.denuncia.deleteMany({ where: { denunciante_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioLockout.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

const aprovada = (usuarioId: string) => prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: usuarioId, status: 'aprovada', reviewed_by: moderadora.id, reviewed_at: new Date() } as any });
const ativo = async () => (await prisma.produtoVenda.findUniqueOrThrow({ where: { id: produto.id }, select: { ativo: true } })).ativo;
const avisosDoComprador = () => prisma.notificacao.findMany({ where: { usuario_id: comprador.id }, select: { tipo: true, corpo: true, ref_id: true } });
const SEM_ACUSACAO = /golpe|fraude|boletim|devolução|não se responsabiliza/i;
const comprar = () => CompraService.create(comprador.id, { produto_unidade_tipo_id: produto.default_tipo_id, quantidade: 1, endereco_id: endereco.id });

/** O bloqueio pela rota de verdade, chamado como a tela da Segurança chama. */
async function bloquear(minutos: number) {
    const req: any = { user: { id: moderadora.id }, body: { usuarioId: vendedor.id, durationMinutes: minutos, reason: 'Vendeu e não entregou, três relatos.' }, ip: '127.0.0.1', headers: {}, get: () => undefined };
    const res: any = { statusCode: 200, corpo: null, status(c: number) { this.statusCode = c; return this; }, json(b: any) { this.corpo = b; return this; } };
    await lockUser(req, res);
    return res;
}

describe('D178 — revogar a venda', () => {
    it('pessoa: anúncio sai, só o pedido sem pagamento e sem comprovante cai, com aviso', async () => {
        const a = await aprovada(vendedor.id);
        const r: any = await VendedorAutorizacaoService.revoke(a.id, moderadora.id, 'Entregas sem nota, sem resposta.');
        expect(r).toMatchObject({ status: 'revogada', pedidos_cancelados: 1 });
        expect(await ativo()).toBe(false);
        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(comprovadoId)).toBe('pending');
        expect(await statusDe(pagoId)).toBe('pago');
        expect(await livres(produto.default_tipo_id)).toBe(4);
        const cancelado = (await avisosDoComprador()).find((x) => x.tipo === 'pedido_cancelado' && x.ref_id === pendenteId);
        expect(cancelado?.corpo).toMatch(/não tem mais autorização para vender/);
        expect(cancelado?.corpo).toMatch(/guarde o comprovante do Pix/);
        expect(cancelado?.corpo).not.toMatch(SEM_ACUSACAO);
        await expect(comprar()).rejects.toThrow();
        // Quem vendia continua entrando: confere o Pix enviado e entrega.
        await CompraService.confirmarPagamento(comprovadoId, vendedor.id);
        expect(await statusDe(comprovadoId)).toBe('pago');
    });

    it('quem teve a venda revogada ainda reembolsa: o pedido pago e o cancelado em que o Pix já tinha saído', async () => {
        const a = await aprovada(vendedor.id);
        await VendedorAutorizacaoService.revoke(a.id, moderadora.id, 'Entregas sem nota.');
        const comprovante = async () => (await prisma.imagem.create({ data: { imagem_url: `d178-${randomUUID()}`, uploaded_by: vendedor.id }, select: { id: true } })).id;
        await CompraService.refund(pagoId, vendedor.id, await comprovante());
        expect(await statusDe(pagoId)).toBe('reembolsado');
        await CompraService.anexarComprovanteReembolso(pendenteId, vendedor.id, await comprovante());
        expect(await prisma.compraReembolsoComprovante.count({ where: { compra_id: pendenteId } })).toBe(1);
        // E a tela sabe que é uma revogação, para abrir a área Vender.
        expect((await VendedorAutorizacaoService.tierStatus(vendedor.id) as any).anunciar.solicitacao.status).toBe('revogada');
    });

    it('grupo: o mesmo, sem tocar no que é pessoal de quem anunciou', async () => {
        const pessoal = await novoProduto();
        const grupoId = (await GrupoService.create(vendedor.id, { nome: 'Grupo D178', slug: `d178-g-${randomUUID().slice(0, 8)}` } as any)).id;
        await prisma.produtoVenda.update({ where: { id: produto.id }, data: { grupo_vendedor_id: grupoId, aprovado_em: new Date() } });
        await prisma.compra.updateMany({ where: { usuario_vendedor_id: vendedor.id }, data: { grupo_vendedor_id: grupoId } });
        const a = await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoId, requested_by: vendedor.id, status: 'aprovada', reviewed_by: moderadora.id, reviewed_at: new Date() } as any });
        const r: any = await GrupoVendedorAutorizacaoService.revoke(a.id, moderadora.id, 'Entregas sem nota.');
        expect(r).toMatchObject({ status: 'revogada', pedidos_cancelados: 1 });
        expect(await ativo()).toBe(false);
        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(pagoId)).toBe('pago');
        expect((await prisma.produtoVenda.findUniqueOrThrow({ where: { id: pessoal.id }, select: { ativo: true } })).ativo).toBe(true);
    });

    it('pela denúncia: "revogar_venda" revoga; sem autorização, erro e a denúncia segue pendente', async () => {
        const d = await DenunciaService.file(comprador.id, 'usuario', vendedor.id, { motivo: 'outro', detalhe: null });
        await expect(DenunciaService.review(d.id, moderadora.id, 'procedente', 'revogar_venda', 'x')).rejects.toThrow(/não tem autorização/);
        await expect(DenunciaService.review(d.id, moderadora.id, 'procedente', 'conta_bloqueada', 'x')).rejects.toThrow(/não está bloqueada/);
        expect((await prisma.denuncia.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('pendente');
        await aprovada(vendedor.id);
        const antes: any = (await DenunciaService.list({ tipo: 'usuario' })).find((x: any) => x.id === d.id);
        expect(antes).toMatchObject({ usuario_vende: true, usuario_bloqueado: false });
        await DenunciaService.review(d.id, moderadora.id, 'procedente', 'revogar_venda', 'Não respondeu a ninguém');
        const depois: any = (await DenunciaService.list({ tipo: 'usuario' })).find((x: any) => x.id === d.id);
        expect(depois).toMatchObject({ usuario_vende: false, status: 'procedente', action_taken: 'revogar_venda' });
        expect(await ativo()).toBe(false);
    });
});

describe('D178 — bloquear a conta', () => {
    it('para sempre: revoga a venda, cancela o que não foi pago (dela também como compradora) e avisa quem já pagou', async () => {
        await aprovada(vendedor.id);
        const d = await DenunciaService.file(comprador.id, 'usuario', vendedor.id, { motivo: 'golpe', detalhe: null });
        const res = await bloquear(-1);
        expect(res.statusCode).toBe(201);
        expect(res.corpo).toMatchObject({ indefinite: true, venda_falhou: false, venda: { venda_revogada: true, anuncios_pausados: 1, vendas_canceladas: 2, compradores_avisados: 1 } });
        expect(await prisma.usuarioVendedorAutorizacao.count({ where: { usuario_id: vendedor.id, status: 'aprovada' } })).toBe(0);
        expect(await ativo()).toBe(false);
        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(comprovadoId)).toBe('cancelado');
        expect(await statusDe(pagoId)).toBe('pago');
        const aviso = (await avisosDoComprador()).find((x) => x.tipo === 'vendedor_suspenso' && x.ref_id === pagoId);
        expect(aviso?.corpo).toMatch(/Guarde o comprovante do Pix/);
        expect(aviso?.corpo).not.toMatch(SEM_ACUSACAO);
        // A denúncia pode ser encerrada registrando o bloqueio.
        await DenunciaService.review(d.id, moderadora.id, 'procedente', 'conta_bloqueada', 'Conta bloqueada na Segurança');
        const item: any = (await DenunciaService.list({ tipo: 'usuario' })).find((x: any) => x.id === d.id);
        expect(item).toMatchObject({ usuario_bloqueado: true, action_taken: 'conta_bloqueada' });
    });

    it('para sempre, conta que só compra: os pedidos não pagos dela caem e soltam o estoque', async () => {
        const antes = await livres(produto.default_tipo_id);
        const r = await VendedorAutorizacaoService.encerrarContaBloqueada(comprador.id, moderadora.id, 'Comprovantes falsos.');
        expect(r).toMatchObject({ venda_revogada: false, compras_canceladas: 2 });
        expect(await statusDe(pendenteId)).toBe('cancelado');
        expect(await statusDe(pagoId)).toBe('pago');
        expect(await livres(produto.default_tipo_id)).toBe(antes + 3);
    });

    it('por minutos: a venda não muda', async () => {
        await aprovada(vendedor.id);
        const res = await bloquear(60);
        expect(res.corpo).toMatchObject({ indefinite: false, venda: null });
        expect(await ativo()).toBe(true);
        expect(await statusDe(pendenteId)).toBe('pending');
        expect(await prisma.usuarioVendedorAutorizacao.count({ where: { usuario_id: vendedor.id, status: 'aprovada' } })).toBe(1);
    });
});
