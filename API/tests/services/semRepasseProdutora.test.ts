import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';
import { FiscalService } from '../../src/services/fiscal/fiscalService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { listMinhasVendas } from '../../src/controllers/marketplace.controllers';
import { validarCiclo, descreverCiclo, semRepasse, cicloDefinido } from '../../src/utils/repasseCiclo';

// A política do repasse passa pelo portão da lente (identidade aprovada); aqui o assunto é outro.
process.env.IDENTIDADE_EXIGIR = 'false';

// 2026-10-26: "sem repasse" (D147: qualquer cadastro fiscal, antes só MEI) + pessoa autorizada como produtora de anúncio.

/** CNPJ válido a partir de 8 dígitos aleatórios + 0001 (dígitos verificadores calculados). */
function cnpjValido(): string {
    const base = [...Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)), 0, 0, 0, 1];
    const dv = (nums: number[]) => {
        const pesos = nums.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        const soma = nums.reduce((acc, n, i) => acc + n * pesos[i], 0);
        const r = soma % 11;
        return r < 2 ? 0 : 11 - r;
    };
    base.push(dv(base)); base.push(dv(base));
    return base.join('');
}

let dona: { id: string }; let membro: { id: string };
let grupoId: string;
let pessoaDona: string; let pessoaMembro: string; let cida: string;

async function grant(granterId: string, gid: string, targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId, grupoId: gid, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id });
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, gid);
}

beforeAll(async () => {
    dona = await createUserWithPassword({ email: `srp-dona-${randomUUID()}@example.com`, senha: 'Senha123!' });
    membro = await createUserWithPassword({ email: `srp-membro-${randomUUID()}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(dona.id, { nome: 'Doces da Maria' })).id;
    await grant(dona.id, grupoId, membro.id, 'producao', 'visualizar');
    const pessoas = await GrupoPessoaService.listar(grupoId, dona.id);
    pessoaDona = pessoas.find((p) => p.usuario_id === dona.id)!.id;
    pessoaMembro = pessoas.find((p) => p.usuario_id === membro.id)!.id;
    cida = (await GrupoPessoaService.criar(grupoId, dona.id, { nome: 'Dona Cida' })).id;
});

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: dona.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [dona.id, membro.id] } } });
});

describe('repasseCiclo — "nenhum"', () => {
    it('validarCiclo aceita nenhum sem dia; com dia recusa; não é ciclo definido, é sem repasse', () => {
        expect(validarCiclo('nenhum', null)).toEqual({ repasse_ciclo: 'nenhum', repasse_dia: null });
        expect(() => validarCiclo('nenhum', 3)).toThrow(/não tem dia/);
        const c = { repasse_ciclo: 'nenhum', repasse_dia: null };
        expect(cicloDefinido(c)).toBe(false);
        expect(semRepasse(c)).toBe(true);
        expect(descreverCiclo(c)).toMatch(/sem repasse/);
    });
});

describe('Produtora autorizada (anúncio)', () => {
    it('nasce desmarcada; toda pessoa (com e sem conta) vem no roster com pessoa_id e a marca', async () => {
        const roster = await GrupoMemberService.listMembers(dona.id, grupoId);
        const eu = roster.find((m) => m.id === dona.id)!;
        expect(eu.pessoa_id).toBe(pessoaDona);
        expect(eu.produtora_autorizada).toBe(false);
        expect(roster.find((m) => m.sem_conta)!.produtora_autorizada).toBe(false);
    });

    it('sem a marca a pessoa não entra como produtora de anúncio; com a marca entra', async () => {
        await expect(GrupoPessoaService.exigirProdutoraAutorizada(grupoId, cida)).rejects.toThrow(/não está autorizada como produtora/);
        const p = await GrupoPessoaService.atualizar(grupoId, dona.id, cida, { produtora_autorizada: true });
        expect(p.produtora_autorizada).toBe(true);
        await expect(GrupoPessoaService.exigirProdutoraAutorizada(grupoId, cida)).resolves.toBeUndefined();
        await expect(GrupoPessoaService.exigirProdutoraAutorizada(grupoId, null)).resolves.toBeUndefined();
        // Membro comum não marca.
        await expect(GrupoPessoaService.atualizar(grupoId, membro.id, pessoaMembro, { produtora_autorizada: true })).rejects.toThrow();
    });
});

describe('"Sem repasse"', () => {
    it('vale sem ser MEI, mas só com um único produtor marcado', async () => {
        // Cida já está marcada; marcar a dona também = 2 produtoras → "sem repasse" recusa.
        await GrupoPessoaService.atualizar(grupoId, dona.id, pessoaDona, { produtora_autorizada: true });
        await expect(GrupoService.update(grupoId, dona.id, { repasse_ciclo: 'nenhum', repasse_dia: null } as any)).rejects.toThrow(/único produtor/);
        await GrupoPessoaService.atualizar(grupoId, dona.id, cida, { produtora_autorizada: false });
        await GrupoService.setComissao(grupoId, dona.id, 0, { repasse_ciclo: 'nenhum', repasse_dia: null });
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { repasse_ciclo: true, repasse_dia: true } });
        expect(g).toEqual({ repasse_ciclo: 'nenhum', repasse_dia: null });
    });

    it('com "sem repasse", marcar uma segunda produtora é recusado nomeando a atual', async () => {
        await expect(GrupoPessoaService.atualizar(grupoId, dona.id, cida, { produtora_autorizada: true })).rejects.toThrow(/único produtor/);
    });

    it('anunciar passa sem dia de repasse; a política diz "sem repasse"; não há pendência nem atraso', async () => {
        await expect(GrupoRepasseService.exigirCicloDefinido(grupoId)).resolves.toBeUndefined();
        const pol = await GrupoRepasseService.politica(grupoId, dona.id);
        expect(pol.ciclo.sem_repasse).toBe(true);
        expect(pol.ciclo.definido).toBe(false);
        expect(pol.ciclo.descricao).toMatch(/sem repasse/);
        expect((await GrupoRepasseService.atrasoDoGrupo(grupoId)).atrasado).toBe(false);
    });

    it('anúncio sem produtora marcada fica DO GRUPO (nunca cai em quem publicou sem a marca); escolhida à mão sem a marca é erro', async () => {
        // O anúncio precisa do endereço do grupo (região atendida).
        const e = await prisma.endereco.create({ data: { cep: '80010-000', localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902', created_by: dona.id }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: e.id, principal: true, created_by: dona.id } });
        const novo = () => ProdutoVendaService.create(dona.id, { titulo: 'Pulseira', unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: 1 }] } as any, grupoId);

        // Dona desmarcada: "automático" não a faz dona — vira do grupo.
        await GrupoPessoaService.atualizar(grupoId, dona.id, pessoaDona, { produtora_autorizada: false });
        const semMarca: any = await novo();
        expect(semMarca).toMatchObject({ do_grupo: true, responsavel_pessoa_id: null });
        // Escolhida à mão sem a marca: erro, não silêncio.
        await expect(ProdutoVendaService.setResponsavel(semMarca.id, dona.id, { responsavel_pessoa_id: cida })).rejects.toThrow(/não está autorizada como produtora/);
        await expect(ProdutoVendaService.update(semMarca.id, dona.id, { responsavel_pessoa_id: cida, do_grupo: false } as any)).rejects.toThrow(/não está autorizada como produtora/);
        // Edição sem pessoa (o caso do "Brinco"): continua do grupo, não cai em quem publicou.
        const editado: any = await ProdutoVendaService.update(semMarca.id, dona.id, { responsavel_pessoa_id: null, do_grupo: false } as any);
        expect(editado).toMatchObject({ do_grupo: true, responsavel_pessoa_id: null });

        // Dona marcada: "automático" é ela.
        await GrupoPessoaService.atualizar(grupoId, dona.id, pessoaDona, { produtora_autorizada: true });
        const comMarca: any = await novo();
        expect(comMarca).toMatchObject({ do_grupo: false, responsavel_pessoa_id: pessoaDona });
        const devolvido: any = await ProdutoVendaService.setResponsavel(comMarca.id, dona.id, { do_grupo: true });
        expect(devolvido).toMatchObject({ do_grupo: true, responsavel: null });
    });

    it('D172: comissão e repasse só gravam juntos; um sem o outro é recusado e nada muda', async () => {
        const g = (await GrupoService.create(dona.id, { nome: 'Grupo do par' })).id;
        const estado = async () => {
            const r = await prisma.grupo.findUnique({ where: { id: g }, select: { repasse_ciclo: true, repasse_dia: true } });
            return { ...r, comissao: await GrupoRepasseService.comissaoDefinida(g) };
        };
        const vazio = { repasse_ciclo: null, repasse_dia: null, comissao: null };
        // Comissão sozinha; comissão com "sem repasse"; repasse sozinho (as duas rotas).
        await expect(GrupoService.setComissao(g, dona.id, 15)).rejects.toMatchObject({ statusCode: 400, code: 'FALTA_REPASSE' });
        await expect(GrupoService.setComissao(g, dona.id, 0)).rejects.toMatchObject({ code: 'FALTA_REPASSE' });
        await expect(GrupoService.setComissao(g, dona.id, 15, { repasse_ciclo: 'nenhum', repasse_dia: null })).rejects.toMatchObject({ code: 'FALTA_REPASSE' });
        await expect(GrupoService.update(g, dona.id, { repasse_ciclo: 'semanal', repasse_dia: 5 } as any)).rejects.toMatchObject({ code: 'FALTA_COMISSAO' });
        await expect(GrupoService.update(g, dona.id, { repasse_ciclo: 'nenhum', repasse_dia: null } as any)).rejects.toMatchObject({ code: 'FALTA_COMISSAO' });
        expect(await estado()).toEqual(vazio);
        // Os dois juntos gravam.
        expect(await GrupoService.setComissao(g, dona.id, 15, { repasse_ciclo: 'semanal', repasse_dia: 5 })).toMatchObject({ percentual_grupo: 15, repasse_ciclo: 'semanal', repasse_dia: 5 });
        // Com o par completo, mudar um só vale; mudar só o dia não repete o histórico da comissão.
        await GrupoService.setComissao(g, dona.id, 15, { repasse_ciclo: 'mensal', repasse_dia: 10 });
        expect(await prisma.grupoCommission.count({ where: { grupo_id: g } })).toBe(1);
        await GrupoService.setComissao(g, dona.id, 20);
        expect(await estado()).toEqual({ repasse_ciclo: 'mensal', repasse_dia: 10, comissao: 20 });
        // Tirar o repasse, ou ir para "sem repasse", com comissão ligada: recusado.
        await expect(GrupoService.update(g, dona.id, { repasse_ciclo: null, repasse_dia: null } as any)).rejects.toMatchObject({ code: 'FALTA_REPASSE' });
        await expect(GrupoService.update(g, dona.id, { repasse_ciclo: 'nenhum', repasse_dia: null } as any)).rejects.toMatchObject({ code: 'FALTA_REPASSE' });
        // 0% e 100% combinam com "sem repasse".
        for (const pct of [0, 100]) {
            await GrupoService.setComissao(g, dona.id, pct, { repasse_ciclo: 'nenhum', repasse_dia: null });
            expect(await estado()).toEqual({ repasse_ciclo: 'nenhum', repasse_dia: null, comissao: pct });
        }
    });

    it('D171: grupo que já estava com comissão e sem dia continua com a aba Vendas travada até completar o par', async () => {
        const res = () => { const r: any = { codigo: 200, corpo: null, status(n: number) { r.codigo = n; return r; }, json(b: any) { r.corpo = b; return r; } }; return r; };
        const vendas = async () => { const r = res(); await listMinhasVendas({ user: { id: dona.id }, headers: { 'x-grupo-contexto': grupoId }, header: (h: string) => (h.toLowerCase() === 'x-grupo-contexto' ? grupoId : undefined), get: (h: string) => (h.toLowerCase() === 'x-grupo-contexto' ? grupoId : undefined), query: {} } as any, r); return r; };
        expect((await vendas()).codigo).toBe(200);
        // Gravado antes da D172: comissão com o grupo em "sem repasse".
        await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 15, created_by: dona.id } });
        const travada = await vendas();
        expect(travada.codigo).toBe(403);
        expect(travada.corpo.code).toBe('REPASSE_NAO_CADASTRADO');
        await expect(GrupoRepasseService.exigirCicloDefinido(grupoId)).rejects.toThrow(/cobra comissão/);
        await GrupoService.setComissao(grupoId, dona.id, 15, { repasse_ciclo: 'semanal', repasse_dia: 5 });
        expect((await vendas()).codigo).toBe(200);
        await GrupoService.setComissao(grupoId, dona.id, 0, { repasse_ciclo: 'nenhum', repasse_dia: null });
        expect((await vendas()).codigo).toBe(200);
    });

    // "Nenhum" (só CPF) saiu da lista: o cadastro não o aceita mais (D161).
    it('D147: trocar o cadastro fiscal (MEI, CNPJ) não derruba o "sem repasse"', async () => {
        for (const doc of [{ cnpj: cnpjValido(), razaoSocial: 'Maria da Silva', mei: true }, { cnpj: cnpjValido(), razaoSocial: 'Cooperativa', mei: false }]) {
            await FiscalService.atualizarCadastro({ grupoId }, doc, dona.id);
            await expect(GrupoRepasseService.exigirCicloDefinido(grupoId)).resolves.toBeUndefined();
        }
    });
});
