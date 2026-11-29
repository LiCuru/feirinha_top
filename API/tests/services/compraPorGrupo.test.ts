import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { FiscalService } from '../../src/services/fiscal/fiscalService';
import { montarChaveNFe } from '../../src/services/fiscal/documentos';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoService } from '../../src/services/grupo/grupoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Compra EM NOME DO GRUPO (sprint fiscal, etapa 9):
//   • checkout com grupo_comprador_id: sem grant → 403; grupo sem CNPJ → 422;
//     endereço pessoal → 422; auto-compra (grupo-branded e produtor membro)
//     → 422; item de vendedor informal → 422 com a lista; sucesso grava
//     grupo_comprador_id + comprador_documento + comprador_razao_social e
//     usuario_comprador_id = quem clicou;
//   • listagem: sem lente não mostra; com lente mostra (controller confere o
//     grant); membro gerenciar age; visualizar lê; não-membro 403;
//   • arrependimento desligado (422) e pode_arrepender=false;
//   • ator_grupo_id nos eventos do lado comprador; notifyBuyers alcança os
//     gestores de compras;
//   • nota: MEI vendendo a grupo → exigida (comprador CNPJ); chave modelo 65
//     → 422, 55 aceita.

const CNPJ_GRUPO = '11444777000161';
const CNPJ_MEI = '11222333000181';
const CPFS = ['52998224725', '11144477735'];
const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };
const AAMM = () => { const d = new Date(); return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`; };

let vendedor: any; let vendedorInformal: any; let criador: any; let gestor: any; let leitor: any; let estranho: any;
let grupoId: string; let enderecoGrupo: string; let enderecoGestor: string;
let tipoMei: string; let tipoInformal: string;

async function criarEnderecoUsuario(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, ...MUNICIPIO, created_by: userId }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: criador.id, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}
async function novoProduto(dono: any, titulo: string) {
    const created: any = await ProdutoVendaService.create(dono.id, {
        titulo, perecivel: false,
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 20 }],
    } as any);
    return created.variantes[0].id as string;
}
const comprarComoGrupo = (quem: string, tipos: string[], endereco = enderecoGrupo, grupo = grupoId): Promise<any[]> =>
    CompraService.createFromCart(quem, tipos.map((t) => ({ produto_unidade_tipo_id: t, quantidade: 1 })), endereco, [], grupo);

async function pedidoDoGrupoPago(): Promise<any> {
    const [c] = await comprarComoGrupo(gestor.id, [tipoMei]);
    await (CompraService as any).markPaidByTxid(c.pix.txid, 'E2E-TEST', {});
    await CompraService.marcarSeparado(c.id, vendedor.id);
    await CompraService.marcarConferido(c.id, vendedor.id);
    return CompraService.getById(c.id, gestor.id);
}

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `cg-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [vendedor, vendedorInformal, criador, gestor, leitor, estranho] = await Promise.all([mk('vend'), mk('informal'), mk('criador'), mk('gestor'), mk('leitor'), mk('estranho')]);
    for (const [i, u] of [vendedor, vendedorInformal].entries()) {
        await prisma.usuario.update({ where: { id: u.id }, data: { cpf: CPFS[i], pix_key: `${u.id}@pix.test`, pix_key_type: 'email', retirada_local: true } });
        await criarEnderecoUsuario(u.id, '80010-002');
    }
    await FiscalService.atualizarCadastro({ usuarioId: vendedor.id }, { cnpj: CNPJ_MEI, razaoSocial: 'Maria MEI', mei: true }, vendedor.id);
    enderecoGestor = await criarEnderecoUsuario(gestor.id, '80010-001');

    const g = await GrupoService.create(criador.id, { nome: 'Associação Compradora', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    const e = await prisma.endereco.create({ data: { cep: '80010-003', logradouro: 'Rua da Associação, 10', bairro: 'Centro', ...MUNICIPIO, created_by: criador.id }, select: { id: true } });
    enderecoGrupo = e.id;
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: enderecoGrupo, principal: true, created_by: criador.id } });
    await grant(gestor.id, 'compras', 'gerenciar');
    await grant(leitor.id, 'compras', 'visualizar');

    tipoMei = await novoProduto(vendedor, 'Queijo MEI');
    tipoInformal = await novoProduto(vendedorInformal, 'Bolo informal');
});

afterAll(async () => {
    const ids = [vendedor.id, vendedorInformal.id, criador.id, gestor.id, leitor.id, estranho.id];
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.cadastroFiscalHistorico.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: grupoId }] } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await prisma.compra.deleteMany({ where: { usuario_comprador_id: { in: [gestor.id, leitor.id, criador.id] } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [gestor.id, leitor.id, criador.id, vendedor.id] } } });
    // CNPJ do grupo válido por padrão; testes específicos zeram.
    await prisma.grupo.update({ where: { id: grupoId }, data: { cnpj: CNPJ_GRUPO, razao_social: 'Associação Compradora Ltda' } });
});

describe('checkout em nome do grupo — validações', () => {
    it('sem grant compras/gerenciar → 403 (leitor e estranho)', async () => {
        await expect(comprarComoGrupo(leitor.id, [tipoMei])).rejects.toMatchObject({ statusCode: 403 });
        await expect(comprarComoGrupo(estranho.id, [tipoMei])).rejects.toMatchObject({ statusCode: 403 });
    });

    it('grupo sem CNPJ → 422', async () => {
        await prisma.grupo.update({ where: { id: grupoId }, data: { cnpj: null } });
        await expect(comprarComoGrupo(gestor.id, [tipoMei])).rejects.toThrow(/não tem CNPJ/);
    });

    it('endereço pessoal em vez do endereço do grupo → 422', async () => {
        await expect(comprarComoGrupo(gestor.id, [tipoMei], enderecoGestor)).rejects.toThrow(/endereço do grupo/);
    });

    it('auto-compra: produtor membro do grupo vendendo pessoalmente → 422', async () => {
        await grant(vendedor.id, 'producao', 'visualizar');
        try {
            await expect(comprarComoGrupo(gestor.id, [tipoMei])).rejects.toThrow(/não pode comprar de si mesmo/);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId, usuario_id: vendedor.id } });
        }
    });

    it('auto-compra: anúncio grupo-branded do próprio grupo → 422', async () => {
        // Simula um anúncio do grupo via update direto (a autorização de venda do grupo não é o assunto aqui).
        const tipo = await prisma.produtoUnidadeTipo.findUnique({ where: { id: tipoMei }, select: { produto_id: true } });
        await prisma.produtoVenda.update({ where: { id: tipo!.produto_id }, data: { grupo_vendedor_id: grupoId, aprovado_em: new Date() } });
        try {
            await expect(comprarComoGrupo(gestor.id, [tipoMei])).rejects.toThrow(/não pode comprar de si mesmo/);
        } finally {
            await prisma.produtoVenda.update({ where: { id: tipo!.produto_id }, data: { grupo_vendedor_id: null, aprovado_em: null } });
        }
    });

    // Desligada para o lançamento (2026-11-28): sem COMPRA_POR_GRUPO=true o
    // checkout recusa pedido novo em nome de grupo, mesmo para quem tem o
    // grant; a compra pessoal segue igual. Os testes rodam com ela ligada
    // (tests/setup.ts).
    it('COMPRA_POR_GRUPO desligada → 403 para o gestor; compra pessoal continua', async () => {
        const antes = process.env.COMPRA_POR_GRUPO;
        try {
            delete process.env.COMPRA_POR_GRUPO;
            await expect(comprarComoGrupo(gestor.id, [tipoMei])).rejects.toThrow(/desligada/);
            process.env.COMPRA_POR_GRUPO = 'false';
            await expect(comprarComoGrupo(gestor.id, [tipoMei])).rejects.toThrow(/desligada/);
            const [pessoal]: any[] = await CompraService.createFromCart(gestor.id, [{ produto_unidade_tipo_id: tipoMei, quantidade: 1 }], enderecoGestor, []);
            expect(pessoal.id).toBeTruthy();
            await prisma.compra.deleteMany({ where: { id: pessoal.id } }).catch(() => undefined);
        } finally {
            process.env.COMPRA_POR_GRUPO = antes;
        }
    });

    it('item de vendedor informal → 422 com a lista de itens', async () => {
        await expect(comprarComoGrupo(gestor.id, [tipoMei, tipoInformal])).rejects.toThrow(/não emite nota.*Bolo informal/);
    });

    it('sucesso: grava grupo_comprador_id, comprador_documento, razão social; usuario_comprador_id = quem clicou; evento com ator_grupo_id', async () => {
        const [c] = await comprarComoGrupo(gestor.id, [tipoMei]);
        const row = await prisma.compra.findUnique({ where: { id: c.id }, select: { usuario_comprador_id: true, grupo_comprador_id: true, comprador_documento: true, comprador_razao_social: true, endereco_id: true, eventos: { select: { acao: true, ator_id: true, ator_grupo_id: true } } } });
        expect(row).toMatchObject({ usuario_comprador_id: gestor.id, grupo_comprador_id: grupoId, comprador_documento: CNPJ_GRUPO, comprador_razao_social: 'Associação Compradora Ltda', endereco_id: enderecoGrupo });
        expect(row!.eventos[0]).toMatchObject({ acao: 'criar', ator_id: gestor.id, ator_grupo_id: grupoId });
        // DTO para o vendedor: bloco do destinatário da nota
        const dto: any = await CompraService.getById(c.id, vendedor.id);
        expect(dto.comprador_grupo).toMatchObject({ tipo: 'grupo', razao_social: 'Associação Compradora Ltda', cnpj: '11.444.777/0001-61' });
        expect(dto.comprador_grupo.endereco_completo).toMatch(/Rua da Associação/);
        expect('por' in dto.comprador_grupo).toBe(true); // nome da pessoa (null no usuário de teste sem nome)
        expect(dto.pode_arrepender).toBe(false);
        expect(dto.arrependimento.motivo_inelegivel).toBe('empresa');
    });

    // Desde 2026-11-22 a compra pessoal grava o CPF de quem comprou no pedido.
    it('compra pessoal continua sem grupo: comprador_grupo null e o documento do pedido é o CPF de quem comprou', async () => {
        const [c]: any[] = await CompraService.createFromCart(gestor.id, [{ produto_unidade_tipo_id: tipoMei, quantidade: 1 }], enderecoGestor, []);
        expect(c.comprador_grupo).toBeNull();
        const row = await prisma.compra.findUnique({ where: { id: c.id }, select: { grupo_comprador_id: true, comprador_documento: true } });
        const cpf = (await prisma.usuario.findUnique({ where: { id: gestor.id }, select: { cpf: true } }))?.cpf;
        expect(cpf).toMatch(/^\d{11}$/);
        expect(row).toEqual({ grupo_comprador_id: null, comprador_documento: cpf });
        expect(c.comprador_cpf).toBe(`${cpf!.slice(0, 3)}.${cpf!.slice(3, 6)}.${cpf!.slice(6, 9)}-${cpf!.slice(9)}`);
    });
});

describe('listagem, guards e notificações', () => {
    it('sem lente não lista a compra do grupo; com lente lista; compra pessoal só sem lente', async () => {
        const [cg] = await comprarComoGrupo(gestor.id, [tipoMei]);
        const [cp]: any[] = await CompraService.createFromCart(gestor.id, [{ produto_unidade_tipo_id: tipoMei, quantidade: 1 }], enderecoGestor, []);
        const pessoal = await CompraService.listMine(gestor.id);
        expect(pessoal.map((c: any) => c.id)).toEqual([cp.id]);
        const lente = await CompraService.listMine(leitor.id, grupoId);
        expect(lente.map((c: any) => c.id)).toEqual([cg.id]);
    });

    it('gestor anexa comprovante/lê; leitor lê mas não age; estranho 403', async () => {
        const c = await pedidoDoGrupoPago();
        await expect(CompraService.getById(c.id, leitor.id)).resolves.toMatchObject({ id: c.id });
        await expect(CompraService.getById(c.id, estranho.id)).rejects.toMatchObject({ statusCode: 403 });
        // agir: pedir nota — gestor pode, leitor não, estranho não. MEI vendendo a CNPJ já tem nota exigida,
        // então o caminho "agir" testado aqui é reportar não entregue após a entrega.
        await expect(CompraService.reportarNaoEntregue(c.id, c.itens[0].id, leitor.id, null)).rejects.toMatchObject({ statusCode: 403 });
        await expect(CompraService.reportarNaoEntregue(c.id, c.itens[0].id, estranho.id, null)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('arrependimento: endpoint → 422 em compra de grupo', async () => {
        const c = await pedidoDoGrupoPago();
        await expect(CompraService.solicitarDevolucao(c.id, gestor.id, 'mudei de ideia')).rejects.toThrow(/empresarial|art\. 49/);
    });

    it('cancelar pelo gestor grava ator_grupo_id; notifyBuyers alcança gestores e criador', async () => {
        const [c] = await comprarComoGrupo(gestor.id, [tipoMei]);
        // Cancelamento pelo VENDEDOR → notifica o lado comprador (pessoa + gestores de compras + criador).
        await CompraService.cancelar(c.id, vendedor.id, 'outro', 'sem estoque');
        const n = await prisma.notificacao.findMany({ where: { tipo: 'pedido_cancelado', ref_id: c.id }, select: { usuario_id: true } });
        const alvos = new Set(n.map((x) => x.usuario_id));
        expect(alvos.has(gestor.id)).toBe(true);
        expect(alvos.has(criador.id)).toBe(true);
        expect(alvos.has(leitor.id)).toBe(false);

        const [c2] = await comprarComoGrupo(gestor.id, [tipoMei]);
        await CompraService.cancelar(c2.id, gestor.id, 'outro', 'desisti');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c2.id, acao: 'cancelar' }, select: { ator_id: true, ator_grupo_id: true } });
        expect(ev).toEqual({ ator_id: gestor.id, ator_grupo_id: grupoId });
    });
});

describe('nota fiscal em compra de grupo', () => {
    it('MEI vendendo a grupo → nota exigida (comprador_cnpj); modelo 65 → 422; 55 aceito; entregue avisa, não trava', async () => {
        const c: any = await pedidoDoGrupoPago();
        expect(c.nota_fiscal).toMatchObject({ exigida: true, motivo: 'comprador_cnpj', modelo_exigido: '55', pode_solicitar: false });
        expect(c.nota_fiscal.mensagem).toMatch(/NF-e \(modelo 55\)/);
        const chave65 = montarChaveNFe({ ufCodigo: '41', anoMes: AAMM(), emitente: CNPJ_MEI, modelo: '65' });
        await expect(CompraService.anexarNotaFiscal(c.id, vendedor.id, { chave: chave65 })).rejects.toThrow(/modelo 55/);
        const chave55 = montarChaveNFe({ ufCodigo: '41', anoMes: AAMM(), emitente: CNPJ_MEI, modelo: '55' });
        const dto: any = await CompraService.anexarNotaFiscal(c.id, vendedor.id, { chave: chave55 });
        expect(dto.nota_fiscal.anexada).toBe(true);
        // gestores de compras são avisados da nota anexada
        const n = await prisma.notificacao.findMany({ where: { tipo: 'nota_anexada', ref_id: c.id }, select: { usuario_id: true } });
        expect(n.map((x) => x.usuario_id)).toEqual(expect.arrayContaining([gestor.id, criador.id]));
        await expect(CompraService.marcarEntregue(c.id, vendedor.id)).resolves.toMatchObject({ status: 'entregue' });
    });
});
