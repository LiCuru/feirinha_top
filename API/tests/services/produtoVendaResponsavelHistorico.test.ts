import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

/**
 * D42 (2026-09-06) — histórico do "de quem é" de um anúncio do grupo
 * (`produto_venda_responsavel_historico`):
 *  • criar sob a lente abre a trilha (explícito = 'criacao'; sem valor = 'herdado',
 *    inclusive quando fica "do grupo");
 *  • trocar na edição grava 'edicao' + evento `responsavel_alterado`; salvar o
 *    mesmo valor não grava nada;
 *  • anúncio pessoal (sem lente) não tem trilha;
 *  • leitura: quem publicou ou quem a lente autorizou; estranho é barrado.
 */
const EMAIL = (l: string) => `test-resphist-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function makeUser(label: string, nome: string) {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true } });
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

describe('D42 — histórico do responsável do anúncio', () => {
    let gestoraId: string; let joanaId: string; let estranhoId: string;
    let grupoId: string;
    let cidaId: string; let joanaPessoaId: string;

    const novo = (titulo: string, responsavel?: string | null, grupo: string | null = grupoId) => ProdutoVendaService.create(gestoraId, {
        titulo, unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 10, quantidade_inicial: 3 }],
        ...(responsavel !== undefined ? { responsavel_pessoa_id: responsavel } : {}),
    } as any, grupo);

    const trilha = (produtoId: string) => prisma.produtoVendaResponsavelHistorico.findMany({
        where: { produto_id: produtoId }, orderBy: { registrado_em: 'asc' },
    });

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Maria Gestora');
        joanaId = await makeUser('joana', 'Joana Produtora');
        estranhoId = await makeUser('estranho', 'Estevão');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Trilha', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        await grant(gestoraId, grupoId, joanaId, 'produtos', 'visualizar');
        cidaId = (await GrupoPessoaService.criar(grupoId, gestoraId, { nome: 'Dona Cida' })).id;
        joanaPessoaId = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.usuario_id === joanaId)!.id;
        // Anunciar exige endereço (do grupo sob a lente; do usuário fora dela).
        const MUNICIPIO = { localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308' };
        const endGrupo = await prisma.endereco.create({ data: { cep: '01310-100', ...MUNICIPIO, created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: gestoraId } });
        const endGestora = await prisma.endereco.create({ data: { cep: '01310-200', ...MUNICIPIO, created_by: gestoraId }, select: { id: true } });
        await prisma.usuarioEndereco.create({ data: { usuario_id: gestoraId, endereco_id: endGestora.id, modified_by: gestoraId, modification_type: 'CREATE' } });
    });

    afterAll(async () => {
        const ids = [gestoraId, joanaId, estranhoId];
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('criar com responsável explícito grava origem "criacao" com o nome da época + evento', async () => {
        const p = await novo('Farinha da Cida', cidaId);
        const rows = await trilha(p.id);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ responsavel_pessoa_id: cidaId, pessoa_nome: 'Dona Cida', origem: 'criacao', registrado_por: gestoraId });
        const ev = await prisma.produtoEvento.findMany({ where: { produto_id: p.id, tipo: 'responsavel_definido' } });
        expect(ev).toHaveLength(1);
        expect(ev[0]!.detalhe).toBe('Dona Cida');
    });

    it('pessoa com conta: o nome gravado é o da conta vinculada', async () => {
        const p = await novo('Couve da Joana', joanaPessoaId);
        const rows = await trilha(p.id);
        expect(rows[0]!.pessoa_nome).toBe('Joana Produtora');
    });

    it('criar sem valor no body grava "herdado" (aqui: do grupo, sem evento)', async () => {
        const p = await novo('Cesta do grupo');
        const rows = await trilha(p.id);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ responsavel_pessoa_id: null, pessoa_nome: null, origem: 'herdado' });
        expect(await prisma.produtoEvento.count({ where: { produto_id: p.id, tipo: { startsWith: 'responsavel_' } } })).toBe(0);
    });

    it('anúncio pessoal (sem lente) não abre trilha', async () => {
        const p = await novo('Meu anúncio pessoal', undefined, null);
        expect(await trilha(p.id)).toHaveLength(0);
    });

    it('trocar na edição grava "edicao" + evento; voltar a "do grupo" também; repetir o mesmo valor não grava', async () => {
        const p = await novo('Doce troca de mãos', cidaId);
        await ProdutoVendaService.update(p.id, gestoraId, { responsavel_pessoa_id: joanaPessoaId } as any);
        await ProdutoVendaService.update(p.id, gestoraId, { responsavel_pessoa_id: joanaPessoaId } as any); // sem mudança
        await ProdutoVendaService.update(p.id, gestoraId, { responsavel_pessoa_id: null } as any);
        await ProdutoVendaService.update(p.id, gestoraId, { titulo: 'Doce renomeado' } as any); // não mexe no responsável
        const rows = await trilha(p.id);
        expect(rows.map((r) => [r.origem, r.responsavel_pessoa_id, r.pessoa_nome])).toEqual([
            ['criacao', cidaId, 'Dona Cida'],
            ['edicao', joanaPessoaId, 'Joana Produtora'],
            ['edicao', null, null],
        ]);
        const evs = await prisma.produtoEvento.findMany({ where: { produto_id: p.id, tipo: 'responsavel_alterado' }, orderBy: { created_at: 'asc' } });
        expect(evs.map((e) => e.detalhe)).toEqual(['Joana Produtora', 'Do grupo']);
        // O vigente acompanha a última linha.
        const atual = await prisma.produtoVenda.findUnique({ where: { id: p.id }, select: { responsavel_pessoa_id: true } });
        expect(atual!.responsavel_pessoa_id).toBeNull();
    });

    it('leitura: quem publicou e quem a lente autorizou veem (mais recente primeiro); estranho é barrado', async () => {
        const p = await novo('Anúncio lido', cidaId);
        await ProdutoVendaService.update(p.id, gestoraId, { responsavel_pessoa_id: joanaPessoaId } as any);
        const dona = await ProdutoVendaService.responsavelHistorico(gestoraId, p.id, null);
        expect(dona.map((h) => h.origem)).toEqual(['edicao', 'criacao']);
        expect(dona[0]).toMatchObject({ pessoa_nome: 'Joana Produtora', responsavel: { id: joanaPessoaId, nome: 'Joana Produtora' }, registrado_por: { nome: 'Maria Gestora' } });
        const membra = await ProdutoVendaService.responsavelHistorico(joanaId, p.id, grupoId);
        expect(membra).toHaveLength(2);
        await expect(ProdutoVendaService.responsavelHistorico(estranhoId, p.id, null)).rejects.toThrow(/não tem acesso/);
        await expect(ProdutoVendaService.responsavelHistorico(joanaId, p.id, null)).rejects.toThrow(/não tem acesso/);
    });

    it('o histórico geral do anúncio mostra os eventos do responsável', async () => {
        const p = await novo('Anúncio com histórico', cidaId);
        await ProdutoVendaService.update(p.id, gestoraId, { responsavel_pessoa_id: null } as any);
        const hist = await ProdutoVendaService.historico(gestoraId, p.id, null);
        const tipos = hist.map((e) => e.tipo);
        expect(tipos).toContain('responsavel_definido');
        expect(tipos).toContain('responsavel_alterado');
    });
});
