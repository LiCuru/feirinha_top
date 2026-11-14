import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService, MOTIVO_PESSOA_REMOVIDA } from '../../src/services/grupo/grupoPessoaService';

/**
 * Pessoas do grupo (D42): a gestora cadastra quem produz/vende pelo grupo
 * pelo nome; conta é opcional. Membros com conta ganham linha vinculada ao
 * listar. Nada aqui confere permissão.
 */
const EMAIL = (label: string) => `test-pessoa-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function makeUser(label: string, nome: string): Promise<string> {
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

describe('GrupoPessoaService — pessoas do grupo (D42)', () => {
    let gestoraId: string;
    let membroId: string;
    let estranhoId: string;
    let semGrupoId: string;
    let grupoId: string;
    let outroGrupoId: string;

    beforeAll(async () => {
        gestoraId = await makeUser('gestora', 'Maria Gestora');
        membroId = await makeUser('membro', 'Joana Membro');
        estranhoId = await makeUser('estranho', 'Estevão');
        semGrupoId = await makeUser('semgrupo', 'Cida Sem Conta Ainda');
        grupoId = (await GrupoService.create(gestoraId, { nome: 'Associação Pessoas' })).id;
        outroGrupoId = (await GrupoService.create(estranhoId, { nome: 'Outro Grupo' })).id;
        await grant(gestoraId, grupoId, membroId, 'producao', 'visualizar');
    });

    afterAll(async () => {
        const ids = [gestoraId, membroId, estranhoId, semGrupoId];
        await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: { in: [grupoId, outroGrupoId] } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: { in: [grupoId, outroGrupoId] } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: [grupoId, outroGrupoId] } } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: [grupoId, outroGrupoId] } } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: { in: [grupoId, outroGrupoId] } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('listar cria (uma vez) a linha vinculada do criador e de cada membro aceito', async () => {
        const antes = await GrupoPessoaService.listar(grupoId, membroId);
        const comConta = antes.filter((p) => !p.sem_conta);
        expect(comConta.map((p) => p.usuario_id).sort()).toEqual([gestoraId, membroId].sort());
        expect(comConta.find((p) => p.usuario_id === gestoraId)?.nome).toBe('Maria Gestora');
        // Idempotente.
        const depois = await GrupoPessoaService.listar(grupoId, gestoraId);
        expect(depois.filter((p) => !p.sem_conta).length).toBe(2);
        // pix_key só para quem gerencia/financeiro: membro sem financeiro não vê a chave.
        expect('pix_key' in antes[0]!).toBe(false);
        expect('pix_key' in depois[0]!).toBe(true);
    });

    it('estranho não lista', async () => {
        await expect(GrupoPessoaService.listar(grupoId, estranhoId)).rejects.toThrow();
    });

    it('gestora cria pessoa sem conta; membro comum não', async () => {
        const cida = await GrupoPessoaService.criar(grupoId, gestoraId, { nome: '  Dona Cida ', pix_key: 'cida@pix' });
        expect(cida.sem_conta).toBe(true);
        expect(cida.nome).toBe('Dona Cida');
        expect(cida.pix_key).toBe('cida@pix');
        await expect(GrupoPessoaService.criar(grupoId, membroId, { nome: 'Fulana' })).rejects.toThrow();
        await expect(GrupoPessoaService.criar(grupoId, gestoraId, { nome: 'X' })).rejects.toThrow(/Nome/);
    });

    it('roster (listMembers) mostra a pessoa sem conta para todo membro, sem e-mail; página pública não', async () => {
        const roster = await GrupoMemberService.listMembers(membroId, grupoId);
        const cida = roster.find((m) => m.sem_conta);
        expect(cida).toBeDefined();
        expect(cida!.nome).toBe('Dona Cida');
        expect(cida!.email).toBe('');
        expect(cida!.grants).toEqual([]);
        expect(cida!.username_slug).toBeNull();
        // Chave Pix só para quem gerencia/financeiro (2026-09-06): membro comum não a vê no quadro.
        expect('pix_key' in cida!).toBe(false);
        const rosterGestora = await GrupoMemberService.listMembers(gestoraId, grupoId);
        expect(rosterGestora.find((m) => m.sem_conta)!.pix_key).toBe('cida@pix');
        const publicos = await (GrupoService as any).membrosPublicos(grupoId);
        expect(publicos.some((m: any) => m.nome === 'Dona Cida')).toBe(false);
    });

    it('atualizar e remover; remover exige pessoa sem conta', async () => {
        const lista = await GrupoPessoaService.listar(grupoId, gestoraId);
        const cida = lista.find((p) => p.sem_conta)!;
        const up = await GrupoPessoaService.atualizar(grupoId, gestoraId, cida.id, { nome: 'Cida Silva', pix_key: '' });
        expect(up.nome).toBe('Cida Silva');
        expect(up.pix_key).toBeNull();
        // Histórico da chave (2026-09-06): a primeira (no criar) e a remoção
        // (pix_key NULL), com quem registrou; salvar a mesma chave não gera linha.
        await GrupoPessoaService.atualizar(grupoId, gestoraId, cida.id, { pix_key: '' });
        const hist = await GrupoPessoaService.pixHistorico(grupoId, gestoraId, cida.id);
        expect(hist.map((h) => h.pix_key)).toEqual([null, 'cida@pix']);
        expect(hist.every((h) => h.registrado_por?.id === gestoraId)).toBe(true);
        expect(hist[0]!.registrado_em.getTime()).toBeGreaterThanOrEqual(hist[1]!.registrado_em.getTime());
        // Membro sem financeiro não consulta o histórico; estranho tampouco.
        await expect(GrupoPessoaService.pixHistorico(grupoId, membroId, cida.id)).rejects.toThrow(/histórico/);
        await expect(GrupoPessoaService.pixHistorico(grupoId, estranhoId, cida.id)).rejects.toThrow();
        const daGestora = lista.find((p) => p.usuario_id === gestoraId)!;
        await expect(GrupoPessoaService.remover(grupoId, gestoraId, daGestora.id)).rejects.toThrow(/conta vinculada/);
        // Pessoa de outro grupo não é alcançável por este.
        const outra = await GrupoPessoaService.criar(outroGrupoId, estranhoId, { nome: 'Pessoa do Outro' });
        await expect(GrupoPessoaService.atualizar(grupoId, gestoraId, outra.id, { nome: 'Sequestro' })).rejects.toThrow();
    });

    // Revisão de segurança 2026-10-06 (SUS-1): o vínculo punha na hora o nome
    // e a foto de QUALQUER conta como pessoa do grupo, com só o convite
    // pendente. Agora a conta precisa ter aceitado o grupo antes.
    it('vincular conta: quem não é membro recebe o convite e só é vinculado depois de aceitar; unicidade conta-por-grupo; desvincular preserva o nome', async () => {
        const lista = await GrupoPessoaService.listar(grupoId, gestoraId);
        const cida = lista.find((p) => p.sem_conta)!;
        // Conta já pessoa do grupo (membro) não pode ser vinculada de novo.
        await expect(GrupoPessoaService.vincular(grupoId, gestoraId, cida.id, membroId)).rejects.toThrow(/já é uma pessoa/);
        // Conta de fora: nada é vinculado; o convite producao/visualizar é aberto.
        await expect(GrupoPessoaService.vincular(grupoId, gestoraId, cida.id, semGrupoId)).rejects.toThrow(/ainda não faz parte do grupo/);
        const aindaSemConta = (await GrupoPessoaService.listar(grupoId, gestoraId)).find((p) => p.id === cida.id)!;
        expect(aindaSemConta.sem_conta).toBe(true);
        expect(aindaSemConta.usuario_id ?? null).toBeNull();
        const convites = await GrupoMemberService.listMyInvites(semGrupoId);
        expect(convites.some((c) => c.grupo_id === grupoId)).toBe(true);
        // Tentar de novo com o convite ainda pendente continua recusando (sem duplicar convite).
        await expect(GrupoPessoaService.vincular(grupoId, gestoraId, cida.id, semGrupoId)).rejects.toThrow(/ainda não faz parte do grupo/);
        // A pessoa aceita o grupo — aí sim o vínculo acontece.
        await GrupoMemberService.acceptInvite(semGrupoId, grupoId);
        const vinc = await GrupoPessoaService.vincular(grupoId, gestoraId, cida.id, semGrupoId);
        expect(vinc.sem_conta).toBe(false);
        expect(vinc.usuario_id).toBe(semGrupoId);
        // Nome exibido passa a ser o da conta.
        expect(vinc.nome).toBe('Cida Sem Conta Ainda');
        // Vinculada, some do roster como sem-conta.
        const roster = await GrupoMemberService.listMembers(gestoraId, grupoId);
        expect(roster.some((m) => m.sem_conta)).toBe(false);
        const des = await GrupoPessoaService.desvincular(grupoId, gestoraId, cida.id);
        expect(des.sem_conta).toBe(true);
        expect(des.nome).toBe('Cida Sem Conta Ainda');
    });

    it('helpers de responsável: pessoa do grupo passa; de outro grupo, removida ou sem lente falham', async () => {
        const lista = await GrupoPessoaService.listar(grupoId, gestoraId);
        const cida = lista.find((p) => p.sem_conta)!;
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, cida.id)).resolves.toBe(cida.id);
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, null)).resolves.toBeNull();
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, undefined)).resolves.toBeNull();
        await expect(GrupoPessoaService.resolverResponsavel(null, cida.id)).rejects.toThrow(/lente do grupo/);
        await expect(GrupoPessoaService.resolverResponsavel(outroGrupoId, cida.id)).rejects.toThrow(/pessoa deste grupo/);
        // Dois anúncios do grupo: um de que Cida é responsável, outro do grupo.
        const mk = async (titulo: string, responsavel: string | null) => (await prisma.produtoVenda.create({
            data: {
                grupo_vendedor_id: grupoId, usuario_vendedor_id: gestoraId, responsavel_pessoa_id: responsavel,
                ativo: true, aprovado_por: gestoraId, aprovado_em: new Date(),
                titulos: { create: { titulo, created_by: gestoraId } },
            },
            select: { id: true },
        })).id;
        const daCida = await mk('Queijo da Cida', cida.id);
        const doGrupo = await mk('Mel do grupo', null);

        const r = await GrupoPessoaService.remover(grupoId, gestoraId, cida.id);
        expect(r.anuncios_excluidos).toBe(1);
        await expect(GrupoPessoaService.resolverResponsavel(grupoId, cida.id)).rejects.toThrow(/pessoa deste grupo/);
        expect((await GrupoPessoaService.listar(grupoId, gestoraId)).some((p) => p.id === cida.id)).toBe(false);
        expect(await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, gestoraId)).toHaveLength(1);

        // O anúncio dela saiu da prateleira (excluído, inativo); o do grupo ficou.
        // Conferido direto no banco: desde 2026-10-20 a prateleira (listMine)
        // só mostra anúncio COM estoque, e estes dois nascem sem unidades — o
        // listMine voltava vazio e o teste falhava por um motivo que não é o
        // dele. O que importa aqui é qual anúncio a remoção atingiu.
        const ficou = await prisma.produtoVenda.findUnique({ where: { id: doGrupo }, select: { ativo: true, excluido_em: true } });
        expect(ficou).toEqual({ ativo: true, excluido_em: null });
        const naPrateleira = await prisma.produtoVenda.findMany({ where: { grupo_vendedor_id: grupoId, aprovado_em: { not: null }, excluido_em: null }, select: { id: true } });
        expect(naPrateleira.map((p) => p.id)).toEqual([doGrupo]);
        const linha = await prisma.produtoVenda.findUnique({ where: { id: daCida }, select: { ativo: true, excluido_em: true, excluido_por: true, excluido_motivo: true, responsavel_pessoa_id: true } });
        expect(linha!.ativo).toBe(false);
        expect(linha!.excluido_em).not.toBeNull();
        expect(linha!.excluido_por).toBe(gestoraId);
        expect(linha!.excluido_motivo).toBe(MOTIVO_PESSOA_REMOVIDA);
        // A responsável fica gravada: é a auditoria.
        expect(linha!.responsavel_pessoa_id).toBe(cida.id);

        // Auditoria: só gerência lista; a pessoa removida aparece como removida.
        const excluidos = await GrupoPessoaService.listarAnunciosExcluidos(grupoId, gestoraId);
        expect(excluidos.map((a) => a.id)).toEqual([daCida]);
        expect(excluidos[0]!.titulo).toBe('Queijo da Cida');
        expect(excluidos[0]!.responsavel?.removida).toBe(true);
        expect(excluidos[0]!.excluido_por?.id).toBe(gestoraId);
        expect(excluidos[0]!.excluido_motivo).toBe(MOTIVO_PESSOA_REMOVIDA);
        await expect(GrupoPessoaService.listarAnunciosExcluidos(grupoId, membroId)).rejects.toThrow();
        // Evento no histórico do anúncio.
        const ev = await prisma.produtoEvento.findFirst({ where: { produto_id: daCida, tipo: 'excluido' } });
        expect(ev?.created_by).toBe(gestoraId);
        // Remover de novo ninguém: histórico do Pix continua consultável (pessoa removida).
        expect((await GrupoPessoaService.pixHistorico(grupoId, gestoraId, cida.id)).length).toBeGreaterThan(0);
    });
});
