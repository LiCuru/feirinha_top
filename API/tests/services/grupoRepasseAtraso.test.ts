import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoRepasseService, ATRASO_DIAS } from '../../src/services/marketplace/grupoRepasseService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

// Trava de identidade (revisão de segurança 2026-10-06, BAI-16): as rotas de
// repasse de grupo passaram a exigir documento aprovado, como o resto da lente.
// Esta suíte testa o repasse, não a trava — ela fica desligada aqui e é coberta
// em grupoRepasseIdentidade.test.ts.
process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * Repasse ATRASADO (quinhão liberado há mais de um mês sem repasse):
 *  • porPessoa conta como PAGO só o que o favorecido CONFIRMOU (feedback de
 *    quem recebeu); o Pix registrado sem confirmação fica em "aguardando";
 *  • atrasoDoGrupo / listarAtrasos detectam o grupo pela liberação mais antiga;
 *  • alertarRepassesAtrasados avisa a moderação e cobra a gestora (dedupe);
 *  • exigirSemAtraso trava anúncio novo do grupo até pagar; pagar destrava.
 */
const EMAIL = (l: string) => `test-ratr-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const DIA = 24 * 3600 * 1000;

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

async function grantPlataforma(userId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    return prisma.usuarioFuncionalidadeAcesso.create({
        data: { usuario_id: userId, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: userId },
        select: { id: true },
    });
}

describe('Repasse atrasado — confirmado pelo favorecido, alerta e trava', () => {
    let gestoraId: string; let joanaId: string; let pedroId: string; let modId: string;
    let grupoId: string; let joanaPessoaId: string; let cidaId: string;
    let anuncioJoana: any; let anuncioCida: any;
    let compraVelha: string; let compraNova: string;
    let grantModId: string;

    async function tipoDe(produtoId: string) {
        return (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: produtoId }, select: { id: true } }))!.id;
    }

    /** Compra paga, entregue e LIBERADA há `liberadaHaDias` dias, com o split real. */
    async function compraFabricada(itens: Array<{ produto: any; preco: number; qtd: number }>, liberadaHaDias: number) {
        const produtores = itens.map((i) => ({ sellerId: i.produto.usuario_vendedor_id ?? gestoraId, pessoaId: i.produto.responsavel_pessoa_id ?? null, subtotal: i.preco * i.qtd }));
        const split = await (CompraService as any).computeSplit(produtores, grupoId, 0);
        const paga = new Date(Date.now() - (liberadaHaDias + 8) * DIA);
        const c = await prisma.compra.create({
            data: {
                usuario_comprador_id: pedroId, grupo_vendedor_id: grupoId, usuario_vendedor_id: gestoraId,
                status: 'entregue', total_amount: split.total, paid_at: paga, timestamp: paga,
                liberacao_prevista: new Date(Date.now() - liberadaHaDias * DIA),
            },
            select: { id: true },
        });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_amount: split.total, pix_status: 'paid', paid_at: paga, splits: split.splits, seller_amount: split.seller_amount, split_mode: 'manual' },
        });
        for (const i of itens) {
            await prisma.compraProduto.create({
                data: { compra_id: c.id, post_id: i.produto.id, produto_unidade_tipo_id: await tipoDe(i.produto.id), quantidade: i.qtd, preco_unitario_snapshot: i.preco, quantidade_por_unidade_snapshot: 1, titulo_snapshot: i.produto.titulo ?? 'item' },
            });
        }
        await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pago', para_status: 'entregue', acao: 'entregar', ator_id: gestoraId, criado_em: paga } });
        return c.id;
    }

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Maria Gestora', 'maria@pix');
        joanaId = await makeUser('joana', 'Joana Produtora', 'joana@pix');
        pedroId = await makeUser('pedro', 'Pedro Comprador');
        modId = await makeUser('mod', 'Mod da Plataforma');
        grantModId = (await grantPlataforma(modId, 'moderacao', 'gerenciar')).id;
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Atraso', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        const end = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: end.id, principal: true, created_by: gestoraId } });
        // Joana entra pelo grant (membro com conta) e ganha a pessoa vinculada.
        await grant(gestoraId, grupoId, joanaId, 'producao', 'visualizar');
        joanaPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === joanaId)!.id;
        cidaId = (await GrupoPessoaService.criar(grupoId, gestoraId, { nome: 'Dona Cida', pix_key: 'cida@pix' })).id;
        // 2026-10-26: anúncio só com produtora marcada — as fixtures marcam todas as pessoas do grupo.
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } });
        const novo = (titulo: string, preco: number, responsavel: string) => ProdutoVendaService.create(gestoraId, {
            titulo, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco, quantidade_inicial: 9 }], responsavel_pessoa_id: responsavel,
        } as any, grupoId);
        anuncioJoana = await novo('Couve da Joana', 20, joanaPessoaId);
        anuncioCida = await novo('Farinha da Cida', 10, cidaId);
        const rows = await prisma.produtoVenda.findMany({ where: { id: { in: [anuncioJoana.id, anuncioCida.id] } }, select: { id: true, usuario_vendedor_id: true, responsavel_pessoa_id: true } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        for (const a of [anuncioJoana, anuncioCida]) Object.assign(a, byId.get(a.id));
        // Velha: liberada há ATRASO_DIAS + 22 dias (Joana R$ 20 + Cida R$ 10). Nova: há 2 dias (Joana R$ 20).
        compraVelha = await compraFabricada([{ produto: anuncioJoana, preco: 20, qtd: 1 }, { produto: anuncioCida, preco: 10, qtd: 1 }], ATRASO_DIAS + 22); // D53: vencimento (sexta) fica até 6 dias após a liberação; +22 garante > ATRASO_DIAS + 14 desde o vencimento
        compraNova = await compraFabricada([{ produto: anuncioJoana, preco: 20, qtd: 1 }], 2);
    });

    afterAll(async () => {
        const ids = [gestoraId, joanaId, pedroId, modId];
        const compras = [compraVelha, compraNova];
        await prisma.repasse.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.grupoRepasseLote.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.compraStatusEvento.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compraProduto.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: compras } } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: { in: compras } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { ref_id: grupoId }] } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { id: grantModId } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('detecta o atraso pela liberação mais antiga: R$ 30 atrasados (Joana + Cida há 45 dias), R$ 50 devidos no total', async () => {
        const a = await GrupoRepasseService.atrasoDoGrupo(grupoId);
        expect(a.atrasado).toBe(true);
        expect(a.limite_dias).toBe(ATRASO_DIAS);
        expect(a.dias).toBeGreaterThanOrEqual(ATRASO_DIAS + 14);
        expect(a.total_atrasado).toBeCloseTo(30, 2);
        expect(a.total).toBeCloseTo(50, 2);
        expect(a.favorecidos.find((f) => f.pessoa_id === joanaPessoaId)).toMatchObject({ total: 40, atrasado: 20 });
        const nomes = a.favorecidos.map((f) => f.nome).sort();
        expect(nomes).toEqual(['Dona Cida', 'Joana Produtora']);
        expect(a.favorecidos.find((f) => f.pessoa_id === cidaId)?.sem_conta).toBe(true);

        const fila = await GrupoRepasseService.listarAtrasos();
        const meu = fila.find((x) => x.grupo.id === grupoId);
        expect(meu).toBeTruthy();
        expect(meu!.total_atrasado).toBeCloseTo(30, 2);
        expect(meu!.total).toBeCloseTo(50, 2);
        expect(meu!.ultimo_aviso_em).toBeNull();
    });

    it('porPessoa: Joana com R$ 40 de quinhão, nada confirmado, linha marcada como atrasada', async () => {
        const linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        const joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(joana.quinhao).toBeCloseTo(40, 2);
        expect(joana.pago).toBe(0);
        expect(joana.aguardando_comprovante).toBe(0);
        expect(joana.pendente).toBeCloseTo(40, 2);
        expect(joana.atrasado).toBe(true);
        expect(joana.atraso_dias).toBeGreaterThanOrEqual(ATRASO_DIAS + 14);
    });

    it('anúncio novo do grupo é travado enquanto houver atraso; a mensagem diz quanto e a quem', async () => {
        await expect(GrupoRepasseService.exigirSemAtraso(grupoId)).rejects.toThrow(/atrasado há \d+ dias: R\$ 30,00 para 2 pessoas do grupo \(R\$ 50,00 devidos no total\)/);
        await expect(ProdutoVendaService.create(gestoraId, {
            titulo: 'Mel novo', unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 3 }],
        } as any, grupoId)).rejects.toThrow(/repasse atrasado/);
        // D48: a pergunta em lote (vitrine) e a unitária (checkout) batem com a trava.
        expect(await GrupoRepasseService.emAtraso(grupoId)).toBe(true);
        expect((await GrupoRepasseService.gruposEmAtraso([grupoId, null, randomUUID()])).has(grupoId)).toBe(true);
    });

    it('D147: com repasse em aberto o grupo não passa a "sem repasse" (a dívida sumiria da tela)', async () => {
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId, id: { not: joanaPessoaId } }, data: { produtora_autorizada: false } });
        await expect(GrupoService.update(grupoId, gestoraId, { repasse_ciclo: 'nenhum', repasse_dia: null } as any)).rejects.toThrow(/ainda tem repasse a pagar/);
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } });
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(true);
    });

    it('alerta: moderação recebe o aviso, a gestora a cobrança; segundo tick no mesmo período não repete', async () => {
        const n = await GrupoRepasseService.alertarRepassesAtrasados();
        expect(n).toBeGreaterThanOrEqual(1);
        const paraMod = await prisma.notificacao.findMany({ where: { usuario_id: modId, tipo: 'repasse_atraso_moderacao', ref_id: grupoId } });
        expect(paraMod.length).toBe(1);
        expect(paraMod[0]!.corpo).toMatch(/sem repassar R\$ 30,00 .*R\$ 50,00 devidos no total/);
        const paraGestora = await prisma.notificacao.findMany({ where: { usuario_id: gestoraId, tipo: 'repasse_atrasado', ref_id: grupoId } });
        expect(paraGestora.length).toBe(1);
        expect(paraGestora[0]!.corpo).toMatch(/não publica anúncio novo/);
        // Quem espera o dinheiro (Termos 7.6): Joana vê o SEU valor e quem deve;
        // Cida não tem conta, logo não tem sino.
        const paraJoana = await prisma.notificacao.findMany({ where: { usuario_id: joanaId, tipo: 'quinhao_atrasado', ref_id: grupoId } });
        expect(paraJoana.length).toBe(1);
        expect(paraJoana[0]!.corpo).toMatch(/sem repassar R\$ 20,00 do seu quinhão \(R\$ 40,00 no total\)/);
        expect(paraJoana[0]!.corpo).toMatch(/Quem deve é o grupo/);
        expect(await prisma.notificacao.count({ where: { tipo: 'quinhao_atrasado', ref_id: grupoId } })).toBe(1);

        await GrupoRepasseService.alertarRepassesAtrasados();
        expect(await prisma.notificacao.count({ where: { usuario_id: modId, tipo: 'repasse_atraso_moderacao', ref_id: grupoId } })).toBe(1);
        expect(await prisma.notificacao.count({ where: { usuario_id: gestoraId, tipo: 'repasse_atrasado', ref_id: grupoId } })).toBe(1);
        expect(await prisma.notificacao.count({ where: { usuario_id: joanaId, tipo: 'quinhao_atrasado', ref_id: grupoId } })).toBe(1);

        const fila = await GrupoRepasseService.listarAtrasos();
        expect(fila.find((x) => x.grupo.id === grupoId)!.ultimo_aviso_em).not.toBeNull();
    });

    it('pagar o que está atrasado destrava; vira PAGO quando o comprovante é anexado, sem esperar confirmação', async () => {
        const loteJoana = await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: joanaPessoaId, compra_ids: [compraVelha] });
        await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: cidaId, compra_ids: [compraVelha] });

        // Quinhão velho pago → o grupo não está mais em atraso (a compra nova tem 2 dias).
        const a = await GrupoRepasseService.atrasoDoGrupo(grupoId);
        expect(a.atrasado).toBe(false);
        await expect(GrupoRepasseService.exigirSemAtraso(grupoId)).resolves.toBeUndefined();
        expect(await GrupoRepasseService.emAtraso(grupoId)).toBe(false);
        expect((await GrupoRepasseService.gruposEmAtraso([grupoId])).size).toBe(0);
        expect((await GrupoRepasseService.listarAtrasos()).some((x) => x.grupo.id === grupoId)).toBe(false);

        // Gestora registrou o Pix sem comprovante: aguardando comprovante, ainda não "pago".
        let linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        let joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(joana.repassado).toBeCloseTo(20, 2);
        expect(joana.pago).toBe(0);
        expect(joana.aguardando_comprovante).toBeCloseTo(20, 2);
        expect(joana.pendente).toBeCloseTo(20, 2);
        expect(joana.atrasado).toBe(false);
        expect(loteJoana.pago).toBe(false);

        // O comprovante anexado basta: vira pago SEM a Joana confirmar nada.
        const img = await prisma.imagem.create({ data: { imagem_url: `comp-${loteJoana.id}`, uploaded_by: gestoraId }, select: { id: true } });
        const comComprovante = await GrupoRepasseService.anexarComprovante(loteJoana.id, gestoraId, img.id);
        expect(comComprovante.pago).toBe(true);
        expect(comComprovante.confirmado_em).toBeNull();
        linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(joana.pago).toBeCloseTo(20, 2);
        expect(joana.aguardando_comprovante).toBe(0);

        // Só deixa de ser pago se ela contestar: comprovante recusado → volta a pendente.
        const comp = (await prisma.grupoRepasseComprovante.findFirst({ where: { lote_id: loteJoana.id }, select: { id: true } }))!;
        const recusado = await GrupoRepasseService.rejeitarComprovante(loteJoana.id, comp.id, joanaId, 'não caiu');
        expect(recusado.pago).toBe(false);
        expect(recusado.contestado).toBe(true);
        linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId);
        joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(joana.pago).toBe(0);
        expect(joana.pendente).toBeCloseTo(40, 2);

        // Cida não tem conta e o lote dela não tem comprovante: aguardando comprovante.
        const cida = linhas.find((l) => l.favorecido.pessoa_id === cidaId)!;
        expect(cida.repassado).toBeCloseTo(10, 2);
        expect(cida.pago).toBe(0);
        expect(cida.aguardando_comprovante).toBeCloseTo(10, 2);
    });
});
