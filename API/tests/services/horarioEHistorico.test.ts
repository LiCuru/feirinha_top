import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { ProdutoArtesanalNomeService } from '../../src/services/produtoArtesanal/produtoArtesanalNomeService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { CardHistoricoService } from '../../src/services/historico/cardHistoricoService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// 2026-10-23: (1) horas com início e fim — a duração sai deles, o gráfico
// semanal lê o período; (2) o histórico do card ("i"): cada mudança vira uma
// linha legível no card dela, particionada como o ledger, e quem não vê o
// financeiro do grupo não lê os eventos com valores.

const TEST_EMAIL = (label: string) => `test-hist-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
let donaId: string; let outraId: string; let membroId: string; let grupoId: string;

async function makeUser(label: string) {
    return (await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } })).id;
}
async function enderecoPessoal(uid: string) {
    const end = await prisma.endereco.create({ data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: uid }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: uid, endereco_id: end.id, modified_by: uid, modification_type: 'CREATE' } });
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: donaId, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

beforeAll(async () => {
    donaId = await makeUser('dona'); outraId = await makeUser('outra'); membroId = await makeUser('membro');
    for (const uid of [donaId, outraId, membroId]) await enderecoPessoal(uid);
    grupoId = (await GrupoService.create(donaId, { nome: 'Associação Histórico', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
    const endGrupo = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: donaId }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: donaId } });
    await grant(membroId, 'producao', 'visualizar');
});

afterAll(async () => {
    const ids = [donaId, outraId, membroId];
    await prisma.cardHistorico.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: grupoId }] } }).catch(() => {});
    await prisma.trabalhoRegistro.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.atividadeAvulsa.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('Horas com início e fim', () => {
    it('a duração sai do horário; validações; edição; gráfico semanal e resumo trazem o horário', async () => {
        const pa = await ProdutoArtesanalService.create(donaId, { nome: 'Sabonete' }) as any;
        const h = await GastoService.addHoras(donaId, { hora_inicio: '08:00', hora_fim: '10:30', data_trabalho: '2026-10-20', produto_artesanal_id: pa.id }) as any;
        expect(h.horas).toBe(2.5);
        expect(h.hora_inicio).toBe('08:00');
        expect(h.hora_fim).toBe('10:30');
        expect(h).not.toHaveProperty('hora_inicio_min');
        // Só um dos dois, fim antes do início, formato errado.
        await expect(GastoService.addHoras(donaId, { hora_inicio: '08:00', produto_artesanal_id: pa.id })).rejects.toThrow(/início e o fim/);
        await expect(GastoService.addHoras(donaId, { hora_inicio: '10:00', hora_fim: '09:00', produto_artesanal_id: pa.id })).rejects.toThrow(/depois do início/);
        await expect(GastoService.addHoras(donaId, { hora_inicio: '8h', hora_fim: '9h', produto_artesanal_id: pa.id })).rejects.toThrow(/HH:MM/);
        // Fim à meia-noite = fim do dia.
        const noite = await GastoService.addHoras(donaId, { hora_inicio: '22:00', hora_fim: '00:00', data_trabalho: '2026-10-21', produto_artesanal_id: pa.id }) as any;
        expect(noite.horas).toBe(2);
        expect(noite.hora_fim).toBe('24:00');
        // Sem horário continua valendo (só a duração).
        const so = await GastoService.addHoras(donaId, { horas: 1, data_trabalho: '2026-10-22', produto_artesanal_id: pa.id }) as any;
        expect(so.hora_inicio).toBeNull();

        const ed = await GastoService.updateHoras(donaId, h.id, { hora_inicio: '07:00', hora_fim: '10:30' }) as any;
        expect(ed.horas).toBe(3.5);
        const limpo = await GastoService.updateHoras(donaId, h.id, { hora_inicio: null, hora_fim: null }) as any;
        expect(limpo.hora_inicio).toBeNull();
        expect(limpo.horas).toBe(3.5);
        await GastoService.updateHoras(donaId, h.id, { hora_inicio: '07:00', hora_fim: '10:30' });

        const semana = await GastoService.horasPeriodo(donaId, { de: '2026-10-19', ate: '2026-10-25' }) as any[];
        expect(semana.every((x) => x.card_chave === `pa:${pa.id}`)).toBe(true);
        expect(semana.map((x) => [x.dia, x.hora_inicio, x.hora_fim, x.card])).toEqual([
            ['2026-10-20', '07:00', '10:30', 'Sabonete'],
            ['2026-10-21', '22:00', '24:00', 'Sabonete'],
            ['2026-10-22', null, null, 'Sabonete'],
        ]);
        // Outra pessoa não vê as minhas; período inválido.
        expect(await GastoService.horasPeriodo(outraId, { de: '2026-10-19', ate: '2026-10-25' })).toEqual([]);
        await expect(GastoService.horasPeriodo(donaId, { de: '2026-10-25', ate: '2026-10-19' })).rejects.toThrow(/Período inválido/);
        await expect(GastoService.horasPeriodo(donaId, { de: '2026-01-01', ate: '2026-12-31' })).rejects.toThrow(/muito longo/);

        const resumo: any = await GastoService.resumo(donaId, { from: null, to: null }, null);
        const linha = resumo.por_especie.find((e: any) => e.produto_artesanal_id === pa.id);
        expect(linha.registros_horas.find((r: any) => r.id === h.id)).toMatchObject({ hora_inicio: '07:00', hora_fim: '10:30' });
    });
});

describe('Histórico do card', () => {
    it('lente pessoal: produção e finanças no mesmo card, mais recente primeiro; outra pessoa não lê', async () => {
        const pa = await ProdutoArtesanalService.create(donaId, { nome: 'Vela' }) as any;
        await ProdutoArtesanalNomeService.update(pa.id, donaId, 'Vela de mel');
        const g = await GastoService.addAtividade(donaId, { tipo: 'gasto', nome: 'Pavio', valor: 12, produto_artesanal_id: pa.id }) as any;
        await GastoService.updateAtividade(donaId, g.id, { valor: 15 });
        await GastoService.addHoras(donaId, { hora_inicio: '09:00', hora_fim: '10:00', data_trabalho: '2026-10-20', produto_artesanal_id: pa.id });
        await GastoService.moverGastos(donaId, { ids: [g.id], destino: { categoria: 'Embalagem' } });

        const hist = await CardHistoricoService.listar(donaId, 'produto_artesanal', pa.id, null) as any[];
        const textos = hist.map((h) => h.descricao);
        expect(textos).toEqual([
            expect.stringContaining('movida para “Embalagem”'),
            expect.stringContaining('Horas trabalhadas registradas: 1h (20/10/2026, 09:00–10:00)'),
            'Gasto “Pavio” editado: valor R$ 12,00 → R$ 15,00',
            'Gasto “Pavio” de R$ 12,00 adicionado',
            'Nome: “Vela” → “Vela de mel”',
            'Produto “Vela” criado',
        ]);
        expect(hist[0].usuario?.id).toBe(donaId);
        // O destino registra a chegada.
        const avulsa = await prisma.atividadeAvulsa.findFirstOrThrow({ where: { nome: 'Embalagem', created_by: donaId } });
        const histAv = await CardHistoricoService.listar(donaId, 'atividade_avulsa', avulsa.id, null) as any[];
        expect(histAv.map((h) => h.descricao)).toContainEqual(expect.stringContaining('recebida de “Vela de mel”'));
        // Partição: o histórico pessoal de outra pessoa não vaza.
        expect(await CardHistoricoService.listar(outraId, 'produto_artesanal', pa.id, null)).toEqual([]);
        await expect(CardHistoricoService.listar(donaId, 'planta', pa.id, null)).rejects.toThrow(/Tipo de card/);
    });

    it('lente do grupo: membro sem financeiro vê só os eventos de produção', async () => {
        const pa = await ProdutoArtesanalService.create(donaId, { nome: 'Cesta', grupo_id: grupoId }) as any;
        await GastoService.addAtividade(donaId, { tipo: 'gasto', nome: 'Fita', valor: 8, produto_artesanal_id: pa.id }, grupoId);
        const daGestora = await CardHistoricoService.listar(donaId, 'produto_artesanal', pa.id, grupoId) as any[];
        expect(daGestora.map((h) => h.area).sort()).toEqual(['financeiro', 'producao']);
        const doMembro = await CardHistoricoService.listar(membroId, 'produto_artesanal', pa.id, grupoId) as any[];
        expect(doMembro.map((h) => h.descricao)).toEqual(['Produto “Cesta” criado']);
        // O ledger pessoal não enxerga o do grupo.
        expect(await CardHistoricoService.listar(donaId, 'produto_artesanal', pa.id, null)).toEqual([]);
    });
});
