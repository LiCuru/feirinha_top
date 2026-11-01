import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { ResourceAuthService } from '../../src/services/auth/resourceAuthService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { AtividadeImagemService } from '../../src/services/atividade/atividadeImagemService';
import { AtividadeComentarioService } from '../../src/services/atividade/atividadeComentarioService';

// 2026-10-31: "Clique para ver a produção" abria a produção de OUTRO grupo com
// os controles de edição para a conta raiz da plataforma (seguranca /
// gerenciar). Gerenciar produção é do grupo dono: criador, perfil/gerenciar e
// quem tem producao/gerenciar aceito. A raiz segue VENDO (moderação), não edita.

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({
        data: { email: `test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
    });
    return u.id;
}

async function cleanupUser(userId: string) {
    await prisma.atividade.deleteMany({ where: { created_by: userId } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: userId } });
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }, { deleted_by: userId }] } });
    await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { OR: [{ usuario_id: userId }, { granted_by: userId }] } });
    const myGrupos = await prisma.grupo.findMany({ where: { created_by: userId }, select: { id: true } });
    for (const g of myGrupos) await prisma.grupoNome.deleteMany({ where: { grupo_id: g.id } });
    await prisma.grupo.deleteMany({ where: { created_by: userId } });
    await prisma.usuario.delete({ where: { id: userId } }).catch(() => {});
}

let criadora: string;
let membroGerencia: string;
let membroSoVe: string;
let raiz: string;
let deFora: string;
let grupoId: string;
let atividadeId: string;

beforeAll(async () => {
    [criadora, membroGerencia, membroSoVe, raiz, deFora] = await Promise.all(
        ['criadora', 'gerencia', 'sove', 'raiz', 'defora'].map(makeUser),
    );
    const g = await GrupoService.create(criadora, { nome: 'Grupo da produção' });
    grupoId = g.id;

    const [producao, seguranca, visualizar, gerenciar] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' } }),
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' } }),
        prisma.acesso.findFirst({ where: { acesso: 'gerenciar' } }),
    ]);
    await GrupoMemberService.grantAccess({ granterId: criadora, grupoId, targetUserId: membroGerencia, funcionalidadeId: producao!.id, acessoId: gerenciar!.id });
    await GrupoMemberService.acceptInvite(membroGerencia, grupoId);
    await GrupoMemberService.grantAccess({ granterId: criadora, grupoId, targetUserId: membroSoVe, funcionalidadeId: producao!.id, acessoId: visualizar!.id });
    await GrupoMemberService.acceptInvite(membroSoVe, grupoId);
    // Raiz da plataforma: grant de usuário, não de grupo.
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: raiz, funcionalidade_id: seguranca!.id, acesso_id: gerenciar!.id, granted_by: criadora } });

    // Produção pública do grupo (como a que o anúncio liga): qualquer um vê.
    const a = await prisma.atividade.create({ data: { tipo: 'producao', grupo_id: grupoId, created_by: criadora, visibility: 'public', descricao: 'Lote de outubro' } });
    atividadeId = a.id;
});

afterAll(async () => {
    for (const id of [membroGerencia, membroSoVe, raiz, deFora, criadora]) await cleanupUser(id);
});

describe('produção do grupo: quem gere e quem só vê', () => {
    it('criadora e membro com producao/gerenciar gerem', async () => {
        expect(await ResourceAuthService.canManage(criadora, 'atividade', atividadeId)).toBe(true);
        expect(await ResourceAuthService.canManage(membroGerencia, 'atividade', atividadeId)).toBe(true);
    });

    it('membro que só visualiza, pessoa de fora e a raiz da plataforma NÃO gerem', async () => {
        expect(await ResourceAuthService.canManage(membroSoVe, 'atividade', atividadeId)).toBe(false);
        expect(await ResourceAuthService.canManage(deFora, 'atividade', atividadeId)).toBe(false);
        expect(await ResourceAuthService.canManage(raiz, 'atividade', atividadeId)).toBe(false);
    });

    it('a raiz continua vendo (moderação), e o detalhe chega com pode_gerenciar false', async () => {
        expect(await ResourceAuthService.canView(raiz, 'atividade', atividadeId)).toBe(true);
        const detalhe = await AtividadeService.getById(atividadeId, raiz);
        expect(detalhe.pode_gerenciar).toBe(false);
        expect(detalhe.is_owner).toBe(false);
    });

    it('a API recusa a edição e a exclusão de quem não gere, inclusive a raiz', async () => {
        for (const quem of [deFora, membroSoVe, raiz]) {
            await expect(AtividadeService.update(atividadeId, quem, { descricao: 'mexido' })).rejects.toThrow(/permissão/);
            await expect(AtividadeService.remove(atividadeId, quem)).rejects.toThrow(/permissão/);
        }
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { descricao: true, deleted: true } });
        expect(a?.descricao).toBe('Lote de outubro');
        expect(a?.deleted).toBe(false);
    });

    it('quem gere edita de verdade', async () => {
        const r = await AtividadeService.update(atividadeId, membroGerencia, { descricao: 'Lote de outubro, revisado' });
        expect(r.descricao).toBe('Lote de outubro, revisado');
        expect(r.pode_gerenciar).toBe(true);
    });
});

// 2026-10-31: o `@` de quem postou cada foto/anotação é reconhecimento e
// responsabilidade DENTRO do grupo. Para quem é de fora (visitante deslogado,
// outra conta numa produção pública), o autor de tudo é o grupo — nome e
// logo — para o `@` de um membro não vazar pela produção do grupo.
describe('produção do grupo: autoria conforme quem vê', () => {
    let comentarioId: string;
    beforeAll(async () => {
        await prisma.grupo.update({ where: { id: grupoId }, data: { username_slug: `grupo-prod-${Date.now()}` } });
        const img = await prisma.imagem.create({ data: { imagem_url: `foto-${Date.now()}`, uploaded_by: membroGerencia }, select: { id: true } });
        await prisma.atividadeImagem.create({ data: { atividade_id: atividadeId, imagem_id: img.id, created_by: membroGerencia } });
        const c = await AtividadeComentarioService.add(membroGerencia, atividadeId, 'regamos de manhã');
        comentarioId = c.id;
        // Privada e de volta a pública pela gestora: é a linha "quem definiu".
        await AtividadeService.setVisibility(atividadeId, membroGerencia, 'private');
        await AtividadeService.setVisibility(atividadeId, membroGerencia, 'public');
    });

    it('de dentro (membro que só vê, criadora, raiz) vê a pessoa em cada chip', async () => {
        for (const quem of [membroSoVe, criadora, raiz]) {
            const d = await AtividadeService.getById(atividadeId, quem);
            expect(d.creator).toMatchObject({ id: criadora });
            expect((d.creator as any).grupo).toBeUndefined();
            expect(d.visibility_creator).toMatchObject({ id: membroGerencia });
            const imgs = await AtividadeImagemService.list(quem, atividadeId);
            expect(imgs[0]!.creator).toMatchObject({ id: membroGerencia });
            const cs = await AtividadeComentarioService.list(quem, atividadeId);
            expect(cs.find((c) => c.id === comentarioId)!.creator).toMatchObject({ id: membroGerencia });
        }
    });

    it('de fora (visitante deslogado e outra conta) vê o GRUPO como autor e nada de visibilidade', async () => {
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { username_slug: true } });
        for (const quem of [null, deFora]) {
            const d = await AtividadeService.getById(atividadeId, quem);
            expect(d.creator).toMatchObject({ id: grupoId, username_slug: g!.username_slug, nome: 'Grupo da produção', grupo: true });
            expect(d.visibility_creator).toBeNull();
            const imgs = await AtividadeImagemService.list(quem, atividadeId);
            expect(imgs[0]!.creator).toMatchObject({ id: grupoId, grupo: true });
            const cs = await AtividadeComentarioService.list(quem, atividadeId);
            expect(cs.find((c) => c.id === comentarioId)!.creator).toMatchObject({ id: grupoId, grupo: true });
            // O id de nenhuma pessoa aparece na resposta (há rota pública por id).
            const json = JSON.stringify([d, imgs, cs]);
            expect(json).not.toContain(membroGerencia);
            expect(json).not.toContain(criadora);
            expect(d.created_by).toBeNull();
        }
    });

    it('produção pessoal pública: a autora continua sendo a dona para quem é de fora', async () => {
        const a = await prisma.atividade.create({ data: { tipo: 'producao', created_by: deFora, visibility: 'public', descricao: 'Horta de casa' } });
        const d = await AtividadeService.getById(a.id, null);
        expect(d.creator).toMatchObject({ id: deFora });
        expect((d.creator as any).grupo).toBeUndefined();
    });
});
