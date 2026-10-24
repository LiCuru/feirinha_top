import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { GastoService } from '../../src/services/gasto/gastoService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// 2026-10-23: mover as despesas marcadas num card de Finanças para outro card
// (e outra "categoria" dentro dele). Toda linha movida vira lançamento manual
// do destino — inclusive o gasto de produção. Só despesas, só da lente, tudo
// ou nada. De carona: lançamento no card do anúncio passou a ser editável.

const TEST_EMAIL = (label: string) =>
    `test-mover-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let donaId: string;
let outraId: string;
let grupoId: string;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } });
    return u.id;
}
async function enderecoPessoal(uid: string) {
    const end = await prisma.endereco.create({ data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: uid }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: uid, endereco_id: end.id, modified_by: uid, modification_type: 'CREATE' } });
}

beforeAll(async () => {
    donaId = await makeUser('dona');
    outraId = await makeUser('outra');
    for (const uid of [donaId, outraId]) await enderecoPessoal(uid);
    const g = await GrupoService.create(donaId, { nome: 'Associação Mover', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    const endGrupo = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: donaId }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: donaId } });
});

afterAll(async () => {
    const ids = [donaId, outraId];
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividadeAvulsa.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.atividade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

const resumo = (uid: string, grupo: string | null = null) => GastoService.resumo(uid, { from: null, to: null }, grupo) as Promise<any>;
const linhaPa = (r: any, paId: string) => r.por_especie.find((e: any) => e.produto_artesanal_id === paId && !e.produto_row_id);

describe('Mover despesas para outro card', () => {
    it('lente pessoal: gasto manual e gasto de produção vão para uma atividade avulsa, com rótulo; o card de origem esvazia', async () => {
        const sabao = await ProdutoArtesanalService.create(donaId, { nome: 'Sabão' }) as any;
        const prod = await GastoService.createAtividadeAlvo(donaId, { produto_artesanal_id: sabao.id, titulo: 'Lote 1' }) as any;
        const deProducao = await GastoService.add(donaId, 'atividade', prod.id, { nome: 'Soda', valor: 12 }) as any;
        const manual = await GastoService.addAtividade(donaId, { tipo: 'gasto', nome: 'Gasolina', valor: 30, produto_artesanal_id: sabao.id }) as any;
        const ganho = await GastoService.addAtividade(donaId, { tipo: 'ganho', nome: 'Feira', valor: 50, produto_artesanal_id: sabao.id }) as any;

        // Ganho na seleção: recusa tudo (nada se move).
        await expect(GastoService.moverGastos(donaId, { ids: [manual.id, ganho.id], destino: { categoria: 'Transporte' } }))
            .rejects.toThrow(/Só despesas/);
        // Outra pessoa não move as minhas.
        await expect(GastoService.moverGastos(outraId, { ids: [manual.id], destino: { categoria: 'Transporte' } }))
            .rejects.toThrow(/Despesa/);
        // Sem destino, ou com dois destinos.
        await expect(GastoService.moverGastos(donaId, { ids: [manual.id], destino: {} })).rejects.toThrow(/card de destino/);
        await expect(GastoService.moverGastos(donaId, { ids: [manual.id], destino: { categoria: 'X', produto_artesanal_id: sabao.id } })).rejects.toThrow(/card de destino/);

        const r = await GastoService.moverGastos(donaId, { ids: [manual.id, deProducao.id], destino: { categoria: 'Transporte' }, processo_rotulo: 'Combustível' });
        expect(r.movidos).toBe(2);

        const depois = await resumo(donaId);
        const origem = linhaPa(depois, sabao.id);
        // Só o ganho ficou no card de origem.
        expect(origem.total).toBe(0);
        expect(origem.processos.flatMap((p: any) => p.itens)).toEqual([]);
        expect(origem.atividades.map((a: any) => a.id)).toEqual([ganho.id]);
        const transporte = depois.atividades.filter((a: any) => a.categoria === 'Transporte');
        expect(transporte.map((a: any) => a.id).sort()).toEqual([manual.id, deProducao.id].sort());
        expect(transporte.every((a: any) => a.processo_rotulo === 'Combustível')).toBe(true);
        // O total geral não muda: só a distribuição entre os cards.
        expect(depois.total_geral).toBe(42);
        // A linha movida continua editável como lançamento manual.
        const ed = await GastoService.updateAtividade(donaId, deProducao.id, { valor: 15 }) as any;
        expect(ed.valor).toBe(15);
    });

    it('lente pessoal: para outro produto, ligado a uma produção DELE; produção de outro card é recusada', async () => {
        const vela = await ProdutoArtesanalService.create(donaId, { nome: 'Vela' }) as any;
        const geleia = await ProdutoArtesanalService.create(donaId, { nome: 'Geleia' }) as any;
        const prodVela = await GastoService.createAtividadeAlvo(donaId, { produto_artesanal_id: vela.id, titulo: 'Velas de maio' }) as any;
        const prodGeleia = await GastoService.createAtividadeAlvo(donaId, { produto_artesanal_id: geleia.id, titulo: 'Geleia de junho' }) as any;
        const g1 = await GastoService.addAtividade(donaId, { tipo: 'gasto', nome: 'Pote', valor: 4, produto_artesanal_id: vela.id }) as any;

        await expect(GastoService.moverGastos(donaId, { ids: [g1.id], destino: { produto_artesanal_id: geleia.id }, atividade_id: prodVela.id }))
            .rejects.toThrow(/não é do card de destino/);
        await GastoService.moverGastos(donaId, { ids: [g1.id], destino: { produto_artesanal_id: geleia.id }, atividade_id: prodGeleia.id });

        const row = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: g1.id } });
        expect(row.produto_artesanal_id).toBe(geleia.id);
        expect(row.atividade_id).toBe(prodGeleia.id);
        expect(row.especie_id).toBeNull();
        const depois = await resumo(donaId);
        expect(linhaPa(depois, geleia.id).atividades.map((a: any) => a.id)).toContain(g1.id);
        expect(linhaPa(depois, vela.id)?.atividades.map((a: any) => a.id) ?? []).not.toContain(g1.id);
    });

    it('lente do grupo: gasto de produção do grupo vai para o card do anúncio do grupo e segue editável; o pessoal não entra', async () => {
        const paGrupo = await ProdutoArtesanalService.create(donaId, { nome: 'Cesta', grupo_id: grupoId }) as any;
        const prod = await GastoService.createAtividadeAlvo(donaId, { produto_artesanal_id: paGrupo.id, titulo: 'Montagem' }, grupoId) as any;
        const gGrupo = await GastoService.add(donaId, 'atividade', prod.id, { nome: 'Fita', valor: 8 }) as any;
        const pessoal = await GastoService.addAtividade(donaId, { tipo: 'gasto', nome: 'Café', valor: 5, categoria: 'Lanche' }) as any;
        const an = await ProdutoVendaService.create(donaId, {
            titulo: 'Cesta do grupo', descricao: 'cesta',
            unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
        } as any, grupoId) as any;

        // Partição: o lançamento pessoal não se move pela lente do grupo.
        await expect(GastoService.moverGastos(donaId, { ids: [pessoal.id], destino: { produto_venda_id: an.id } }, grupoId))
            .rejects.toThrow(/Despesa/);
        // E o anúncio do grupo não é destino fora da lente.
        await expect(GastoService.moverGastos(donaId, { ids: [pessoal.id], destino: { produto_venda_id: an.id } }, null))
            .rejects.toThrow(/Anúncio/);

        await GastoService.moverGastos(donaId, { ids: [gGrupo.id], destino: { produto_venda_id: an.id } }, grupoId);
        const row = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: gGrupo.id } });
        expect(row.produto_venda_id).toBe(an.id);
        expect(row.grupo_id).toBe(grupoId);
        expect(row.atividade_id).toBeNull();

        const r = await resumo(donaId, grupoId);
        const linhaAn = r.por_especie.find((e: any) => e.produto_row_id === an.id);
        expect(linhaAn.atividades.map((a: any) => a.id)).toEqual([gGrupo.id]);
        expect(linhaAn.total).toBe(8);
        // Lançamento do card do anúncio: edita e apaga (antes dava 404).
        const ed = await GastoService.updateAtividade(donaId, gGrupo.id, { nome: 'Fita de cetim' }) as any;
        expect(ed.nome).toBe('Fita de cetim');
        await GastoService.removeAtividade(donaId, gGrupo.id);
    });
});
