import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';

/**
 * A lista "meus grupos" (GrupoService.listMine) resolve as permissões de cada
 * grupo em lote, a partir de uma consulta só. Este conjunto prova que o lote
 * diz EXATAMENTE o mesmo que perguntar uma a uma ao GrupoAuthService
 * (`hasGrupoGrant` / `canManage`), para cada tipo de pessoa: quem criou, quem
 * tem só um nível, quem tem um nível que implica outro, e quem tem convite
 * ainda não aceito.
 */
const EMAIL = (l: string) => `test-listmine-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const makeUser = async (label: string) => (await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true } })).id;

async function ids(funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    return { funcionalidadeId: f!.id, acessoId: a!.id };
}
async function grant(granterId: string, grupoId: string, targetUserId: string, funcionalidade: string, acesso: string, aceitar = true) {
    const created = await GrupoMemberService.grantAccess({ granterId, grupoId, targetUserId, ...(await ids(funcionalidade, acesso)) });
    if (created.pending && aceitar) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}

describe('GrupoService.listMine — permissões em lote iguais às perguntadas uma a uma', () => {
    const usuarios: Record<string, string> = {};
    let grupoId: string;

    beforeAll(async () => {
        for (const l of ['criadora', 'compradora', 'soVeCompras', 'aprovadora', 'financeira', 'produtora', 'gestoraPerfil', 'convidada']) {
            usuarios[l] = await makeUser(l);
        }
        grupoId = (await GrupoService.create(usuarios.criadora, { nome: 'Grupo das Permissões', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        const c = usuarios.criadora;
        await grant(c, grupoId, usuarios.compradora, 'compras', 'gerenciar');
        await grant(c, grupoId, usuarios.soVeCompras, 'compras', 'visualizar');
        // `aprovar` implica ver, mas NÃO implica gerenciar.
        await grant(c, grupoId, usuarios.aprovadora, 'produtos', 'aprovar');
        await grant(c, grupoId, usuarios.financeira, 'financeiro', 'visualizar');
        await grant(c, grupoId, usuarios.produtora, 'producao', 'gerenciar');
        await grant(c, grupoId, usuarios.produtora, 'produtos', 'gerenciar');
        await grant(c, grupoId, usuarios.gestoraPerfil, 'perfil', 'gerenciar');
        // Convite ainda não aceito: o grupo nem aparece na lista dela.
        await grant(c, grupoId, usuarios.convidada, 'compras', 'gerenciar', false);
    });

    afterAll(async () => {
        await prisma.grupo.deleteMany({ where: { id: grupoId } });
        await prisma.usuario.deleteMany({ where: { id: { in: Object.values(usuarios) } } });
    });

    it('quando a pessoa tem convite pendente, então o grupo não aparece na lista dela', async () => {
        expect((await GrupoService.listMine(usuarios.convidada)).some((g) => g.id === grupoId)).toBe(false);
    });

    it.each(['criadora', 'compradora', 'soVeCompras', 'aprovadora', 'financeira', 'produtora', 'gestoraPerfil'])(
        'quando %s abre "meus grupos", então cada permissão do lote é igual à do GrupoAuthService',
        async (quem) => {
            const u = usuarios[quem];
            const g = (await GrupoService.listMine(u)).find((x) => x.id === grupoId);
            expect(g).toBeDefined();
            const tem = (f: string, a: 'visualizar' | 'gerenciar') => GrupoAuthService.hasGrupoGrant(u, grupoId, f, a);
            const nivel = async (f: string) => ((await tem(f, 'gerenciar')) ? 'gerenciar' : (await tem(f, 'visualizar')) ? 'visualizar' : null);
            const podeGerir = await GrupoAuthService.canManage(u, grupoId);

            expect(g!.compras_acesso).toBe(await nivel('compras'));
            expect(g!.producao_acesso).toBe(await nivel('producao'));
            expect(g!.produtos_acesso).toBe((await tem('produtos', 'gerenciar')) ? 'gerenciar' : null);
            expect(g!.perfil_gerenciar).toBe(podeGerir);
            // CNPJ e Pix do grupo: só quem gere o perfil ou enxerga o financeiro.
            const veFinanceiro = podeGerir || (await tem('financeiro', 'visualizar'));
            await prisma.grupo.update({ where: { id: grupoId }, data: { pix_key: 'grupo@pix.test', pix_key_type: 'email' } });
            const de_novo = (await GrupoService.listMine(u)).find((x) => x.id === grupoId)!;
            expect(de_novo.pix_key).toBe(veFinanceiro ? 'grupo@pix.test' : null);
        },
    );

    it('os casos que distinguem os níveis saem como esperado (não é só "igual ao outro")', async () => {
        const de = async (quem: string) => (await GrupoService.listMine(usuarios[quem])).find((x) => x.id === grupoId)!;
        expect((await de('compradora')).compras_acesso).toBe('gerenciar');
        expect((await de('soVeCompras')).compras_acesso).toBe('visualizar');
        expect((await de('aprovadora')).produtos_acesso).toBeNull();
        expect((await de('aprovadora')).compras_acesso).toBeNull();
        expect((await de('financeira')).perfil_gerenciar).toBe(false);
        expect((await de('produtora')).producao_acesso).toBe('gerenciar');
        expect((await de('gestoraPerfil')).compras_acesso).toBe('gerenciar');
        expect((await de('criadora')).perfil_gerenciar).toBe(true);
    });
});
