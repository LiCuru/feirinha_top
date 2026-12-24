import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { SocialGraphService } from '../social/socialGraphService';
import { GrupoAuthService } from '../grupo/grupoAuthService';

/**
 * Generic authorization for the owner-visibility resources (atividade —
 * produção — e produto artesanal). They share the same
 * authorization shape — a `created_by` owner, a `visibility` tier
 * (private / public) and an active-denúncia flag — so the policy
 * lives here once instead of being copy-pasted into four near-identical
 * per-entity auth services.
 *
 *   canManage:  owner, or a member of the owning grupo with `producao /
 *               gerenciar` — gates edits, deletes, and private data such as
 *               gastos. The platform root admin does NOT pass here
 *               (2026-10-31): administering the platform is not a licence to
 *               edit other people's production records. Root still VIEWS
 *               (moderation needs to see what was reported).
 *   canView:    visibility-aware (LGPD-aligned, privacy by default):
 *                 - private → owner only (grupo da lente e admin inclusos)
 *                 - public  → anyone (except blocked), visitante deslogado incluso
 *               Denounced content and blocked relationships hide it from non-owners.
 *
 * Each resource contributes only a tiny adapter (how to read its row + its
 * Portuguese labels); the decision logic is shared. `tipo` is an allow-listed
 * key, so user input never selects a Prisma model directly.
 */

export type ResourceTipo = 'atividade' | 'produto_artesanal';
type Visibility = 'private' | 'public';

interface AuthRow {
    created_by: string;
    visibility: Visibility;
    denouncedCount: number;
    /** Grupo the record belongs to (lens): members with the grupo's `plantas`
     *  grant co-manage/co-view it regardless of who created it. */
    grupo_id: string | null;
    /** Soft-deleted. Dona, grupo e admin ainda enxergam (lixeira/restaurar);
     *  para todos os outros o registro não existe mais. */
    deleted: boolean;
}

// Same select for every resource — they all carry these columns.
const AUTH_SELECT = {
    created_by: true,
    visibility: true,
    grupo_id: true,
    deleted_at: true,
    denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
} as const;

type RawAuthRow = { created_by: string; visibility: string; grupo_id: string | null; deleted_at: Date | null; denuncias: { id: string }[] } | null;
const toAuthRow = (r: RawAuthRow): AuthRow | null =>
    r ? { created_by: r.created_by, visibility: r.visibility as Visibility, grupo_id: r.grupo_id, deleted: r.deleted_at !== null, denouncedCount: r.denuncias.length } : null;

interface ResourceAdapter {
    label: string;          // for NotFoundError + the gendered error strings below
    manageError: string;
    viewError: string;
    fetch: (id: string) => Promise<AuthRow | null>;
}

const RESOURCES: Record<ResourceTipo, ResourceAdapter> = {
    atividade: {
        label: 'Atividade',
        manageError: 'Você não tem permissão para gerenciar esta atividade',
        viewError: 'Você não tem acesso a esta atividade',
        fetch: (id) => prisma.atividade.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    // Produtos artesanais have no denúncia relation, so we synthesise an AuthRow
    // with denouncedCount 0 (they are never denounce-able for now). grupo_id is
    // real since 2026-09-01: produtos do grupo são co-geridos pelos membros.
    produto_artesanal: {
        label: 'Produto artesanal',
        manageError: 'Você não tem permissão para gerenciar este produto artesanal',
        viewError: 'Você não tem acesso a este produto artesanal',
        fetch: (id) =>
            prisma.produtoArtesanal
                .findUnique({ where: { id }, select: { created_by: true, visibility: true, grupo_id: true, deleted_at: true } })
                .then((r) =>
                    r ? { created_by: r.created_by, visibility: r.visibility as Visibility, grupo_id: r.grupo_id, deleted: r.deleted_at !== null, denouncedCount: 0 } : null,
                ),
    },
};

export class ResourceAuthService {
    /** Root admins (the `seguranca / gerenciar` grant) can VIEW anything (moderation); managing is not theirs. */
    private static async isRootAdmin(usuarioId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true },
        });
        return grant !== null;
    }

    /**
     * "Fui eu que criei" só vale enquanto a pessoa ainda faz parte (A01-4,
     * revisão de 2026-12-21). Registro pessoal: é dela, sempre. Registro de
     * GRUPO: quem saiu (ou teve o acesso revogado) não continua editando,
     * apagando nem lendo a produção do grupo por ter sido a autora.
     */
    private static async autoraQueAindaFazParte(userId: string, row: AuthRow): Promise<boolean> {
        if (row.created_by !== userId) return false;
        if (!row.grupo_id) return true;
        return GrupoAuthService.isMembro(userId, row.grupo_id);
    }

    private static async canManageRow(userId: string, row: AuthRow): Promise<boolean> {
        if (await this.autoraQueAindaFazParte(userId, row)) return true;
        // Lens: records attached to a grupo are managed COLLECTIVELY — any
        // member with the grupo's `producao / gerenciar` grant (or a grupo
        // manager/creator) co-manages them regardless of who created them.
        // `semRaiz`: the platform root admin used to pass here (and via the
        // grupo canManage shortcut); since 2026-10-31 it does not — the
        // "Clique para ver a produção" card of another grupo opened with
        // edit controls for the root account, which is a permission hole.
        if (row.grupo_id) return GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'gerenciar', { semRaiz: true });
        return false;
    }

    /**
     * `userId: null` = visitante deslogado (vitrine pública). Para ele só o
     * degrau public abre — sem dono, sem admin, sem grupo — e conteúdo
     * denunciado continua escondido. É o que permite os links de proveniência
     * (atividade) dos anúncios, promovidos a public ao vincular, abrirem na
     * área deslogada.
     */
    private static async canViewRow(userId: string | null, row: AuthRow): Promise<boolean> {
        // Dona, raiz e membro com `producao / visualizar`: vêem por direito.
        if (await this.isInsiderRow(userId, row)) return true;
        // Apagado enquanto era público: para quem não é dona/grupo/admin, sumiu.
        // (Sem isto o link público — inclusive deslogado — seguia servindo o
        // registro que a dona excluiu.)
        if (row.deleted) return false;
        if (row.denouncedCount > 0) return false; // denounced — hidden from non-owners
        if (userId && await SocialGraphService.isBlocked(userId, row.created_by)) return false;
        return row.visibility === 'public'; // private → só as portas acima
    }

    /**
     * "De dentro de casa" (2026-10-31): dona, raiz da plataforma (moderação)
     * ou membro do grupo dono com `producao / visualizar`. É a porta de quem
     * vê o registro por DIREITO, não por ele ser público. Serve para decidir
     * o que o detalhe mostra de autoria: quem é de dentro vê o `@` de quem
     * postou cada foto e anotação; quem é de fora (visitante, outra conta num
     * registro público) vê o grupo como autor de tudo — o `@` de um membro
     * não vaza pela produção do grupo, mesmo com o perfil dele privado.
     */
    private static async isInsiderRow(userId: string | null, row: AuthRow): Promise<boolean> {
        if (!userId) return false;
        if (await this.autoraQueAindaFazParte(userId, row)) return true;
        if (await this.isRootAdmin(userId)) return true;
        if (row.grupo_id && await GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'visualizar')) return true;
        return false;
    }

    static async isInsider(userId: string | null, tipo: ResourceTipo, id: string): Promise<boolean> {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row) return false;
        return this.isInsiderRow(userId, row);
    }

    static async canManage(userId: string, tipo: ResourceTipo, id: string): Promise<boolean> {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row) return false;
        return this.canManageRow(userId, row);
    }

    static async canView(userId: string | null, tipo: ResourceTipo, id: string): Promise<boolean> {
        const row = await RESOURCES[tipo].fetch(id);
        if (!row) return false;
        return this.canViewRow(userId, row);
    }

    static async assertCanManage(userId: string, tipo: ResourceTipo, id: string): Promise<void> {
        const res = RESOURCES[tipo];
        const row = await res.fetch(id);
        if (!row) throw new NotFoundError(res.label);
        if (!(await this.canManageRow(userId, row))) throw new ForbiddenError(res.manageError);
    }

    static async assertCanView(userId: string | null, tipo: ResourceTipo, id: string): Promise<void> {
        const res = RESOURCES[tipo];
        const row = await res.fetch(id);
        if (!row) throw new NotFoundError(res.label);
        if (!(await this.canViewRow(userId, row))) throw new ForbiddenError(res.viewError);
    }
}
