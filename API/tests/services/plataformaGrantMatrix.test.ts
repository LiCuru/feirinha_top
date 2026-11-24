import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import AccessGrantService, {
    assertGrantableNaPlataforma, ForaDoEscopoError, PLATAFORMA_FUNCIONALIDADES,
} from '../../src/services/security/accessGrantService';

/**
 * Escopo das permissões de plataforma (painel de segurança): só administração
 * do site, só os níveis que alguma rota checa. Permissão de GRUPO vai pelo
 * quadro de membros — nunca por aqui. As tabelas `funcionalidade`/`acesso`
 * seguem catálogos únicos; a matriz de cada lado é a régua.
 */
describe('Matriz de concessão da plataforma', () => {
    it('lista só administração do site', () => {
        expect([...PLATAFORMA_FUNCIONALIDADES].sort()).toEqual(['compliance', 'mensalidades', 'moderacao', 'seguranca']);
    });

    it('aceita os pares que as rotas usam', () => {
        expect(() => assertGrantableNaPlataforma('moderacao', 'gerenciar')).not.toThrow();
        expect(() => assertGrantableNaPlataforma('mensalidades', 'gerenciar')).not.toThrow();
        expect(() => assertGrantableNaPlataforma('seguranca', 'visualizar')).not.toThrow();
        expect(() => assertGrantableNaPlataforma('seguranca', 'gerenciar')).not.toThrow();
        // Funcionalidade fora do catálogo conhecido (as test-func-* das suítes) passa.
        expect(() => assertGrantableNaPlataforma('test-func-123', 'qualquer')).not.toThrow();
    });

    it('recusa funcionalidade de grupo e nível que não existe na plataforma', () => {
        for (const f of ['producao', 'produtos', 'financeiro', 'pessoas', 'perfil', 'compras', 'entrega_local']) {
            expect(() => assertGrantableNaPlataforma(f, 'gerenciar')).toThrow(ForaDoEscopoError);
            expect(() => assertGrantableNaPlataforma(f, 'gerenciar')).toThrow(/permissão de GRUPO/);
        }
        expect(() => assertGrantableNaPlataforma('moderacao', 'entregar')).toThrow(/níveis possíveis são: gerenciar/);
        expect(() => assertGrantableNaPlataforma('moderacao', 'aprovar')).toThrow(ForaDoEscopoError);
        expect(() => assertGrantableNaPlataforma('mensalidades', 'visualizar')).toThrow(/níveis possíveis são: gerenciar/);
        expect(() => assertGrantableNaPlataforma('seguranca', 'entregar')).toThrow(ForaDoEscopoError);
    });

    describe('grantUserAccess aplica a régua antes de qualquer outra checagem', () => {
        let rootId: string; let alvoId: string;
        beforeAll(async () => {
            const ts = Date.now();
            rootId = (await prisma.usuario.create({ data: { email: `test-pgm-root-${ts}@example.com`, email_validado: true } })).id;
            alvoId = (await prisma.usuario.create({ data: { email: `test-pgm-alvo-${ts}@example.com`, email_validado: true } })).id;
            const [seg, ger] = await Promise.all([
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' } }),
                prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
            ]);
            await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: rootId, funcionalidade_id: seg!.id, acesso_id: ger!.id, granted_by: rootId } });
        });
        afterAll(async () => {
            await prisma.usuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: { in: [rootId, alvoId] } } });
            await prisma.usuario.deleteMany({ where: { id: { in: [rootId, alvoId] } } });
        });

        it('root não consegue conceder "producao / gerenciar" nem "moderacao / entregar" pela plataforma', async () => {
            const [producao, moderacao, gerenciar, entregar] = await Promise.all([
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'producao' } }),
                prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' } }),
                prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
                prisma.acesso.findUnique({ where: { acesso: 'entregar' } }),
            ]);
            await expect(AccessGrantService.grantUserAccess({ granterId: rootId, targetUserId: alvoId, funcionalidadeId: producao!.id, acessoId: gerenciar!.id }))
                .rejects.toThrow(ForaDoEscopoError);
            await expect(AccessGrantService.grantUserAccess({ granterId: rootId, targetUserId: alvoId, funcionalidadeId: moderacao!.id, acessoId: entregar!.id }))
                .rejects.toThrow(ForaDoEscopoError);
            // O par válido continua funcionando.
            const g = await AccessGrantService.grantUserAccess({ granterId: rootId, targetUserId: alvoId, funcionalidadeId: moderacao!.id, acessoId: gerenciar!.id });
            expect(g.usuario_id).toBe(alvoId);
            expect(await prisma.usuarioFuncionalidadeAcesso.count({ where: { usuario_id: alvoId, deleted_at: null } })).toBe(1);
        });
    });
});
