import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { GastoService } from '../../src/services/gasto/gastoService';
import { GrupoService } from '../../src/services/grupo/grupoService';

// ── About this suite ─────────────────────────────────────────────────────────
// O ledger unificado (migracao_ledger_unificado): uma tabela
// (atividade_financeira) com duas formas — gasto de PRODUÇÃO (a antiga tabela
// `gasto`, presa a uma atividade/planta) e lançamento MANUAL (espécie/produto/
// atividade avulsa). As regras que separam as formas vivem só no service, não
// em constraint — esta suíte é o que as torna executáveis, na ordem de risco:
//   1. partição de lente no resumo (dinheiro nunca cruza ledgers)
//   2. discriminador e fronteiras de rota entre as duas formas
//   3. resolverAvulsa (find-or-create por escopo, case-insensitive, rename)
//   4. removeAtividadeAvulsa (entidade + lançamentos caem juntos e voltam)
//   5. aritmética do resumo (totais, processos × lançamentos, avulsa vazia)
// Roda contra o banco de teste real, como gastoService.test.ts.

const EMAIL = (label: string) =>
    `test-ledger-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let donoId: string;
let grupoId: string;
let especieId: string;
let atividadePessoalId: string;
let atividadeGrupoId: string;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true } });
    return u.id;
}

beforeAll(async () => {
    donoId = await makeUser('dono');
    const g = await GrupoService.create(donoId, { nome: 'Associação Ledger' });
    grupoId = g.id;
    const e = await prisma.especie.create({
        data: { nome_cientifico: `Ledger Especie ${randomUUID().slice(0, 8)}`, created_by: donoId },
    });
    especieId = e.id;
    // Duas atividades da mesma espécie, uma em cada ledger — o palco da
    // partição. Criadas direto (o CRUD de atividade tem suíte própria).
    const pessoal = await prisma.atividade.create({
        data: { tipo: 'producao', especie_id: especieId, created_by: donoId, realizado_por: donoId },
        select: { id: true },
    });
    atividadePessoalId = pessoal.id;
    const doGrupo = await prisma.atividade.create({
        data: { tipo: 'producao', especie_id: especieId, grupo_id: grupoId, created_by: donoId, realizado_por: donoId },
        select: { id: true },
    });
    atividadeGrupoId = doGrupo.id;
});

afterAll(async () => {
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: donoId } }).catch(() => {});
    await prisma.atividadeAvulsa.deleteMany({ where: { created_by: donoId } }).catch(() => {});
    await prisma.atividade.deleteMany({ where: { created_by: donoId } }).catch(() => {});
    await prisma.especie.deleteMany({ where: { id: especieId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: donoId } }).catch(() => {});
});

// ── 1. Partição de lente no resumo ──────────────────────────────────────────
describe('partição de lente: gasto de produção nunca cruza ledgers', () => {
    let gastoPessoalId: string;
    let gastoGrupoId: string;

    beforeAll(async () => {
        const gp = await GastoService.add(donoId, 'atividade', atividadePessoalId, { nome: 'adubo pessoal', valor: 30 });
        gastoPessoalId = gp.id;
        const gg = await GastoService.add(donoId, 'atividade', atividadeGrupoId, { nome: 'adubo do grupo', valor: 70 });
        gastoGrupoId = gg.id;
    });

    it('lente pessoal vê só o gasto pessoal — mesmo sendo o autor dos dois', async () => {
        const pessoal = await GastoService.resumo(donoId) as any;
        const itens = pessoal.por_especie.flatMap((e: any) => e.processos.flatMap((p: any) => p.itens.map((i: any) => i.id)));
        expect(itens).toContain(gastoPessoalId);
        expect(itens).not.toContain(gastoGrupoId);
        expect(pessoal.total_geral).toBeCloseTo(30, 4);
    });

    it('lente do grupo vê só o gasto pendurado em produção do grupo', async () => {
        const doGrupo = await GastoService.resumo(donoId, {}, grupoId) as any;
        const itens = doGrupo.por_especie.flatMap((e: any) => e.processos.flatMap((p: any) => p.itens.map((i: any) => i.id)));
        expect(itens).toContain(gastoGrupoId);
        expect(itens).not.toContain(gastoPessoalId);
        expect(doGrupo.total_geral).toBeCloseTo(70, 4);
    });

    it('lançamentos avulsos também não cruzam: pessoal × grupo', async () => {
        const avulsoPessoal = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'feira pessoal', valor: 5 }) as any;
        const avulsoGrupo = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'feira do grupo', valor: 7 }, grupoId) as any;

        const pessoal = await GastoService.resumo(donoId) as any;
        expect(pessoal.atividades.map((a: any) => a.id)).toContain(avulsoPessoal.id);
        expect(pessoal.atividades.map((a: any) => a.id)).not.toContain(avulsoGrupo.id);
        expect(pessoal.atividades_avulsas.map((av: any) => av.nome)).toContain('feira pessoal');
        expect(pessoal.atividades_avulsas.map((av: any) => av.nome)).not.toContain('feira do grupo');

        const doGrupo = await GastoService.resumo(donoId, {}, grupoId) as any;
        expect(doGrupo.atividades.map((a: any) => a.id)).toContain(avulsoGrupo.id);
        expect(doGrupo.atividades.map((a: any) => a.id)).not.toContain(avulsoPessoal.id);
    });
});

// ── 2. Discriminador e fronteiras de rota ───────────────────────────────────
describe('discriminador: as duas formas não se alcançam pelas rotas erradas', () => {
    it('lançamento manual sem espécie/produto SEMPRE nasce com a entidade avulsa', async () => {
        const semCategoria = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'Transporte teste', valor: 3 }) as any;
        expect(semCategoria.atividade_avulsa_id).toBeTruthy();
        // Sem `categoria` no input, o nome vira a categoria (agrupamento legado).
        expect(semCategoria.categoria).toBe('Transporte teste');

        const comCategoria = await GastoService.addAtividade(donoId, { tipo: 'ganho', nome: 'venda balcão', categoria: 'Balcão', valor: 9 }) as any;
        expect(comCategoria.atividade_avulsa_id).toBeTruthy();
        expect(comCategoria.categoria).toBe('Balcão');
        expect(comCategoria.atividade_avulsa_id).not.toBe(semCategoria.atividade_avulsa_id);
    });

    it('lançamento de espécie não ganha avulsa', async () => {
        const deEspecie = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'insumo', valor: 4, especie_id: especieId }) as any;
        expect(deEspecie.atividade_avulsa_id).toBeNull();
        expect(deEspecie.categoria).toBeNull();
    });

    it('rotas manuais não enxergam gasto de produção', async () => {
        const g = await GastoService.add(donoId, 'atividade', atividadePessoalId, { nome: 'isca', valor: 2 });
        await expect(GastoService.updateAtividade(donoId, g.id, { nome: 'x' })).rejects.toThrow();
        await expect(GastoService.removeAtividade(donoId, g.id)).rejects.toThrow();
        // Continua vivo e visível na rota certa.
        const rows = await GastoService.list(donoId, 'atividade', atividadePessoalId);
        expect(rows.map((r) => r.id)).toContain(g.id);
    });

    it('restore não cruza as formas', async () => {
        // Gasto de produção excluído: só restoreGasto o traz de volta.
        const g = await GastoService.add(donoId, 'atividade', atividadePessoalId, { nome: 'engano', valor: 1 });
        await GastoService.remove(donoId, 'atividade', atividadePessoalId, g.id);
        await expect(GastoService.restoreAtividade(donoId, g.id)).rejects.toThrow();
        const devolvido = await GastoService.restoreGasto(donoId, g.id) as any;
        expect(devolvido.id).toBe(g.id);
        await GastoService.remove(donoId, 'atividade', atividadePessoalId, g.id); // limpa

        // Lançamento manual excluído: só restoreAtividade o traz de volta.
        const m = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'manual restore', valor: 6 }) as any;
        await GastoService.removeAtividade(donoId, m.id);
        await expect(GastoService.restoreGasto(donoId, m.id)).rejects.toThrow();
        const volta = await GastoService.restoreAtividade(donoId, m.id) as any;
        expect(volta.id).toBe(m.id);
    });

    it('listExcluidos separa as duas formas', async () => {
        const g = await GastoService.add(donoId, 'atividade', atividadePessoalId, { nome: 'gasto lixeira', valor: 8 });
        await GastoService.remove(donoId, 'atividade', atividadePessoalId, g.id);
        const m = await GastoService.addAtividade(donoId, { tipo: 'ganho', nome: 'manual lixeira', valor: 11 }) as any;
        await GastoService.removeAtividade(donoId, m.id);

        const ex = await GastoService.listExcluidos(donoId);
        expect(ex.gastos.map((x: any) => x.id)).toContain(g.id);
        expect(ex.gastos.map((x: any) => x.id)).not.toContain(m.id);
        expect(ex.atividades.map((x: any) => x.id)).toContain(m.id);
        expect(ex.atividades.map((x: any) => x.id)).not.toContain(g.id);
        // alvo_tipo continua derivável (o front roteia o restore por ele).
        expect(ex.gastos.find((x: any) => x.id === g.id)?.alvo_tipo).toBe('atividade');
    });
});

// ── 3. resolverAvulsa: find-or-create por escopo ────────────────────────────
describe('atividade avulsa: uma entidade por nome por escopo', () => {
    it('mesmo nome (case-insensitive) reusa a entidade', async () => {
        const a = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'barraca', categoria: 'Feira Grande', valor: 1 }) as any;
        const b = await GastoService.addAtividade(donoId, { tipo: 'ganho', nome: 'caixa', categoria: 'feira grande', valor: 2 }) as any;
        expect(b.atividade_avulsa_id).toBe(a.atividade_avulsa_id);
        // A categoria derivada preserva a grafia da entidade original.
        expect(b.categoria).toBe('Feira Grande');
    });

    it('mesma string em escopo pessoal × grupo = entidades distintas', async () => {
        const pessoal = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Escambo' }) as any;
        const doGrupo = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Escambo' }, grupoId) as any;
        expect(pessoal.id).not.toBe(doGrupo.id);
        expect(pessoal.grupo_id).toBeNull();
        expect(doGrupo.grupo_id).toBe(grupoId);
    });

    it('createAtividadeAvulsa é idempotente por nome', async () => {
        const primeira = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Mutirão' }) as any;
        const segunda = await GastoService.createAtividadeAvulsa(donoId, { nome: 'mutirão' }) as any;
        expect(segunda.id).toBe(primeira.id);
    });

    it('rename é um UPDATE na entidade e reflete na categoria dos lançamentos', async () => {
        const criada = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Rifa' }) as any;
        const lanc = await GastoService.addAtividade(donoId, { tipo: 'ganho', nome: 'bilhetes', categoria: 'Rifa', valor: 15 }) as any;
        expect(lanc.atividade_avulsa_id).toBe(criada.id);

        const renomeada = await GastoService.renameAtividadeAvulsa(donoId, criada.id, 'Rifa beneficente') as any;
        expect(renomeada.nome).toBe('Rifa beneficente');
        const resumo = await GastoService.resumo(donoId) as any;
        const item = resumo.atividades.find((a: any) => a.id === lanc.id);
        expect(item.categoria).toBe('Rifa beneficente');
    });

    it('rename recusa conflito com outra categoria viva do escopo', async () => {
        const a = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Conflito A' }) as any;
        await GastoService.createAtividadeAvulsa(donoId, { nome: 'Conflito B' });
        await expect(GastoService.renameAtividadeAvulsa(donoId, a.id, 'conflito b')).rejects.toThrow(/Já existe/);
    });

    it('só o dono (ou financeiro/gerenciar no grupo) gere a entidade', async () => {
        const intruso = await makeUser('intruso');
        try {
            const minha = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Privada' }) as any;
            await expect(GastoService.renameAtividadeAvulsa(intruso, minha.id, 'roubada')).rejects.toThrow();
            await expect(GastoService.removeAtividadeAvulsa(intruso, minha.id)).rejects.toThrow();
        } finally {
            await prisma.usuario.deleteMany({ where: { id: intruso } });
        }
    });
});

// ── 4. removeAtividadeAvulsa: entidade + lançamentos caem juntos ────────────
describe('excluir a categoria move os lançamentos junto — e eles voltam', () => {
    it('soft-delete em transação; lançamentos ficam recuperáveis', async () => {
        const cat = await GastoService.createAtividadeAvulsa(donoId, { nome: 'Descartável' }) as any;
        const l1 = await GastoService.addAtividade(donoId, { tipo: 'gasto', nome: 'd1', categoria: 'Descartável', valor: 10 }) as any;
        const l2 = await GastoService.addAtividade(donoId, { tipo: 'ganho', nome: 'd2', categoria: 'Descartável', valor: 20 }) as any;

        await GastoService.removeAtividadeAvulsa(donoId, cat.id);

        const resumo = await GastoService.resumo(donoId) as any;
        expect(resumo.atividades_avulsas.map((a: any) => a.id)).not.toContain(cat.id);
        expect(resumo.atividades.map((a: any) => a.id)).not.toContain(l1.id);
        expect(resumo.atividades.map((a: any) => a.id)).not.toContain(l2.id);

        const ex = await GastoService.listExcluidos(donoId);
        expect(ex.atividades.map((x: any) => x.id)).toEqual(expect.arrayContaining([l1.id, l2.id]));

        const volta = await GastoService.restoreAtividade(donoId, l1.id) as any;
        expect(volta.id).toBe(l1.id);
        const depois = await GastoService.resumo(donoId) as any;
        expect(depois.atividades.map((a: any) => a.id)).toContain(l1.id);
    });
});

// ── 5. Aritmética do resumo ─────────────────────────────────────────────────
describe('resumo: totais, processos × lançamentos, avulsa vazia', () => {
    let dona2: string;
    afterAll(async () => {
        await prisma.atividadeFinanceira.deleteMany({ where: { created_by: dona2 } }).catch(() => {});
        await prisma.atividadeAvulsa.deleteMany({ where: { created_by: dona2 } }).catch(() => {});
        await prisma.atividade.deleteMany({ where: { created_by: dona2 } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: dona2 } }).catch(() => {});
    });

    it('produção entra em processos; manual em atividades; os totais somam os dois', async () => {
        // Usuária limpa — a aritmética não depende do que as suítes acima criaram.
        dona2 = await makeUser('dona2');
        const ativ = await prisma.atividade.create({
            data: { tipo: 'producao', especie_id: especieId, created_by: dona2, realizado_por: dona2 },
            select: { id: true },
        });
        await GastoService.add(dona2, 'atividade', ativ.id, { nome: 'caixas', valor: 12.5 });
        await GastoService.addAtividade(dona2, { tipo: 'gasto', nome: 'gasolina', categoria: 'Entregas', valor: 7.5 });
        await GastoService.addAtividade(dona2, { tipo: 'ganho', nome: 'frete cobrado', categoria: 'Entregas', valor: 40 });
        await GastoService.addAtividade(dona2, { tipo: 'ganho', nome: 'venda direta', valor: 100, especie_id: especieId });
        await GastoService.createAtividadeAvulsa(dona2, { nome: 'Planejada' }); // vazia

        const r = await GastoService.resumo(dona2) as any;
        // total_geral = 12.5 (produção) + 7.5 (manual avulso); earned = 40 + 100.
        expect(r.total_geral).toBeCloseTo(20, 4);
        expect(r.total_earned).toBeCloseTo(140, 4);

        const linha = r.por_especie.find((e: any) => e.especie_id === especieId);
        expect(linha.total).toBeCloseTo(12.5, 4); // só a produção; o 100 é ganho (earned)
        expect(linha.processos.length).toBe(1);
        expect(linha.processos[0].itens[0].nome).toBe('caixas');
        expect(linha.earned).toBeCloseTo(100, 4);

        // Avulsos: dois lançamentos na mesma categoria + a vazia listada.
        expect(r.atividades.length).toBe(2);
        expect(r.atividades.every((a: any) => a.categoria === 'Entregas')).toBe(true);
        const nomesAvulsas = r.atividades_avulsas.map((a: any) => a.nome);
        expect(nomesAvulsas).toEqual(expect.arrayContaining(['Entregas', 'Planejada']));
    });
});
