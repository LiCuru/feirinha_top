import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { GastoService } from '../../src/services/gasto/gastoService';

// Trava de identidade (revisão de segurança 2026-10-06, BAI-16): as rotas de
// repasse de grupo passaram a exigir documento aprovado, como o resto da lente.
// Esta suíte testa o repasse, não a trava — ela fica desligada aqui e é coberta
// em grupoRepasseIdentidade.test.ts.
process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * D42 — quinhão por PESSOA do grupo (com ou sem conta):
 *  • computeSplit congela `pessoa_id` + nome; a conta do split é a VINCULADA
 *    à pessoa (nunca quem publicou); venda do grupo não exige Pix do produtor;
 *  • pendências / pagar / porPessoa / meus / confirmar / serializarLote / a
 *    face "Minhas finanças" atribuem pela pessoa, mantendo o legado (sem
 *    responsável → quem publicou).
 * As compras são fabricadas direto no banco com o split real, como faz a
 * suíte de comprovante — o checkout completo tem suítes próprias.
 */
const EMAIL = (l: string) => `test-rpess-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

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

const round2 = (n: number) => Math.round(n * 100) / 100;

describe('D42 — quinhão por pessoa do grupo', () => {
    let gestoraId: string; let joanaId: string; let pedroId: string;
    let grupoId: string;
    let cidaId: string; let joanaPessoaId: string;
    let anuncioCida: any; let anuncioJoana: any; let anuncioGrupo: any;
    let compraA: string; let compraB: string;

    async function tipoDe(produtoId: string) {
        return (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: produtoId }, select: { id: true } }))!.id;
    }

    /** Compra paga, entregue e liberada, com o split real congelado. */
    async function compraFabricada(itens: Array<{ produto: any; preco: number; qtd: number }>) {
        const produtores = itens.map((i) => ({ sellerId: i.produto.usuario_vendedor_id ?? gestoraId, pessoaId: i.produto.responsavel_pessoa_id ?? null, subtotal: i.preco * i.qtd, doGrupo: i.produto.do_grupo === true, postId: i.produto.id }));
        const split = await (CompraService as any).computeSplit(produtores, grupoId, 0);
        const antes = new Date(Date.now() - 3 * 24 * 3600 * 1000);
        const c = await prisma.compra.create({
            data: {
                usuario_comprador_id: pedroId, grupo_vendedor_id: grupoId, usuario_vendedor_id: gestoraId,
                status: 'entregue', total_amount: split.total, paid_at: antes, timestamp: antes,
                liberacao_prevista: new Date(Date.now() - 24 * 3600 * 1000),
            },
            select: { id: true },
        });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_amount: split.total, pix_status: 'paid', paid_at: antes, splits: split.splits, seller_amount: split.seller_amount, split_mode: 'manual' },
        });
        for (const i of itens) {
            await prisma.compraProduto.create({
                data: { compra_id: c.id, post_id: i.produto.id, produto_unidade_tipo_id: await tipoDe(i.produto.id), quantidade: i.qtd, preco_unitario_snapshot: i.preco, quantidade_por_unidade_snapshot: 1, titulo_snapshot: i.produto.titulo ?? 'item' },
            });
        }
        await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pago', para_status: 'entregue', acao: 'entregar', ator_id: gestoraId, criado_em: antes } });
        return c.id;
    }

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Maria Gestora', 'maria@pix');
        joanaId = await makeUser('joana', 'Joana Produtora', 'joana@pix');
        pedroId = await makeUser('pedro', 'Pedro Comprador');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Quinhão', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        const end = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: end.id, principal: true, created_by: gestoraId } });
        await grant(gestoraId, grupoId, joanaId, 'producao', 'visualizar');
        cidaId = (await GrupoPessoaService.criar(grupoId, gestoraId, { nome: 'Dona Cida', pix_key: 'cida@pix' })).id;
        joanaPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === joanaId)!.id;
        // 2026-10-26: anúncio só com produtora marcada — as fixtures marcam todas as pessoas do grupo.
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } });
        const novo = (titulo: string, preco: number, responsavel?: string | null) => ProdutoVendaService.create(gestoraId, {
            titulo, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco, quantidade_inicial: 9 }],
            ...(responsavel !== undefined ? { responsavel_pessoa_id: responsavel } : {}),
        } as any, grupoId);
        anuncioCida = await novo('Farinha da Cida', 10, cidaId);
        anuncioJoana = await novo('Couve da Joana', 20, joanaPessoaId);
        anuncioGrupo = await novo('Cesta do grupo', 5);
        // Legado (anterior ao D42): anúncio sem responsável gravado. A API não cria mais assim
        // (2026-10-20: sem escolha, é de quem anuncia), então o teste força o estado antigo.
        await prisma.produtoVenda.update({ where: { id: anuncioGrupo.id }, data: { responsavel_pessoa_id: null } });
        const rows = await prisma.produtoVenda.findMany({ where: { id: { in: [anuncioCida.id, anuncioJoana.id, anuncioGrupo.id] } }, select: { id: true, usuario_vendedor_id: true, responsavel_pessoa_id: true } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        for (const a of [anuncioCida, anuncioJoana, anuncioGrupo]) Object.assign(a, byId.get(a.id));
        compraA = await compraFabricada([{ produto: anuncioCida, preco: 10, qtd: 1 }, { produto: anuncioJoana, preco: 20, qtd: 1 }]);
        compraB = await compraFabricada([{ produto: anuncioGrupo, preco: 5, qtd: 1 }]);
    });

    afterAll(async () => {
        const ids = [gestoraId, joanaId, pedroId];
        await prisma.repasse.deleteMany({ where: { compra_id: { in: [compraA, compraB] } } }).catch(() => {});
        await prisma.grupoRepasseLote.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.compraStatusEvento.deleteMany({ where: { compra_id: { in: [compraA, compraB] } } }).catch(() => {});
        await prisma.compraProduto.deleteMany({ where: { compra_id: { in: [compraA, compraB] } } }).catch(() => {});
        await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: [compraA, compraB] } } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: { in: [compraA, compraB] } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('computeSplit congela pessoa_id + nome + chave da pessoa; a conta é a vinculada, nunca quem publicou', async () => {
        const split = await (CompraService as any).computeSplit([
            { sellerId: gestoraId, pessoaId: cidaId, subtotal: 10 },
            { sellerId: gestoraId, pessoaId: joanaPessoaId, subtotal: 20 },
            { sellerId: gestoraId, pessoaId: null, subtotal: 5 },
        ], grupoId, 0);
        const cida = split.splits.produtores.find((p: any) => p.pessoa_id === cidaId);
        expect(cida).toMatchObject({ id: null, nome: 'Dona Cida', pix_key: 'cida@pix', subtotal: 10, amount: 10 });
        const joana = split.splits.produtores.find((p: any) => p.pessoa_id === joanaPessoaId);
        expect(joana).toMatchObject({ id: joanaId, nome: 'Joana Produtora', pix_key: 'joana@pix', amount: 20 });
        const legado = split.splits.produtores.find((p: any) => !p.pessoa_id);
        expect(legado).toMatchObject({ id: gestoraId, amount: 5 });
    });

    it('venda do grupo não exige Pix do produtor (dinheiro entra no grupo); venda pessoal continua exigindo', async () => {
        const antes = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR;
        process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = 'true';
        try {
            const semPix = await makeUser('sempix', 'Sem Pix');
            await prisma.grupo.update({ where: { id: grupoId }, data: { pix_key: 'grupo@pix' } });
            await expect((CompraService as any).computeSplit([{ sellerId: semPix, pessoaId: null, subtotal: 1 }], grupoId, 0)).resolves.toBeTruthy();
            await expect((CompraService as any).computeSplit([{ sellerId: semPix, pessoaId: null, subtotal: 1 }], null, 0)).rejects.toThrow(/chave Pix/);
            await prisma.usuario.delete({ where: { id: semPix } });
        } finally {
            if (antes === undefined) delete process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR; else process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = antes;
        }
    });

    it('pendências agrupam por favorecido: Cida (sem conta), Joana (pessoa com conta) e o legado (quem publicou)', async () => {
        const pend = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        const cida = pend.find((p) => p.pessoa_id === cidaId)!;
        expect(cida).toMatchObject({ sem_conta: true, produtor_id: null, nome: 'Dona Cida', pix_key: 'cida@pix', total: 10, papel: 'produtor' });
        expect(cida.copia_cola).toBeTruthy();
        const joana = pend.find((p) => p.pessoa_id === joanaPessoaId)!;
        expect(joana).toMatchObject({ sem_conta: false, produtor_id: joanaId, total: 20 });
        const legado = pend.find((p) => !p.pessoa_id && p.produtor_id === gestoraId)!;
        expect(legado.total).toBe(5);
    });

    it('porPessoa soma vendido/quinhão/pendente por favorecido; pagar por pessoa move para repassado', async () => {
        const antes = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        const cidaAntes = antes.find((l) => l.favorecido.pessoa_id === cidaId)!;
        expect(cidaAntes).toMatchObject({ vendido: 10, quinhao: 10, repassado: 0, pendente: 10, compras: 1 });
        expect(cidaAntes.favorecido).toMatchObject({ nome: 'Dona Cida', sem_conta: true, usuario_id: null });

        // Troca a dona do anúncio DEPOIS da venda: o lote e o destaque "meu"
        // seguem o split congelado (2026-10-20), não a dona atual.
        await ProdutoVendaService.update(anuncioCida.id, gestoraId, { responsavel_pessoa_id: joanaPessoaId } as any);
        const lote: any = await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: cidaId, compra_ids: [compraA] });
        expect(lote.pessoa).toMatchObject({ id: cidaId, nome: 'Dona Cida', sem_conta: true });
        expect(lote.produtor).toBeNull();
        expect(lote.favorecido_nome).toBe('Dona Cida');
        expect(lote.valor).toBe(10);
        // Só o item da Cida é "meu" no detalhe da compra — mesmo com a dona trocada.
        const itens = lote.compras[0].itens as Array<{ titulo: string; meu: boolean }>;
        expect(itens.find((i) => i.titulo === 'Farinha da Cida')?.meu).toBe(true);
        expect(itens.find((i) => i.titulo === 'Couve da Joana')?.meu).toBe(false);
        await ProdutoVendaService.update(anuncioCida.id, gestoraId, { responsavel_pessoa_id: cidaId } as any);
        const row = await prisma.grupoRepasseLote.findUnique({ where: { id: lote.id }, select: { produtor_id: true, pessoa_id: true } });
        expect(row).toEqual({ produtor_id: null, pessoa_id: cidaId });
        const rep = await prisma.repasse.findFirst({ where: { compra_id: compraA, pessoa_id: cidaId }, select: { usuario_id: true, valor: true } });
        expect(rep?.usuario_id).toBeNull();
        expect(Number(rep?.valor)).toBe(10);
        // Pagar de novo: já repassado.
        await expect(GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: cidaId, compra_ids: [compraA] })).rejects.toThrow(/já tem repasse/);
        // Joana continua pendente na mesma compra.
        const pend = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        expect(pend.some((p) => p.pessoa_id === cidaId)).toBe(false);
        expect(pend.some((p) => p.pessoa_id === joanaPessoaId)).toBe(true);

        const depois = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        expect(depois.find((l) => l.favorecido.pessoa_id === cidaId)).toMatchObject({ repassado: 10, pendente: 0 });
    });

    it('pessoa COM conta: lote carrega a conta vinculada; aparece em "meus" e ela confirma', async () => {
        const lote: any = await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: joanaPessoaId, compra_ids: [compraA] });
        expect(lote.produtor?.id).toBe(joanaId);
        expect(lote.pessoa).toMatchObject({ id: joanaPessoaId, sem_conta: false });
        const meus = await GrupoRepasseService.meus(joanaId, grupoId);
        expect(meus.some((l: any) => l.id === lote.id)).toBe(true);
        const conf: any = await GrupoRepasseService.confirmar(lote.id, joanaId);
        expect(conf.confirmado_em).toBeTruthy();
        // Aviso de repasse pago foi para a conta da Joana.
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: joanaId, tipo: 'repasse_pago', ref_id: lote.id } });
        expect(aviso).toBeTruthy();
    });

    it('anúncio DO GRUPO (2026-10-20): a venda fica inteira com o grupo — sem produtor no split, nada em Repasses', async () => {
        const doGrupo: any = await ProdutoVendaService.create(gestoraId, {
            titulo: 'Cesta coletiva do mutirão', unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 30, quantidade_inicial: 9 }],
            do_grupo: true,
        } as any, grupoId);
        const row = await prisma.produtoVenda.findUnique({ where: { id: doGrupo.id }, select: { id: true, usuario_vendedor_id: true, responsavel_pessoa_id: true, do_grupo: true } });
        expect(row).toMatchObject({ responsavel_pessoa_id: null, do_grupo: true });
        // Split direto: nada para produtor, tudo para o grupo (inclusive na compra mista).
        const split = await (CompraService as any).computeSplit([
            { sellerId: gestoraId, pessoaId: cidaId, subtotal: 10, doGrupo: false, postId: anuncioCida.id },
            { sellerId: gestoraId, pessoaId: null, subtotal: 30, doGrupo: true, postId: doGrupo.id },
        ], grupoId, 0);
        expect(split.total).toBe(40);
        expect(split.splits.subtotal_produtos).toBe(40);
        expect(split.splits.produtores).toHaveLength(1);
        expect(split.splits.produtores[0]).toMatchObject({ pessoa_id: cidaId, subtotal: 10 });
        expect(split.splits.grupo).toMatchObject({ proprio: 30, proprios: [{ post_id: doGrupo.id, subtotal: 30 }] });
        expect(round2(split.splits.grupo.amount + split.splits.produtores[0].amount)).toBe(40);
        // Venda só do anúncio do grupo: nenhum favorecido, nenhuma pendência nova.
        const antes = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        const totalAntes = antes.reduce((s: number, p: any) => s + p.total, 0);
        await compraFabricada([{ produto: { ...row, titulo: 'Cesta coletiva' }, preco: 30, qtd: 2 }]);
        const depois = await GrupoRepasseService.pendencias(grupoId, gestoraId);
        expect(depois.reduce((s: number, p: any) => s + p.total, 0)).toBe(totalAntes);
    });

    it('legado: anúncio sem responsável paga quem publicou, pelo produtor_id', async () => {
        const lote: any = await GrupoRepasseService.pagar(grupoId, gestoraId, { produtor_id: gestoraId, compra_ids: [compraB] });
        expect(lote.produtor?.id).toBe(gestoraId);
        expect(lote.pessoa).toBeNull();
        expect(lote.valor).toBe(5);
    });

    it('Minhas finanças (lente): Joana vê o anúncio de que é responsável; a gestora só o legado', async () => {
        const joana: any = await GastoService.resumoMinhaParte(joanaId, grupoId, {});
        expect(joana.produtos.map((p: any) => p.titulo)).toEqual(['Couve da Joana']);
        expect(joana.produtos[0].quinhao).toBe(20);
        expect(joana.totais.quinhao).toBe(20);
        const gestora: any = await GastoService.resumoMinhaParte(gestoraId, grupoId, {});
        expect(gestora.produtos.map((p: any) => p.titulo)).toEqual(['Cesta do grupo']);
        expect(gestora.totais.quinhao).toBe(5);
    });

    it('lista "Para colher e separar" (2026-11-17): cada item da venda do grupo diz de quem é, pelo split congelado; o comprador não vê', async () => {
        const vendas = await CompraService.listSales(gestoraId, grupoId);
        const a = vendas.find((c) => c.id === compraA)!;
        const itemDe = (c: any, postId: string) => c.itens.find((i: any) => i.post_id === postId);
        // Pessoa SEM conta: nome congelado, sem usuario_id.
        expect(itemDe(a, anuncioCida.id).produtora).toEqual({ chave: `pessoa:${cidaId}`, usuario_id: null, nome: 'Dona Cida', do_grupo: false });
        // Pessoa COM conta: a conta vinculada vai junto (a tela marca "você").
        expect(itemDe(a, anuncioJoana.id).produtora).toEqual({ chave: `pessoa:${joanaPessoaId}`, usuario_id: joanaId, nome: 'Joana Produtora', do_grupo: false });
        // Legado (sem responsável): quem publicou.
        const b = vendas.find((c) => c.id === compraB)!;
        expect(itemDe(b, anuncioGrupo.id).produtora).toEqual({ chave: `usuario:${gestoraId}`, usuario_id: gestoraId, nome: 'Maria Gestora', do_grupo: false });

        // Anúncio DO GRUPO: sem produtora — a seção "Do grupo" da lista.
        const doGrupo = await ProdutoVendaService.create(gestoraId, {
            titulo: 'Cesta pronta', unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 30, quantidade_inicial: 3 }], do_grupo: true,
        } as any, grupoId);
        const row = await prisma.produtoVenda.findUnique({ where: { id: doGrupo.id }, select: { id: true, usuario_vendedor_id: true, responsavel_pessoa_id: true, do_grupo: true } });
        const compraC = await compraFabricada([{ produto: { ...row, titulo: 'Cesta pronta' }, preco: 30, qtd: 2 }]);
        try {
            const c = (await CompraService.listSales(gestoraId, grupoId)).find((x) => x.id === compraC)!;
            expect(itemDe(c, doGrupo.id).produtora).toEqual({ chave: 'grupo', usuario_id: null, nome: null, do_grupo: true });
        } finally {
            await prisma.compraStatusEvento.deleteMany({ where: { compra_id: compraC } });
            await prisma.compraProduto.deleteMany({ where: { compra_id: compraC } });
            await prisma.pagamentoPix.deleteMany({ where: { compra_id: compraC } });
            await prisma.compra.deleteMany({ where: { id: compraC } });
        }

        // Lado comprador: quem é quem dentro do grupo é assunto interno.
        const minhas = await CompraService.listMine(pedroId);
        const compradorA = minhas.find((c) => c.id === compraA)!;
        expect(compradorA.itens.every((i: any) => i.produtora === null)).toBe(true);
    });
});
