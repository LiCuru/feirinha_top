import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { EfiPixService } from '../../src/services/marketplace/efiPixService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoService } from '../../src/services/grupo/grupoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Controle de estoque em anúncio GRUPO-BRANDED (grupo_vendedor_id). A mecânica
// de estoque é a mesma do anúncio pessoal (uma linha em produto_unidade por
// unidade: disponivel → reservado → vendido | devolvido, ou de volta a
// disponivel no cancelamento) — o que muda no grupo é QUEM pode mexer, SE o
// anúncio pode ser comprado e o efeito colateral de toda edição (volta à fila
// de aprovação). A suíte do marketplace já cobre a corrida (SKIP LOCKED), o
// TTL da reserva e o reembolso em anúncio pessoal; aqui só o que é do grupo:
//   1. co-membro com produtos/gerenciar ajusta o estoque de anúncio alheio, e
//      o anúncio volta à fila;
//   2. produtos/visualizar e estranho → 403;
//   3. ajuste absoluto com reservas em pé só mexe nas 'disponivel';
//   4. anúncio pendente de aprovação não vende, mesmo com estoque — e a edição
//      derruba a venda até re-aprovar;
//   5. cancelamento pela gestora devolve; Pix confirmado vende; reembolso não
//      volta à prateleira (devolvido é terminal);
//   6. repasse atrasado (D48, 2026-09-16) tira o grupo da venda inteiro:
//      anunciar, aprovar, vitrine e checkout; o ajuste de estoque do que
//      está no ar segue (é só edição, e a edição já derruba o endosso).

const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };

let criador: any; let gerente: any; let leitor: any; let estranho: any; let comprador: any; let comprador2: any;
let grupoId: string; let enderecoComprador: string; let enderecoComprador2: string;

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
/** Identidade aprovada — pré-requisito da lente (gate testado na suíte própria). */
async function aprovarIdentidade(uid: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: `doc-${uid}`, uploaded_by: uid }, select: { id: true } });
    await prisma.usuarioIdentidade.create({ data: { usuario_id: uid, imagem_id: img.id, status: 'aprovada' } });
}

/** Anúncio do grupo cadastrado pelo CRIADOR (para o co-membro editar algo que não é dele). */
async function anuncioDoGrupo(quantidade: number, opts: { aprovar?: boolean; autor?: any } = {}) {
    const autor = opts.autor ?? criador;
    const created: any = await ProdutoVendaService.create(autor.id, {
        titulo: `Farinha ${randomUUID().slice(0, 6)}`, perecivel: false,
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: quantidade }],
    } as any, grupoId);
    if (opts.aprovar !== false) await ProdutoVendaService.aprovar(criador.id, grupoId, created.id);
    return { id: created.id as string, tipoId: created.variantes[0].id as string };
}

/** Fotografia do estoque real: quantas linhas em cada status da variante. */
async function contagem(tipoId: string): Promise<Record<string, number>> {
    const rows = await prisma.produtoUnidade.groupBy({ by: ['status'], where: { produto_unidade_tipo_id: tipoId }, _count: { _all: true } });
    const out: Record<string, number> = { disponivel: 0, reservado: 0, vendido: 0, devolvido: 0 };
    for (const r of rows) out[r.status] = r._count._all;
    return out;
}

const disponivelNaVitrine = async (produtoId: string) => ((await ProdutoVendaService.getById(produtoId)) as any).quantidade_disponivel_total as number;
const naFila = async (produtoId: string) => (await ProdutoVendaService.listPendentesAprovacao(criador.id, grupoId)).some((p: any) => p.id === produtoId);
const ajustarEstoque = (produtoId: string, tipoId: string, quem: any, quantidade_disponivel: number) =>
    ProdutoVendaService.update(produtoId, quem.id, { unidades_tipo_patch: [{ id: tipoId, quantidade_disponivel }] } as any);
const comprar = (quem: any, tipoId: string, quantidade: number, endereco = enderecoComprador): Promise<any> =>
    CompraService.create(quem.id, { produto_unidade_tipo_id: tipoId, quantidade, endereco_id: endereco });

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `eg-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [criador, gerente, leitor, estranho, comprador, comprador2] = await Promise.all([mk('criador'), mk('gerente'), mk('leitor'), mk('estranho'), mk('comp'), mk('comp2')]);
    for (const u of [criador, gerente, leitor]) await aprovarIdentidade(u.id);

    const g = await GrupoService.create(criador.id, { nome: 'Associação do Estoque', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    // Endereço principal do grupo define a área atendida; retirada no local é
    // o método de entrega mínimo para o checkout aceitar a compra.
    const e = await prisma.endereco.create({ data: { cep: '80010-003', logradouro: 'Rua do Estoque, 1', ...MUNICIPIO, created_by: criador.id }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: e.id, principal: true, created_by: criador.id } });
    await prisma.grupo.update({ where: { id: grupoId }, data: { retirada_local: true } });

    await grant(gerente.id, 'produtos', 'gerenciar');
    await grant(leitor.id, 'produtos', 'visualizar');

    enderecoComprador = await criarEnderecoUsuario(comprador.id, '80010-001');
    enderecoComprador2 = await criarEnderecoUsuario(comprador2.id, '80010-002');
});

afterAll(async () => {
    const ids = [criador.id, gerente.id, leitor.id, estranho.id, comprador.id, comprador2.id];
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { grupo_vendedor_id: grupoId }] } });
    await prisma.produtoVenda.deleteMany({ where: { OR: [{ usuario_vendedor_id: { in: ids } }, { grupo_vendedor_id: grupoId }] } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await prisma.compra.deleteMany({ where: { usuario_comprador_id: { in: [comprador.id, comprador2.id] } } });
    // EFI mocked (restoreMocks:true → re-spy a cada teste).
    jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
        txid: 'tx' + randomUUID().replace(/-/g, ''), locId: null, pixCopiaCola: '00020126BRPIX' + a.valorCentavos, qrcodeImagem: null, expiracaoSegundos: 3600,
    })) as any);
});

describe('estoque de anúncio do grupo — quem mexe', () => {
    it('1. co-membro com produtos/gerenciar ajusta o estoque de anúncio que outro cadastrou; o anúncio volta à fila', async () => {
        const { id, tipoId } = await anuncioDoGrupo(5);
        expect(await naFila(id)).toBe(false);
        expect(await disponivelNaVitrine(id)).toBe(5);

        // Gerente não é o autor (usuario_vendedor_id = criador) — o grant basta.
        await ajustarEstoque(id, tipoId, gerente, 8);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 8, reservado: 0 });

        // Toda edição de anúncio do grupo derruba o endosso: volta à fila com
        // aprovado_em nulo e o histórico registra quem mandou de volta.
        expect(await naFila(id)).toBe(true);
        const row = await prisma.produtoVenda.findUnique({ where: { id }, select: { aprovado_em: true, usuario_vendedor_id: true } });
        expect(row).toEqual({ aprovado_em: null, usuario_vendedor_id: criador.id });
        const hist = await ProdutoVendaService.historico(gerente.id, id, grupoId) as any[];
        const volta = hist.find((e) => e.tipo === 'enviado_para_aprovacao');
        expect(volta?.usuario?.id).toBe(gerente.id);

        // Reduzir também funciona e nunca deixa negativo.
        await ajustarEstoque(id, tipoId, gerente, 2);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 2 });
        await ajustarEstoque(id, tipoId, gerente, 0);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 0 });

        // Cada ajuste deixa rastro: +3 (5→8), -6 (8→2), -2 (2→0), com quem fez.
        const hist2 = await ProdutoVendaService.historico(gerente.id, id, grupoId) as any[];
        const estoque = hist2.filter((e) => e.tipo === 'estoque_adicionado' || e.tipo === 'estoque_removido').map((e) => [e.tipo, e.detalhe, e.usuario?.id]);
        expect(estoque).toEqual([
            ['estoque_adicionado', '+3', gerente.id],
            ['estoque_removido', '-6', gerente.id],
            ['estoque_removido', '-2', gerente.id],
        ]);
        // Ajuste sem mudança (0 → 0) não gera evento.
        await ajustarEstoque(id, tipoId, gerente, 0);
        const hist3 = await ProdutoVendaService.historico(gerente.id, id, grupoId) as any[];
        expect(hist3.filter((e) => e.tipo === 'estoque_removido').length).toBe(2);
    });

    it('2. produtos/visualizar e estranho não ajustam o estoque (403); o estoque fica como estava', async () => {
        const { id, tipoId } = await anuncioDoGrupo(5);
        await expect(ajustarEstoque(id, tipoId, leitor, 50)).rejects.toMatchObject({ statusCode: 403 });
        await expect(ajustarEstoque(id, tipoId, estranho, 50)).rejects.toMatchObject({ statusCode: 403 });
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 5 });
        // A tentativa recusada não mexe no endosso.
        expect(await naFila(id)).toBe(false);
    });

    it('3. ajuste absoluto com pedidos pendentes: só as disponíveis mudam; as reservadas ficam intactas', async () => {
        const { id, tipoId } = await anuncioDoGrupo(20);
        const pedido = await comprar(comprador, tipoId, 3);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 17, reservado: 3 });

        // "Tem 5 na prateleira" — alvo absoluto: 12 disponíveis somem, as 3
        // reservadas continuam presas ao pedido.
        await ajustarEstoque(id, tipoId, gerente, 5);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 5, reservado: 3 });
        const presas = await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'reservado', reservado_por: comprador.id } });
        expect(presas).toBe(3);

        // Zerar não cancela o pedido pendente.
        await ajustarEstoque(id, tipoId, gerente, 0);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 0, reservado: 3 });
        expect((await prisma.compra.findUnique({ where: { id: pedido.id }, select: { status: true } }))?.status).toBe('pending');

        // Re-aprovar (a edição derrubou o endosso) e tentar comprar: sem estoque.
        await ProdutoVendaService.aprovar(criador.id, grupoId, id);
        await expect(comprar(comprador2, tipoId, 1, enderecoComprador2)).rejects.toThrow(/indisponível/i);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 0, reservado: 3 });

        // Repor acima do que havia: só cria o que falta.
        await ajustarEstoque(id, tipoId, gerente, 25);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 25, reservado: 3 });
        expect(await disponivelNaVitrine(id)).toBe(25);
    });
});

describe('estoque de anúncio do grupo — quando vende', () => {
    it('4. anúncio pendente de aprovação não vende mesmo com estoque; a edição derruba a venda até re-aprovar', async () => {
        const { id, tipoId } = await anuncioDoGrupo(5, { aprovar: false });
        await expect(comprar(comprador, tipoId, 1)).rejects.toThrow(/aguarda a aprovação/i);
        // A recusa vem ANTES da reserva: nada fica preso.
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 5, reservado: 0 });

        await ProdutoVendaService.aprovar(criador.id, grupoId, id);
        await comprar(comprador, tipoId, 1);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 4, reservado: 1 });

        // Qualquer edição (aqui, o título) tira o anúncio da venda de novo.
        await ProdutoVendaService.update(id, gerente.id, { titulo: 'Farinha torrada' } as any);
        await expect(comprar(comprador2, tipoId, 1, enderecoComprador2)).rejects.toThrow(/aguarda a aprovação/i);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 4, reservado: 1 });

        await ProdutoVendaService.aprovar(criador.id, grupoId, id);
        await comprar(comprador2, tipoId, 1, enderecoComprador2);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 3, reservado: 2 });
    });

    it('5. gestora cancela → volta à prateleira; Pix confirmado → vendido; reembolso → devolvido (não volta à prateleira)', async () => {
        jest.spyOn(EfiPixService, 'refund').mockResolvedValue({ id: 'rf' + randomUUID().replace(/-/g, ''), status: 'DEVOLVIDO' } as any);
        const { id, tipoId } = await anuncioDoGrupo(5);

        // Cancelamento pela gestora (grant produtos/gerenciar, não é a autora).
        const c1 = await comprar(comprador, tipoId, 2);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 3, reservado: 2 });
        await CompraService.cancelar(c1.id, gerente.id, 'sem_estoque', null);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 5, reservado: 0 });
        expect(await disponivelNaVitrine(id)).toBe(5);
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c1.id, acao: 'cancelar' }, select: { ator_id: true } });
        expect(ev?.ator_id).toBe(gerente.id);

        // Pix confirmado: reservado → vendido; a vitrine mostra 3.
        const c2 = await comprar(comprador, tipoId, 2);
        await (CompraService as any).markPaidByTxid(c2.pix.txid, 'E2E-TEST', {});
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 3, reservado: 0, vendido: 2 });
        expect(await disponivelNaVitrine(id)).toBe(3);
        // Pago não cancela mais.
        await expect(CompraService.cancelar(c2.id, gerente.id, 'sem_estoque', null)).rejects.toThrow(/não pode mais ser cancelado/i);

        // Reembolso pela gestora (Pix manual → exige comprovante): vendido →
        // devolvido, estado terminal. A vitrine continua em 3; repor é decisão
        // humana (ajuste de estoque), não automática.
        const prova = await prisma.imagem.create({ data: { imagem_url: `http://x/${randomUUID()}.jpg`, uploaded_by: gerente.id, mime_type: 'image/png' } });
        const refunded = await CompraService.refund(c2.id, gerente.id, prova.id);
        expect(refunded.status).toBe('reembolsado');
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 3, vendido: 0, devolvido: 2 });
        expect(await disponivelNaVitrine(id)).toBe(3);

        // Nem o cancelamento nem o reembolso viram "reposição" no histórico —
        // só a criação de unidades novas conta como estoque_adicionado.
        const hist = await ProdutoVendaService.historico(gerente.id, id, grupoId) as any[];
        expect(hist.some((e) => e.tipo === 'estoque_adicionado')).toBe(false);
    });

    it('5b. histórico lido pelo COMPRADOR numa venda de grupo atribui as ações ao grupo, nunca ao membro; o lado vendedor vê a pessoa', async () => {
        const { tipoId } = await anuncioDoGrupo(5);
        const c = await comprar(comprador, tipoId, 1);
        // Gestora (não é a autora do anúncio) cancela: ação do lado vendedor.
        await CompraService.cancelar(c.id, gerente.id, 'sem_estoque', null);

        const visaoComprador: any = await CompraService.getById(c.id, comprador.id);
        const cancel = visaoComprador.eventos.find((e: any) => e.acao === 'cancelar');
        expect(cancel.por.id).toBe(grupoId);
        expect(cancel.por.grupo).toBe(true);
        expect(visaoComprador.workflow.cancelado.por.id).toBe(grupoId);
        // O produtor não vai; o vendedor que o comprador conhece é o grupo.
        expect(visaoComprador.vendedor).toBeNull();
        expect(visaoComprador.grupo_vendedor.id).toBe(grupoId);
        // A própria ação do comprador (criar) continua em nome dele.
        expect(visaoComprador.workflow.criado.por.id).toBe(comprador.id);
        // Lista de Minhas compras: mesma máscara.
        const lista: any[] = await CompraService.listMine(comprador.id);
        const naLista = lista.find((x) => x.id === c.id);
        expect(naLista.eventos.find((e: any) => e.acao === 'cancelar').por.id).toBe(grupoId);
        expect(naLista.vendedor).toBeNull();
        // Em nenhum lugar do JSON do comprador aparece o id da gestora.
        expect(JSON.stringify(visaoComprador)).not.toContain(gerente.id);
        expect(JSON.stringify(naLista)).not.toContain(gerente.id);

        // Lado vendedor: a parte vendedora vê quem fez.
        const visaoVendedor: any = await CompraService.getById(c.id, criador.id);
        expect(visaoVendedor.eventos.find((e: any) => e.acao === 'cancelar').por.id).toBe(gerente.id);
        expect(visaoVendedor.vendedor.id).toBe(criador.id);
    });

    it('6. repasse atrasado: grupo sai da vitrine, checkout recusa sem expor valores, aprovar e anunciar travam; ajuste de estoque segue', async () => {
        const { id, tipoId } = await anuncioDoGrupo(5);
        const pendente = await comprar(comprador, tipoId, 1);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 4, reservado: 1 });
        expect((await ProdutoVendaService.search({})).items.some((p: any) => p.id === id)).toBe(true);

        // O grupo entra em atraso (a conta real tem suíte própria:
        // grupoRepasseAtraso.test.ts; aqui só o efeito dela).
        const atraso = { atrasado: true, limite_dias: 30, dias: 45, total: 50, total_atrasado: 30, favorecidos: [{ nome: 'Joana', total: 50, atrasado: 30, dias: 45 }] } as any;
        jest.spyOn(GrupoRepasseService, 'atrasoDoGrupo').mockResolvedValue(atraso);
        jest.spyOn(GrupoRepasseService, 'gruposEmAtraso').mockResolvedValue(new Set([grupoId]));

        // Vitrine: some. Checkout avulso e do carrinho: recusam com mensagem
        // para o comprador, sem o valor da dívida. Nada fica reservado.
        expect((await ProdutoVendaService.search({})).items.some((p: any) => p.id === id)).toBe(false);
        // A página pública do grupo sabe que é suspensão, não prateleira vazia.
        const slug = (await prisma.grupo.findUniqueOrThrow({ where: { id: grupoId }, select: { username_slug: true } })).username_slug!;
        expect((await GrupoService.getPublicBySlug(slug)).vendas_suspensas).toBe(true);
        await expect(comprar(comprador2, tipoId, 1, enderecoComprador2)).rejects.toThrow(/suspenso no momento/);
        await expect(CompraService.createFromCart(comprador2.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], enderecoComprador2, []))
            .rejects.toThrow(/suspenso no momento/);
        const erroComprador = await comprar(comprador2, tipoId, 1, enderecoComprador2).catch((e: Error) => e);
        expect(String(erroComprador.message)).not.toMatch(/R\$/);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 4, reservado: 1 });

        // Quem gere o grupo vê quanto e a quem: anunciar e aprovar travam.
        await expect(anuncioDoGrupo(3, { autor: gerente })).rejects.toThrow(/atrasado há 45 dias: R\$ 30,00/);
        await ajustarEstoque(id, tipoId, gerente, 10);   // edição segue (e derruba o endosso)
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 10, reservado: 1 });
        await expect(ProdutoVendaService.aprovar(criador.id, grupoId, id)).rejects.toThrow(/atrasado há 45 dias/);
        expect(await naFila(id)).toBe(true);

        // O pedido já feito não é tocado: a gestora ainda confirma o pagamento.
        await (CompraService as any).markPaidByTxid(pendente.pix.txid, 'E2E-TEST', {});
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 10, reservado: 0, vendido: 1 });

        // Pagou o atraso: tudo volta.
        jest.restoreAllMocks();
        jest.spyOn(EfiPixService, 'createCharge').mockImplementation((async (a: any) => ({
            txid: 'tx' + randomUUID().replace(/-/g, ''), locId: null, pixCopiaCola: '00020126BRPIX' + a.valorCentavos, qrcodeImagem: null, expiracaoSegundos: 3600,
        })) as any);
        await ProdutoVendaService.aprovar(criador.id, grupoId, id);
        expect((await ProdutoVendaService.search({})).items.some((p: any) => p.id === id)).toBe(true);
        expect((await GrupoService.getPublicBySlug(slug)).vendas_suspensas).toBe(false);
        await comprar(comprador2, tipoId, 1, enderecoComprador2);
        expect(await contagem(tipoId)).toMatchObject({ disponivel: 9, reservado: 1, vendido: 1 });
    });
});
