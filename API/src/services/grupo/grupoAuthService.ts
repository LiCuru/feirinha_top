import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { ehGrupoPlataforma } from './plataforma';

/**
 * Authorization helper for grupo operations.
 *
 * A user "can manage" a grupo (edit its profile, grant access to others) when
 * one of these is true:
 *  - they are the creator (grupo.created_by === userId)
 *  - they hold a system-level `seguranca / gerenciar` grant (root admin)
 *  - they hold a grupo-level `perfil / gerenciar` grant for this grupo
 *
 * "Can view" is broader: any non-deleted active grupo-level grant on the grupo
 * is enough (i.e. the user is a member), in addition to the manage cases above.
 */
export class GrupoAuthService {
    /** Resolve a funcionalidade+acesso name pair to their row ids. */
    static async resolvePair(
        funcionalidade: string,
        acesso: string,
    ): Promise<{ funcionalidadeId: string; acessoId: string } | null> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
        ]);
        if (!f || !a) return null;
        return { funcionalidadeId: f.id, acessoId: a.id };
    }

    static async isRootAdmin(usuarioId: string): Promise<boolean> {
        const ids = await this.resolvePair('seguranca', 'gerenciar');
        if (!ids) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: {
                usuario_id: usuarioId,
                funcionalidade_id: ids.funcionalidadeId,
                acesso_id: ids.acessoId,
                deleted_at: null,
            },
            select: { id: true },
        });
        return grant !== null;
    }

    /** True when the user holds an active `perfil / gerenciar` grant on the grupo. */
    private static async hasPerfilManageGrant(usuarioId: string, grupoId: string): Promise<boolean> {
        const ids = await this.resolvePair('perfil', 'gerenciar');
        if (!ids) return false;
        const grant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: {
                grupo_id: grupoId,
                usuario_id: usuarioId,
                funcionalidade_id: ids.funcionalidadeId,
                acesso_id: ids.acessoId,
                deleted_at: null,
                // Pending invitations (accepted_at NULL) confer nothing yet.
                accepted_at: { not: null },
            },
            select: { id: true },
        });
        return grant !== null;
    }

    static async canManage(usuarioId: string, grupoId: string): Promise<boolean> {
        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { created_by: true },
        });
        if (!grupo) return false;
        if (grupo.created_by === usuarioId) return true;
        if (await this.isRootAdmin(usuarioId)) return true;
        return this.hasPerfilManageGrant(usuarioId, grupoId);
    }

    /** Quem administra o grupo por dentro: criador ou `perfil / gerenciar`
     *  aceito. Sem o atalho da conta raiz da plataforma. */
    static async canManageSemRaiz(usuarioId: string, grupoId: string): Promise<boolean> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) return false;
        if (grupo.created_by === usuarioId) return true;
        return this.hasPerfilManageGrant(usuarioId, grupoId);
    }

    /**
     * Membro do grupo = criador ou alguém com QUALQUER grant ativo e aceito.
     * (Sem root admin: é pertencimento, não poder.) Usado pela regra de
     * auto-compra do checkout em nome do grupo.
     */
    static async isMembro(usuarioId: string, grupoId: string): Promise<boolean> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) return false;
        if (grupo.created_by === usuarioId) return true;
        const anyGrant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null, accepted_at: { not: null } },
            select: { id: true },
        });
        return anyGrant !== null;
    }

    /**
     * Prestação de contas (D79, 2026-11-01): as finanças do grupo da
     * PLATAFORMA (`GRUPO_PLATAFORMA_ID`) são abertas a qualquer pessoa
     * logada — sem ser membro, sem linha de acesso, sem identidade aprovada.
     * É um nível próprio, "consultar", mais estreito que `financeiro /
     * visualizar`: só o resumo de Finanças, mascarado
     * (GastoService.mascararParaConsulta). Pix, repasses, pessoas, horas,
     * comprovantes e "de quem é" continuam atrás do grant de verdade. Nenhum
     * outro grupo tem essa porta.
     */
    static ehConsultaPublica(grupoId: string): boolean {
        return ehGrupoPlataforma(grupoId);
    }

    static async canView(usuarioId: string, grupoId: string): Promise<boolean> {
        if (await this.canManage(usuarioId, grupoId)) return true;
        const anyGrant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            // accepted_at NULL = pending invitation — no access until accepted.
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null, accepted_at: { not: null } },
            select: { id: true },
        });
        return anyGrant !== null;
    }

    /**
     * True when the user holds an active, accepted grupo-level grant for the
     * given funcionalidade at (at least) the given access level. Implications:
     * `gerenciar` and `aprovar` both satisfy a `visualizar` requirement (an
     * approver must see the shelf/queue to do their job), but `aprovar` stays
     * a distinct responsibility (separation of duties): only an explicit
     * `aprovar` grant satisfies it — `gerenciar` does not. `entregar` (the
     * delivery hand-off on the `entrega_*` funcionalidades) is satisfied by
     * `gerenciar` — whoever manages a delivery surface can also perform it.
     * Creator, root admin and perfil/gerenciar holders pass regardless
     * (canManage cases).
     */
    /**
     * Quais níveis gravados satisfazem o nível PEDIDO (a tabela de implicações
     * descrita acima). Um lugar só: `hasGrupoGrant` e quem resolve permissões
     * em lote (GrupoService.listarDoUsuario) usam a mesma regra.
     */
    static acessosQueSatisfazem(acesso: 'visualizar' | 'gerenciar' | 'aprovar' | 'entregar'): string[] {
        return acesso === 'visualizar'
            ? ['visualizar', 'gerenciar', 'aprovar', 'entregar']
            : acesso === 'entregar'
                ? ['entregar', 'gerenciar']
                : [acesso];
    }

    static async hasGrupoGrant(
        usuarioId: string,
        grupoId: string,
        funcionalidade: string,
        acesso: 'visualizar' | 'gerenciar' | 'aprovar' | 'entregar',
        opts: { semRaiz?: boolean } = {},
    ): Promise<boolean> {
        // `semRaiz` (2026-10-31): a conta raiz da plataforma (`seguranca /
        // gerenciar`) NÃO passa — só criador, perfil/gerenciar e o grant
        // pedido. É o degrau dos registros de produção: quem não é do grupo
        // não edita a produção dele, nem sendo quem administra a plataforma.
        if (opts.semRaiz) {
            if (await this.canManageSemRaiz(usuarioId, grupoId)) return true;
        } else if (await this.canManage(usuarioId, grupoId)) return true;
        const f = await prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } });
        if (!f) return false;
        const acessos = this.acessosQueSatisfazem(acesso);
        const grant = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: {
                grupo_id: grupoId,
                usuario_id: usuarioId,
                funcionalidade_id: f.id,
                acesso: { acesso: { in: acessos } },
                deleted_at: null,
                accepted_at: { not: null },
            },
            select: { id: true },
        });
        return grant !== null;
    }

    /**
     * Quem ADMINISTRA o grupo hoje (2026-10-22): o criador, se a conta dele
     * ainda existe, e quem tem `perfil / gerenciar` aceito, com conta viva.
     * Ordem: criador primeiro, depois do acesso mais antigo ao mais novo — é a
     * ordem da sucessão. Conta apagada ou banida não conta: um grupo cujo
     * criador morreu não pode continuar "com gestora" só no papel.
     */
    static async gestores(grupoId: string, db: Prisma.TransactionClient = prisma): Promise<string[]> {
        const grupo = await db.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) return [];
        const ids: string[] = [];
        if (grupo.created_by) {
            const criador = await db.usuario.findUnique({ where: { id: grupo.created_by }, select: { deleted: true, banned: true } });
            if (criador && !criador.deleted && !criador.banned) ids.push(grupo.created_by);
        }
        const rows = await db.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: {
                grupo_id: grupoId, deleted_at: null, accepted_at: { not: null },
                funcionalidade: { funcionalidade: 'perfil' }, acesso: { acesso: 'gerenciar' },
                usuario: { deleted: false, banned: false },
            },
            orderBy: { accepted_at: 'asc' },
            select: { usuario_id: true },
        });
        for (const r of rows) if (!ids.includes(r.usuario_id)) ids.push(r.usuario_id);
        return ids;
    }

    /**
     * Everyone who would pass `hasGrupoGrant(…, funcionalidade, acesso)` on the
     * grupo — creator, `perfil / gerenciar` holders and explicit holders of the
     * pair (with the same implication rules). For fan-out notifications ("um
     * anúncio entrou na fila"): the people who can act, nobody else.
     */
    static async usuariosComGrant(
        grupoId: string,
        funcionalidade: string,
        acesso: 'visualizar' | 'gerenciar' | 'aprovar' | 'entregar',
    ): Promise<string[]> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!grupo) return [];
        const ids = new Set<string>();
        if (grupo.created_by) ids.add(grupo.created_by);
        const acessos = acesso === 'visualizar'
            ? ['visualizar', 'gerenciar', 'aprovar', 'entregar']
            : acesso === 'entregar'
                ? ['entregar', 'gerenciar']
                : [acesso];
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: {
                grupo_id: grupoId,
                deleted_at: null,
                accepted_at: { not: null },
                OR: [
                    { funcionalidade: { funcionalidade: 'perfil' }, acesso: { acesso: 'gerenciar' } },
                    { funcionalidade: { funcionalidade }, acesso: { acesso: { in: acessos } } },
                ],
            },
            select: { usuario_id: true },
        });
        for (const r of rows) ids.add(r.usuario_id);
        return [...ids];
    }

    static async assertCanManage(usuarioId: string, grupoId: string): Promise<void> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await this.canManage(usuarioId, grupoId))) {
            throw new ForbiddenError('Você não tem permissão para gerenciar este grupo');
        }
    }

    static async assertCanView(usuarioId: string, grupoId: string): Promise<void> {
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await this.canView(usuarioId, grupoId))) {
            throw new ForbiddenError('Você não tem acesso a este grupo');
        }
    }
}
