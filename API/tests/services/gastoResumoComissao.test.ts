import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GastoService } from '../../src/services/gasto/gastoService';

process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * Visão "Comissão" de Finanças do grupo (2026-10-13): a parte do grupo nas
 * vendas dos membros, somada para todos — por pessoa e por produto. As compras
 * são fabricadas direto no banco com o split real, como na suíte D42.
 */
const EMAIL = (l: string) => `test-comissao-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function makeUser(label: string, nome: string, pix: string | null = null) {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true, pix_key: pix } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome } });
    return u.id;
}

async function grant(granterId: string, grupoId: string, targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id });
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

describe('Finanças do grupo — visão Comissão', () => {
    let gestoraId: string; let joanaId: string; let pedroId: string;
    let grupoId: string;
    let cidaId: string; let joanaPessoaId: string;
    let anuncioCida: any; let anuncioJoana: any; let anuncioGrupo: any;
    const compras: string[] = [];

    async function tipoDe(produtoId: string) {
        return (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: produtoId }, select: { id: true } }))!.id;
    }

    /** Compra paga há `diasAtras` dias, com o split real congelado. */
    async function compraFabricada(itens: Array<{ produto: any; preco: number; qtd: number }>, diasAtras = 3) {
        const produtores = itens.map((i) => ({ sellerId: i.produto.usuario_vendedor_id ?? gestoraId, pessoaId: i.produto.responsavel_pessoa_id ?? null, subtotal: i.preco * i.qtd }));
        const split = await (CompraService as any).computeSplit(produtores, grupoId, 0);
        const quando = new Date(Date.now() - diasAtras * 24 * 3600 * 1000);
        const c = await prisma.compra.create({
            data: {
                usuario_comprador_id: pedroId, grupo_vendedor_id: grupoId, usuario_vendedor_id: gestoraId,
                status: 'entregue', total_amount: split.total, paid_at: quando, timestamp: quando,
                liberacao_prevista: new Date(Date.now() - 24 * 3600 * 1000),
            },
            select: { id: true },
        });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_amount: split.total, pix_status: 'paid', paid_at: quando, splits: split.splits, seller_amount: split.seller_amount, platform_amount: split.platform_amount, split_mode: 'manual' },
        });
        for (const i of itens) {
            await prisma.compraProduto.create({
                data: { compra_id: c.id, post_id: i.produto.id, produto_unidade_tipo_id: await tipoDe(i.produto.id), quantidade: i.qtd, preco_unitario_snapshot: i.preco, quantidade_por_unidade_snapshot: 1, titulo_snapshot: i.produto.titulo ?? 'item' },
            });
        }
        compras.push(c.id);
        return c.id;
    }

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Maria Gestora', 'maria@pix');
        joanaId = await makeUser('joana', 'Joana Produtora', 'joana@pix');
        pedroId = await makeUser('pedro', 'Pedro Comprador');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Comissão', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        // 10% para o grupo em toda venda.
        await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 10, created_by: gestoraId } });
        const end = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: end.id, principal: true, created_by: gestoraId } });
        await grant(gestoraId, grupoId, joanaId, 'producao', 'visualizar');
        cidaId = (await GrupoPessoaService.criar(grupoId, gestoraId, { nome: 'Dona Cida', pix_key: 'cida@pix' })).id;
        joanaPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === joanaId)!.id;
        // 2026-10-26: só pessoa marcada como produtora pode ser responsável por anúncio.
        await GrupoPessoaService.atualizar(grupoId, gestoraId, cidaId, { produtora_autorizada: true });
        await GrupoPessoaService.atualizar(grupoId, gestoraId, joanaPessoaId, { produtora_autorizada: true });
        // O anúncio sem escolha herda quem anuncia (a gestora) — só se ela também estiver marcada.
        const gestoraPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === gestoraId)!.id;
        await GrupoPessoaService.atualizar(grupoId, gestoraId, gestoraPessoaId, { produtora_autorizada: true });
        const novo = (titulo: string, preco: number, responsavel?: string | null) => ProdutoVendaService.create(gestoraId, {
            titulo, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco, quantidade_inicial: 9 }],
            ...(responsavel !== undefined ? { responsavel_pessoa_id: responsavel } : {}),
        } as any, grupoId);
        anuncioCida = await novo('Farinha da Cida', 10, cidaId);
        anuncioJoana = await novo('Couve da Joana', 20, joanaPessoaId);
        anuncioGrupo = await novo('Cesta do grupo', 5); // sem escolha: é de quem anuncia (a gestora), nunca "do grupo" (2026-10-20)
        const rows = await prisma.produtoVenda.findMany({ where: { id: { in: [anuncioCida.id, anuncioJoana.id, anuncioGrupo.id] } }, select: { id: true, usuario_vendedor_id: true, responsavel_pessoa_id: true } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        for (const a of [anuncioCida, anuncioJoana, anuncioGrupo]) Object.assign(a, byId.get(a.id));
        await compraFabricada([{ produto: anuncioCida, preco: 10, qtd: 1 }, { produto: anuncioJoana, preco: 20, qtd: 1 }], 3);
        await compraFabricada([{ produto: anuncioGrupo, preco: 5, qtd: 1 }], 3);
        // Fora do período de 7 dias.
        await compraFabricada([{ produto: anuncioGrupo, preco: 5, qtd: 2 }], 40);
    });

    afterAll(async () => {
        const ids = [gestoraId, joanaId, pedroId];
        await prisma.repasse.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compraProduto.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: { in: compras } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoCommission.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('soma a parte do grupo de todas as vendas, por pessoa e por produto', async () => {
        const r: any = await GastoService.resumoComissao(grupoId, {});
        expect(r.totais.compras).toBe(3);
        expect(r.totais.vendido).toBe(45);   // 30 + 5 + 10
        expect(r.totais.grupo).toBe(4.5);    // 10%
        expect(r.totais.sem_divisao).toBe(0);

        const porNome = Object.fromEntries(r.pessoas.map((p: any) => [p.nome, p]));
        expect(porNome['Dona Cida']).toMatchObject({ vendido: 10, parte_grupo: 1 });
        expect(porNome['Joana Produtora']).toMatchObject({ vendido: 20, parte_grupo: 2 });
        // Anúncio sem responsável: quem publicou (nome atual da conta).
        expect(porNome['Maria Gestora']).toMatchObject({ vendido: 15, parte_grupo: 1.5, compras: 2 });

        const porProduto = Object.fromEntries(r.produtos.map((p: any) => [p.titulo, p]));
        expect(porProduto['Couve da Joana']).toMatchObject({ unidades: 1, vendido: 20, parte_grupo: 2 });
        expect(porProduto['Cesta do grupo']).toMatchObject({ unidades: 3, vendido: 15, parte_grupo: 1.5 });
        expect(porProduto['Cesta do grupo'].compras).toHaveLength(2);
        // Maior comissão primeiro.
        expect(r.produtos[0].titulo).toBe('Couve da Joana');
    });

    it('Finanças do grupo: a linha de anúncio vendido sem produção traz o id do anúncio e a dona dele (2026-10-14)', async () => {
        const r: any = await GastoService.resumo(gestoraId, {}, grupoId);
        const linha = r.por_especie.find((e: any) => e.produto_row_id === anuncioCida.id);
        expect(linha).toBeTruthy();
        expect(linha.especie_id).toBeNull();
        expect(linha.produto_artesanal_id).toBeNull();
        expect(linha.vendas).toHaveLength(1);
        expect(linha.vendas[0]).toMatchObject({ produto_id: anuncioCida.id, responsavel: { id: cidaId, nome: 'Dona Cida', sem_conta: true } });
        const daGestora = r.por_especie.find((e: any) => e.produto_row_id === anuncioGrupo.id);
        expect(daGestora.vendas[0].responsavel).toMatchObject({ nome: 'Maria Gestora', sem_conta: false });
    });

    it('respeita o período: só as vendas pagas dentro dele', async () => {
        const d = (dias: number) => new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString().slice(0, 10);
        const r: any = await GastoService.resumoComissao(grupoId, { from: d(7), to: d(0) });
        expect(r.totais.compras).toBe(2);
        expect(r.totais.vendido).toBe(35);
        expect(r.totais.grupo).toBe(3.5);
        const vazio: any = await GastoService.resumoComissao(grupoId, { from: d(1), to: d(0) });
        expect(vazio.totais.compras).toBe(0);
        expect(vazio.pessoas).toEqual([]);
    });
});
