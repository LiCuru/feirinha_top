import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoRepasseService, ATRASO_DIAS } from '../../src/services/marketplace/grupoRepasseService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { vencimentoDe } from '../../src/utils/repasseCiclo';

// Trava de identidade (revisão de segurança 2026-10-06, BAI-16): as rotas de
// repasse de grupo passaram a exigir documento aprovado, como o resto da lente.
// Esta suíte testa o repasse, não a trava — ela fica desligada aqui e é coberta
// em grupoRepasseIdentidade.test.ts.
process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * D53 — dia do repasse, escada de cobrança, lote contestado e política.
 *  • sem ciclo o grupo não anuncia; com ciclo cada venda VENCE no dia do repasse;
 *  • a escada: V-2 avisa, V cobra (e avisa o produtor), V+7, V+12, V+15 bloqueia;
 *    cada degrau sai uma vez por vencimento;
 *  • comprovante recusado sem confirmação REABRE a dívida (e o atraso); pagar de
 *    novo move a linha para o lote novo; confirmar fecha;
 *  • lembrete de confirmação aos 2 e aos 7 dias do registro, uma vez cada;
 *  • politica() e historicoGrants() dizem o que o código faz, com quem responde.
 * O relógio é falso só para Date (o banco segue no tempo real).
 */
const EMAIL = (l: string) => `test-esc-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const DIA = 24 * 3600 * 1000;
// Quarta 23/09/2026 09:00 SP → vence sexta 25/09 00:00 SP (03:00Z).
const LIBERACAO = new Date('2026-09-23T12:00:00Z');
const V = vencimentoDe(LIBERACAO, { repasse_ciclo: 'semanal', repasse_dia: 5 });
const em = (dias: number) => new Date(V.getTime() + dias * DIA + 9 * 3600_000); // 09:00 SP do dia V+dias

const SO_DATE = {
    doNotFake: ['nextTick', 'setImmediate', 'setInterval', 'setTimeout', 'clearImmediate', 'clearInterval', 'clearTimeout',
        'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'performance', 'hrtime'] as any,
};
function hoje(d: Date) { jest.useFakeTimers(SO_DATE); jest.setSystemTime(d); }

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
const contar = (usuarioId: string, tipo: string, refId: string) => prisma.notificacao.count({ where: { usuario_id: usuarioId, tipo, ref_id: refId } });

describe('D53 — dia do repasse, escada de cobrança e lote contestado', () => {
    let gestoraId: string; let joanaId: string; let pedroId: string; let semCicloId: string;
    let grupoId: string; let joanaPessoaId: string; let anuncio: any; let compraId: string;

    async function compraFabricada(preco: number, liberacao: Date) {
        const split = await (CompraService as any).computeSplit([{ sellerId: gestoraId, pessoaId: joanaPessoaId, subtotal: preco }], grupoId, 0);
        const paga = new Date(liberacao.getTime() - 8 * DIA);
        const c = await prisma.compra.create({
            data: {
                usuario_comprador_id: pedroId, grupo_vendedor_id: grupoId, usuario_vendedor_id: gestoraId,
                status: 'entregue', total_amount: split.total, paid_at: paga, timestamp: paga, liberacao_prevista: liberacao,
            },
            select: { id: true },
        });
        await prisma.pagamentoPix.create({
            data: { compra_id: c.id, pix_amount: split.total, pix_status: 'paid', paid_at: paga, splits: split.splits, seller_amount: split.seller_amount, split_mode: 'manual' },
        });
        const tipoId = (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: anuncio.id }, select: { id: true } }))!.id;
        await prisma.compraProduto.create({
            data: { compra_id: c.id, post_id: anuncio.id, produto_unidade_tipo_id: tipoId, quantidade: 1, preco_unitario_snapshot: preco, quantidade_por_unidade_snapshot: 1, titulo_snapshot: 'Couve' },
        });
        await prisma.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pago', para_status: 'entregue', acao: 'entregar', ator_id: gestoraId, criado_em: paga } });
        return c.id;
    }

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Gestora Escada', 'gestora@pix');
        joanaId = await makeUser('joana', 'Joana da Escada', 'joana@pix');
        pedroId = await makeUser('pedro', 'Pedro Comprador');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Escada', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        semCicloId = (await GrupoService.create(gestoraId, { nome: 'Associação Sem Dia' })).id;
        for (const g of [grupoId, semCicloId]) {
            const end = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
            await prisma.grupoEndereco.create({ data: { grupo_id: g, endereco_id: end.id, principal: true, created_by: gestoraId } });
        }
        await grant(gestoraId, grupoId, joanaId, 'producao', 'visualizar');
        joanaPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === joanaId)!.id;
        // 2026-10-26: anúncio só com produtora marcada — as fixtures marcam todas as pessoas do grupo.
        await prisma.grupoPessoa.updateMany({ where: { grupo_id: grupoId }, data: { produtora_autorizada: true } });
        anuncio = await ProdutoVendaService.create(gestoraId, {
            titulo: 'Couve da Joana', unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 20, quantidade_inicial: 9 }], responsavel_pessoa_id: joanaPessoaId,
        } as any, grupoId);
        compraId = await compraFabricada(20, LIBERACAO);
    });

    afterEach(() => { jest.useRealTimers(); });

    afterAll(async () => {
        jest.useRealTimers();
        const ids = [gestoraId, joanaId, pedroId];
        await prisma.repasse.deleteMany({ where: { compra_id: compraId } }).catch(() => {});
        await prisma.grupoRepasseLote.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.compraStatusEvento.deleteMany({ where: { compra_id: compraId } }).catch(() => {});
        await prisma.compraProduto.deleteMany({ where: { compra_id: compraId } }).catch(() => {});
        await prisma.pagamentoPix.deleteMany({ where: { compra_id: compraId } }).catch(() => {});
        await prisma.compra.deleteMany({ where: { id: compraId } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: { in: [grupoId, semCicloId] } } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('sem dia do repasse o grupo não anuncia; o ciclo valida aos pares', async () => {
        await expect(ProdutoVendaService.create(gestoraId, {
            titulo: 'Sem dia', unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 3 }],
        } as any, semCicloId)).rejects.toThrow(/dia do repasse/);
        await expect(GrupoService.update(semCicloId, gestoraId, { repasse_ciclo: 'mensal', repasse_dia: 31 })).rejects.toThrow(/1 a 28/);
        const g = await GrupoService.update(semCicloId, gestoraId, { repasse_ciclo: 'mensal', repasse_dia: 10 });
        expect(g.repasse_ciclo).toBe('mensal');
        expect(g.repasse_dia).toBe(10);
        await expect(GrupoRepasseService.exigirCicloDefinido(semCicloId)).resolves.toBeUndefined();
    });

    it('a venda vence no dia do repasse; antes do vencimento nada está atrasado', async () => {
        hoje(em(-2));
        const linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId, {});
        const joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(new Date(joana.mais_antiga_vence_em!).getTime()).toBe(V.getTime());
        expect(joana.pendente).toBeCloseTo(20, 2);
        expect(joana.atrasado).toBe(false);
        expect(joana.atraso_dias).toBe(0);
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);
    });

    it('escada: V-2 avisa, V cobra e avisa a Joana, V+7, V+12; cada degrau uma vez; V+15 bloqueia', async () => {
        hoje(em(-2));
        expect(await GrupoRepasseService.cobrarVencimentos()).toBeGreaterThanOrEqual(1);
        expect(await contar(gestoraId, 'repasse_vence_em_breve', grupoId)).toBe(1);
        await GrupoRepasseService.cobrarVencimentos();
        expect(await contar(gestoraId, 'repasse_vence_em_breve', grupoId)).toBe(1);
        expect(await contar(joanaId, 'quinhao_vencido', grupoId)).toBe(0);

        hoje(em(0));
        await GrupoRepasseService.cobrarVencimentos();
        const vencido = await prisma.notificacao.findFirst({ where: { usuario_id: gestoraId, tipo: 'repasse_vencido', ref_id: grupoId } });
        expect(vencido?.corpo).toMatch(/R\$ 20,00 a 1 pessoa \(Joana da Escada\) em 25\/09\/2026/);
        expect(vencido?.corpo).toMatch(new RegExp(`Em ${ATRASO_DIAS} dias o grupo para de vender`));
        const daJoana = await prisma.notificacao.findFirst({ where: { usuario_id: joanaId, tipo: 'quinhao_vencido', ref_id: grupoId } });
        expect(daJoana?.corpo).toMatch(/R\$ 20,00 do seu quinhão em 25\/09\/2026/);
        expect(daJoana?.corpo).toMatch(/Quem deve é o grupo/);
        await GrupoRepasseService.cobrarVencimentos();
        expect(await contar(gestoraId, 'repasse_vencido', grupoId)).toBe(1);
        expect(await contar(joanaId, 'quinhao_vencido', grupoId)).toBe(1);
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);

        hoje(em(7));
        await GrupoRepasseService.cobrarVencimentos();
        expect(await contar(gestoraId, 'repasse_vencido_7d', grupoId)).toBe(1);
        hoje(em(12));
        await GrupoRepasseService.cobrarVencimentos();
        const bloqueio = await prisma.notificacao.findFirst({ where: { usuario_id: gestoraId, tipo: 'repasse_bloqueio_proximo', ref_id: grupoId } });
        expect(bloqueio?.titulo).toBe('Em 3 dias o grupo para de vender');
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);

        hoje(em(ATRASO_DIAS));
        await GrupoRepasseService.cobrarVencimentos(); // fora da escada: nada novo
        expect(await contar(gestoraId, 'repasse_bloqueio_proximo', grupoId)).toBe(1);
        const a = await GrupoRepasseService.atrasoDoGrupo(grupoId);
        expect(a.atrasado).toBe(true);
        expect(a.dias).toBe(ATRASO_DIAS);
        expect(new Date(a.favorecidos[0]!.vencida_em!).getTime()).toBe(V.getTime());
        await expect(GrupoRepasseService.exigirSemAtraso(grupoId)).rejects.toThrow(/atrasado há 15 dias: R\$ 20,00/);
        expect((await GrupoRepasseService.gruposEmAtraso([grupoId])).has(grupoId)).toBe(true);
    });

    it('comprovante recusado sem confirmação reabre a dívida; pagar de novo move a linha e absorve o lote velho; recusas sem limite; confirmar fecha', async () => {
        hoje(em(ATRASO_DIAS + 1));
        const lote1 = await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: joanaPessoaId, compra_ids: [compraId] });
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);
        await expect(GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: joanaPessoaId, compra_ids: [compraId] })).rejects.toThrow(/já tem repasse/);

        const img = await prisma.imagem.create({ data: { imagem_url: `comp-${lote1.id}`, uploaded_by: gestoraId }, select: { id: true } });
        await GrupoRepasseService.anexarComprovante(lote1.id, gestoraId, img.id);
        const comp = (await prisma.grupoRepasseComprovante.findFirst({ where: { lote_id: lote1.id }, select: { id: true } }))!;
        await GrupoRepasseService.rejeitarComprovante(lote1.id, comp.id, joanaId, 'não é o meu Pix');

        // Contestado: o quinhão volta às pendências com o MESMO vencimento. Mas a
        // gestora MANDOU o comprovante — a recusa do produtor não trava o grupo.
        const lote1Agora = (await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote1.id) as any;
        expect(lote1Agora.contestado).toBe(true);
        const a = await GrupoRepasseService.atrasoDoGrupo(grupoId);
        expect(a.atrasado).toBe(false);
        await expect(GrupoRepasseService.exigirSemAtraso(grupoId)).resolves.toBeUndefined();
        const linhas = await GrupoRepasseService.porPessoa(grupoId, gestoraId, {});
        const joana = linhas.find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(joana.pendente).toBeCloseTo(20, 2);
        expect(joana.aguardando_comprovante).toBe(0);
        expect(joana.pago).toBe(0);
        expect((await GrupoRepasseService.pendencias(grupoId, gestoraId)).some((p: any) => p.pessoa_id === joanaPessoaId)).toBe(true);

        // Pagar de novo: a linha do ledger muda de lote (sem duplicar). O lote
        // velho, esvaziado, não fica órfão: vira histórico do novo (substituido_por),
        // sai das listas e seu comprovante recusado aparece no novo como herdado.
        const lote2 = await GrupoRepasseService.pagar(grupoId, gestoraId, { pessoa_id: joanaPessoaId, compra_ids: [compraId] });
        expect(await prisma.repasse.count({ where: { compra_id: compraId } })).toBe(1);
        expect((await prisma.repasse.findFirst({ where: { compra_id: compraId }, select: { lote_id: true } }))!.lote_id).toBe(lote2.id);
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);
        expect((await prisma.grupoRepasseLote.findUnique({ where: { id: lote1.id }, select: { substituido_por: true } }))!.substituido_por).toBe(lote2.id);
        const meus = await GrupoRepasseService.meus(joanaId, grupoId);
        expect(meus.some((l: any) => l.id === lote1.id)).toBe(false);
        const lote2Agora = meus.find((l: any) => l.id === lote2.id) as any;
        expect(lote2Agora.contestado).toBe(false); // o comprovante herdado é história, não a prova deste pagamento
        expect(lote2Agora.pagamentos_anteriores.map((p: any) => p.lote_id)).toEqual([lote1.id]);
        expect(lote2Agora.comprovantes).toHaveLength(1);
        expect(lote2Agora.comprovantes[0]).toMatchObject({ id: comp.id, herdado_de: lote1.id, conferido: false });
        expect(lote2Agora.comprovantes[0].rejeitado_em).not.toBeNull();
        expect(lote2Agora.comprovantes[0].imagem_url).toBe(`/auth/repasses-lote/${lote1.id}/comprovantes/${img.id}/arquivo`);
        expect((await GrupoRepasseService.listar(grupoId, gestoraId)).some((l: any) => l.id === lote1.id)).toBe(false);
        // Lote 2 nasceu SEM comprovante próprio: "não recebi" aqui é a omissão da
        // gestora, e ESSA conta para o bloqueio (vencimento já passado).
        await GrupoRepasseService.contestar(lote2.id, joanaId, 'nada caiu');
        const semProva = await GrupoRepasseService.atrasoDoGrupo(grupoId);
        expect(semProva.atrasado).toBe(true);
        expect(semProva.total_atrasado).toBeCloseTo(20, 2);
        await expect(GrupoRepasseService.exigirSemAtraso(grupoId)).rejects.toThrow(/atrasado/);
        // Sem limite de rodadas: recusa o herdado? Não — ele já está recusado. Um novo
        // comprovante no lote 2 pode ser recusado de novo, e de novo, e o lote segue vivo.
        for (let rodada = 0; rodada < 3; rodada++) {
            const imgN = await prisma.imagem.create({ data: { imagem_url: `comp-${lote2.id}-${rodada}`, uploaded_by: gestoraId }, select: { id: true } });
            await GrupoRepasseService.anexarComprovante(lote2.id, gestoraId, imgN.id);
            const novo = (await prisma.grupoRepasseComprovante.findFirst({ where: { lote_id: lote2.id, rejeitado_em: null }, select: { id: true } }))!;
            await GrupoRepasseService.rejeitarComprovante(lote2.id, novo.id, joanaId, `rodada ${rodada}`);
        }
        const lote2Depois = (await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote2.id) as any;
        expect(lote2Depois.contestado).toBe(true);
        expect(lote2Depois.comprovantes).toHaveLength(4); // 3 deste lote + 1 herdado, todos visíveis
        expect(lote2Depois.comprovantes.every((c: any) => c.rejeitado_em)).toBe(true);
        // Contestado, mas com comprovantes anexados: pendência à vista, grupo destravado.
        expect((await GrupoRepasseService.pendencias(grupoId, gestoraId)).some((p: any) => p.pessoa_id === joanaPessoaId)).toBe(true);
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);
        // Um comprovante válido por fim, e a confirmação fecha.
        const imgOk = await prisma.imagem.create({ data: { imagem_url: `comp-${lote2.id}-ok`, uploaded_by: gestoraId }, select: { id: true } });
        await GrupoRepasseService.anexarComprovante(lote2.id, gestoraId, imgOk.id);
        // Com comprovante em avaliação, "não recebi" não cabe — a saída é recusá-lo.
        await expect(GrupoRepasseService.contestar(lote2.id, joanaId)).rejects.toThrow(/comprovante em avaliação/);

        await GrupoRepasseService.confirmar(lote2.id, joanaId);
        const depois = (await GrupoRepasseService.porPessoa(grupoId, gestoraId, {})).find((l) => l.favorecido.pessoa_id === joanaPessoaId)!;
        expect(depois.pago).toBeCloseTo(20, 2);
        expect(depois.pendente).toBe(0);
    });

    it('"não recebi": lote sem comprovante contestado reabre a dívida; comprovante posterior levanta; confirmar fecha', async () => {
        jest.useRealTimers();
        const lote = await prisma.grupoRepasseLote.create({
            data: { grupo_id: grupoId, produtor_id: joanaId, valor: 7, pago_por: gestoraId, pago_em: new Date(Date.now() - DIA) },
            select: { id: true },
        });
        // Antes: lote sem comprovante não é contestado.
        expect(((await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote.id) as any).contestado).toBe(false);
        await expect(GrupoRepasseService.contestar(lote.id, gestoraId)).rejects.toThrow(/favorecido/);
        const depois = await GrupoRepasseService.contestar(lote.id, joanaId, 'nada caiu na conta');
        expect(depois.contestado).toBe(true);
        expect(depois.contestado_em).not.toBeNull();
        expect(depois.contestado_motivo).toBe('nada caiu na conta');
        await expect(GrupoRepasseService.contestar(lote.id, joanaId)).rejects.toThrow(/já disse/);
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: gestoraId, tipo: 'repasse_nao_recebido', ref_id: lote.id } });
        expect(aviso?.corpo).toMatch(/não recebeu R\$ 7,00: nada caiu na conta/);
        // Um comprovante enviado depois levanta a contestação; recusado, ela volta.
        const img = await prisma.imagem.create({ data: { imagem_url: `comp-${lote.id}`, uploaded_by: gestoraId }, select: { id: true } });
        await GrupoRepasseService.anexarComprovante(lote.id, gestoraId, img.id);
        expect(((await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote.id) as any).contestado).toBe(false);
        const comp = (await prisma.grupoRepasseComprovante.findFirst({ where: { lote_id: lote.id }, select: { id: true } }))!;
        await GrupoRepasseService.rejeitarComprovante(lote.id, comp.id, joanaId);
        expect(((await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote.id) as any).contestado).toBe(true);
        // Com um comprovante recusado na mesa, confirmar segue travado (regra existente).
        await expect(GrupoRepasseService.confirmar(lote.id, joanaId)).rejects.toThrow(/inválido/);
        await prisma.grupoRepasseLote.deleteMany({ where: { id: lote.id } });
    });

    it('ninguém cobra confirmação: lote antigo com comprovante conta como pago e não gera lembrete ao produtor', async () => {
        jest.useRealTimers();
        const lote = await prisma.grupoRepasseLote.create({
            data: { grupo_id: grupoId, produtor_id: joanaId, valor: 5, pago_por: gestoraId, pago_em: new Date(Date.now() - 8 * DIA) },
            select: { id: true },
        });
        const img = await prisma.imagem.create({ data: { imagem_url: `comp-${lote.id}`, uploaded_by: gestoraId }, select: { id: true } });
        await GrupoRepasseService.anexarComprovante(lote.id, gestoraId, img.id);
        const meu = (await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote.id) as any;
        expect(meu.pago).toBe(true);
        expect(meu.confirmado_em).toBeNull();
        expect((GrupoRepasseService as any).lembrarConfirmacoes).toBeUndefined();
        expect(await contar(joanaId, 'repasse_confirmar_2d', lote.id)).toBe(0);
        expect(await contar(joanaId, 'repasse_confirmar_7d', lote.id)).toBe(0);
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: joanaId, tipo: 'repasse_comprovante', ref_id: lote.id } });
        expect(aviso?.corpo).toMatch(/conta como pago/);
        await prisma.notificacao.deleteMany({ where: { ref_id: lote.id } });
        await prisma.grupoRepasseLote.deleteMany({ where: { id: lote.id } });
    });

    it('D91 — prazo de 15 dias para contestar: aviso único 5 dias antes; vencido, o lote sela (não recusa nem anexa)', async () => {
        jest.useRealTimers();
        const lote = await prisma.grupoRepasseLote.create({
            data: { grupo_id: grupoId, produtor_id: joanaId, valor: 9, pago_por: gestoraId, pago_em: new Date(Date.now() - 40 * DIA) },
            select: { id: true },
        });
        const img = await prisma.imagem.create({ data: { imagem_url: `comp-${lote.id}`, uploaded_by: gestoraId }, select: { id: true } });
        const comp = await prisma.grupoRepasseComprovante.create({ data: { lote_id: lote.id, imagem_id: img.id, enviado_em: new Date(Date.now() - 5 * DIA) }, select: { id: true } });
        const ver = async () => (await GrupoRepasseService.meus(joanaId, grupoId)).find((l: any) => l.id === lote.id) as any;

        // Dia 5: prazo correndo, longe do fim — sem aviso.
        let meu = await ver();
        expect(meu.prazo_contestacao_encerrado).toBe(false);
        expect(new Date(meu.contestar_ate).getTime()).toBeCloseTo(Date.now() + 10 * DIA, -5);
        await GrupoRepasseService.avisarPrazoContestacao();
        expect(await contar(joanaId, 'repasse_contestar_prazo', lote.id)).toBe(0);

        // Dia 11: dentro dos 5 dias finais — um aviso, uma vez só.
        await prisma.grupoRepasseComprovante.update({ where: { id: comp.id }, data: { enviado_em: new Date(Date.now() - 11 * DIA) } });
        expect(await GrupoRepasseService.avisarPrazoContestacao()).toBeGreaterThanOrEqual(1);
        await GrupoRepasseService.avisarPrazoContestacao();
        expect(await contar(joanaId, 'repasse_contestar_prazo', lote.id)).toBe(1);
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: joanaId, tipo: 'repasse_contestar_prazo', ref_id: lote.id } });
        expect(aviso?.corpo).toMatch(/não precisa fazer nada/);
        expect(aviso?.corpo).toMatch(/avise em Meus repasses até/);

        // Dia 16: selado. Segue pago, sem confirmação de ninguém; não recusa, não anexa, não avisa.
        await prisma.grupoRepasseComprovante.update({ where: { id: comp.id }, data: { enviado_em: new Date(Date.now() - 16 * DIA) } });
        await prisma.notificacao.deleteMany({ where: { ref_id: lote.id } });
        meu = await ver();
        expect(meu.prazo_contestacao_encerrado).toBe(true);
        expect(meu.pago).toBe(true);
        expect(meu.confirmado_em).toBeNull();
        await expect(GrupoRepasseService.rejeitarComprovante(lote.id, comp.id, joanaId)).rejects.toThrow(/prazo de 15 dias/);
        const img2 = await prisma.imagem.create({ data: { imagem_url: `comp2-${lote.id}`, uploaded_by: gestoraId }, select: { id: true } });
        await expect(GrupoRepasseService.anexarComprovante(lote.id, gestoraId, img2.id)).rejects.toThrow(/prazo de 15 dias/);
        await GrupoRepasseService.avisarPrazoContestacao();
        expect(await contar(joanaId, 'repasse_contestar_prazo', lote.id)).toBe(0);

        // Lote SEM comprovante não tem prazo: "não recebi" vale mesmo 40 dias depois.
        const semProva = await prisma.grupoRepasseLote.create({
            data: { grupo_id: grupoId, produtor_id: joanaId, valor: 3, pago_por: gestoraId, pago_em: new Date(Date.now() - 40 * DIA) },
            select: { id: true },
        });
        const contestado = await GrupoRepasseService.contestar(semProva.id, joanaId);
        expect(contestado.contestar_ate).toBeNull();
        expect(contestado.contestado).toBe(true);
        await prisma.notificacao.deleteMany({ where: { ref_id: { in: [lote.id, semProva.id] } } });
        await prisma.grupoRepasseLote.deleteMany({ where: { id: { in: [lote.id, semProva.id] } } });
    });

    it('politica() e historicoGrants(): o "i" diz o dia, a tolerância, quem responde e quando avisa', async () => {
        jest.useRealTimers();
        const p = await GrupoRepasseService.politica(grupoId, joanaId).catch((e: Error) => e);
        expect(p).toBeInstanceOf(Error); // Joana só tem producao/visualizar
        const pol = await GrupoRepasseService.politica(grupoId, gestoraId);
        expect(pol.ciclo).toMatchObject({ repasse_ciclo: 'semanal', repasse_dia: 5, definido: true, descricao: 'toda sexta-feira' });
        expect(pol.ciclo.proximo_vencimento).not.toBeNull();
        expect(pol.tolerancia_dias).toBe(ATRASO_DIAS);
        expect(pol.responsaveis.map((r) => r.papel)).toEqual(['criador']);
        expect(pol.responsaveis[0]!.nome).toBe('Gestora Escada');
        expect(pol.avisos.gestora.map((a) => a.tipo)).toContain('repasse_bloqueio_proximo');
        expect(pol.avisos.produtor.map((a) => a.tipo)).toContain('quinhao_vencido');

        await grant(gestoraId, grupoId, joanaId, 'financeiro', 'gerenciar');
        const pol2 = await GrupoRepasseService.politica(grupoId, gestoraId);
        const joana = pol2.responsaveis.find((r) => r.usuario_id === joanaId)!;
        expect(joana.papel).toBe('financeiro');
        expect(joana.concedido_por?.nome).toBe('Gestora Escada');

        const hist = await GrupoMemberService.historicoGrants(joanaId, grupoId, 'financeiro');
        expect(hist.criador?.nome).toBe('Gestora Escada');
        const linha = hist.concessoes.find((c) => c.usuario?.usuario_id === joanaId)!;
        expect(linha).toMatchObject({ acesso: 'gerenciar', ativo: true });
        expect(linha.concedido_por?.nome).toBe('Gestora Escada');
    });
});
