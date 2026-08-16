import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError } from '../../middleware/errorHandler';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { SocialGraphService } from '../social/socialGraphService';
import { GrupoAuthService } from '../grupo/grupoAuthService';

/**
 * Generic authorization for the owner-visibility resources (plantio, colheita,
 * processamento, planta_ou_semente). These four entities share the same
 * authorization shape — a `created_by` owner, a `visibility` tier
 * (private / public / super_public) and an active-denúncia flag — so the policy
 * lives here once instead of being copy-pasted into four near-identical
 * per-entity auth services.
 *
 *   canManage:  owner (or root admin) only — gates edits, deletes, and private
 *               data such as gastos.
 *   canView:    visibility-aware (LGPD-aligned, privacy by default):
 *                 - private      → owner only
 *                 - public       → owner + mutual friends
 *                 - super_public → anyone (except blocked)
 *               Denounced content and blocked relationships hide it from non-owners.
 *
 * Each resource contributes only a tiny adapter (how to read its row + its
 * Portuguese labels); the decision logic is shared. `tipo` is an allow-listed
 * key, so user input never selects a Prisma model directly.
 */

export type ResourceTipo = 'plantio' | 'colheita' | 'processamento' | 'planta' | 'produto_artesanal';
type Visibility = 'private' | 'public' | 'super_public';

interface AuthRow {
    created_by: string;
    visibility: Visibility;
    denouncedCount: number;
    /** Grupo the record belongs to (lens): members with the grupo's `plantas`
     *  grant co-manage/co-view it regardless of who created it. */
    grupo_id: string | null;
}

// Same select for every resource — they all carry these columns.
const AUTH_SELECT = {
    created_by: true,
    visibility: true,
    grupo_id: true,
    denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
} as const;

type RawAuthRow = { created_by: string; visibility: string; grupo_id: string | null; denuncias: { id: string }[] } | null;
const toAuthRow = (r: RawAuthRow): AuthRow | null =>
    r ? { created_by: r.created_by, visibility: r.visibility as Visibility, grupo_id: r.grupo_id, denouncedCount: r.denuncias.length } : null;

interface ResourceAdapter {
    label: string;          // for NotFoundError + the gendered error strings below
    manageError: string;
    viewError: string;
    fetch: (id: string) => Promise<AuthRow | null>;
}

const RESOURCES: Record<ResourceTipo, ResourceAdapter> = {
    plantio: {
        label: 'Plantio',
        manageError: 'Você não tem permissão para gerenciar este plantio',
        viewError: 'Você não tem acesso a este plantio',
        fetch: (id) => prisma.plantio.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    colheita: {
        label: 'Colheita',
        manageError: 'Você não tem permissão para gerenciar esta colheita',
        viewError: 'Você não tem acesso a esta colheita',
        fetch: (id) => prisma.colheita.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    processamento: {
        label: 'Processamento',
        manageError: 'Você não tem permissão para gerenciar este processamento',
        viewError: 'Você não tem acesso a este processamento',
        fetch: (id) => prisma.processamento.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    planta: {
        label: 'Planta',
        manageError: 'Você não tem permissão para gerenciar esta planta',
        viewError: 'Você não tem acesso a esta planta',
        fetch: (id) => prisma.plantaOuSemente.findUnique({ where: { id }, select: AUTH_SELECT }).then(toAuthRow),
    },
    // Produtos artesanais have no denúncia relation, so we synthesise an AuthRow
    // with denouncedCount 0 (they are never denounce-able for now).
    produto_artesanal: {
        label: 'Produto artesanal',
        manageError: 'Você não tem permissão para gerenciar este produto artesanal',
        viewError: 'Você não tem acesso a este produto artesanal',
        fetch: (id) =>
            prisma.produtoArtesanal
                .findUnique({ where: { id }, select: { created_by: true, visibility: true } })
                .then((r) =>
                    r ? { created_by: r.created_by, visibility: r.visibility as Visibility, grupo_id: null, denouncedCount: 0 } : null,
                ),
    },
};

export class ResourceAuthService {
    /** Root admins (the `seguranca / gerenciar` grant) can manage/view anything. */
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

    private static async canManageRow(userId: string, row: AuthRow): Promise<boolean> {
        if (row.created_by === userId) return true;
        if (await this.isRootAdmin(userId)) return true;
        // Lens: records attached to a grupo are managed COLLECTIVELY — any
        // member with the grupo's `plantas / gerenciar` grant (or a grupo
        // manager/creator) co-manages them regardless of who created them.
        if (row.grupo_id) return GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'gerenciar');
        return false;
    }

    /**
     * `userId: null` = visitante deslogado (vitrine pública). Para ele só o
     * degrau super_public abre — sem dono, sem admin, sem grupo, sem amizade —
     * e conteúdo denunciado continua escondido. É o que permite os links de
     * proveniência (plantio/colheita/processamento) dos anúncios, promovidos a
     * super_public ao vincular, abrirem na área deslogada.
     */
    private static async canViewRow(userId: string | null, row: AuthRow): Promise<boolean> {
        if (userId) {
            if (row.created_by === userId) return true;
            if (await this.isRootAdmin(userId)) return true;
            // Lens: grupo members with the `plantas` grant see the grupo's records.
            if (row.grupo_id && await GrupoAuthService.hasGrupoGrant(userId, row.grupo_id, 'producao', 'visualizar')) return true;
        }
        if (row.denouncedCount > 0) return false; // denounced — hidden from non-owners
        if (userId && await SocialGraphService.isBlocked(userId, row.created_by)) return false;
        if (row.visibility === 'super_public') return true;
        if (row.visibility === 'public') return userId ? SocialGraphService.isFriend(userId, row.created_by) : false;
        return false; // private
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
