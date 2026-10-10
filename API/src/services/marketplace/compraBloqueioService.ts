import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';

/**
 * D56 — bloqueio de COMPRADOR pelo vendedor (pessoa) ou pelo grupo vendedor.
 *
 * Nasce do "Comprovante não confere" com a opção "bloquear este comprador"
 * (CompraService.recusarComprovantePix), que também cancela os pedidos
 * pendentes do par e abre a denúncia de golpe. Daqui em diante o comprador
 * não vê os anúncios desse vendedor (ProdutoVendaService.search), não põe no
 * carrinho (CarrinhoService.setItem) e o checkout recusa (CompraService).
 *
 * Escopo é a relação dos dois: só a moderação tira alguém da plataforma. O
 * vendedor desfaz quando quiser (revogado_em); bloquear de novo cria linha
 * nova — o histórico fica.
 */
export type LadoVendedor = { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null };

export class CompraBloqueioService {
    /** Bloqueio vigente do comprador com este lado vendedor? */
    static async estaBloqueado(compradorId: string, lado: LadoVendedor): Promise<boolean> {
        if (!lado.usuario_vendedor_id && !lado.grupo_vendedor_id) return false;
        const n = await prisma.compraBloqueioComprador.count({
            where: {
                comprador_id: compradorId,
                revogado_em: null,
                ...(lado.grupo_vendedor_id
                    ? { grupo_vendedor_id: lado.grupo_vendedor_id }
                    : { usuario_vendedor_id: lado.usuario_vendedor_id!, grupo_vendedor_id: null }),
            },
        });
        return n > 0;
    }

    /**
     * Quem bloqueou este comprador — para a vitrine esconder os anúncios de
     * uma vez só (um ids-set por lado, sem consulta por produto).
     */
    static async bloqueadoresDe(compradorId: string): Promise<{ vendedores: string[]; grupos: string[] }> {
        const rows = await prisma.compraBloqueioComprador.findMany({
            where: { comprador_id: compradorId, revogado_em: null },
            select: { usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        return {
            vendedores: rows.map((r) => r.usuario_vendedor_id).filter((x): x is string => !!x),
            grupos: rows.map((r) => r.grupo_vendedor_id).filter((x): x is string => !!x),
        };
    }

    /**
     * Cria (ou reaproveita) o bloqueio vigente. Idempotente: bloquear quem já
     * está bloqueado devolve a linha existente. `criadoPor` é quem clicou —
     * numa venda de grupo, o integrante com produtos/gerenciar.
     */
    static async bloquear(args: {
        compradorId: string; lado: LadoVendedor; criadoPor: string; compraId?: string | null; motivo?: string | null;
    }) {
        const { compradorId, lado } = args;
        if (!lado.usuario_vendedor_id && !lado.grupo_vendedor_id) throw new ValidationError('Bloqueio sem vendedor');
        if (lado.usuario_vendedor_id && lado.usuario_vendedor_id === compradorId) throw new ValidationError('Você não pode bloquear a si mesmo');
        const where = lado.grupo_vendedor_id
            ? { comprador_id: compradorId, grupo_vendedor_id: lado.grupo_vendedor_id, revogado_em: null }
            : { comprador_id: compradorId, usuario_vendedor_id: lado.usuario_vendedor_id!, grupo_vendedor_id: null, revogado_em: null };
        const existente = await prisma.compraBloqueioComprador.findFirst({ where, select: { id: true } });
        if (existente) return existente;
        return prisma.compraBloqueioComprador.create({
            data: {
                comprador_id: compradorId,
                usuario_vendedor_id: lado.grupo_vendedor_id ? null : lado.usuario_vendedor_id,
                grupo_vendedor_id: lado.grupo_vendedor_id ?? null,
                criado_por: args.criadoPor,
                compra_id: args.compraId ?? null,
                motivo: args.motivo?.trim() || null,
            },
            select: { id: true },
        });
    }

    /** Pode gerenciar os bloqueios deste lado vendedor? (dono, ou produtos/gerenciar no grupo) */
    private static async podeGerenciar(userId: string, lado: LadoVendedor): Promise<boolean> {
        if (lado.grupo_vendedor_id) return GrupoAuthService.hasGrupoGrant(userId, lado.grupo_vendedor_id, 'produtos', 'gerenciar');
        return lado.usuario_vendedor_id === userId;
    }

    /** Bloqueios vigentes de um lado vendedor, com o perfil do comprador. */
    static async listar(userId: string, grupoId: string | null = null) {
        const lado: LadoVendedor = grupoId ? { usuario_vendedor_id: null, grupo_vendedor_id: grupoId } : { usuario_vendedor_id: userId, grupo_vendedor_id: null };
        if (!(await this.podeGerenciar(userId, lado))) throw new ForbiddenError('Você não gerencia os bloqueios deste grupo');
        const rows = await prisma.compraBloqueioComprador.findMany({
            where: { revogado_em: null, ...(grupoId ? { grupo_vendedor_id: grupoId } : { usuario_vendedor_id: userId, grupo_vendedor_id: null }) },
            orderBy: { created_at: 'desc' },
            select: { id: true, comprador_id: true, criado_por: true, compra_id: true, motivo: true, created_at: true },
        });
        const perfis = await fetchUserProfiles([...new Set(rows.flatMap((r) => [r.comprador_id, r.criado_por]))]);
        return rows.map((r) => ({
            id: r.id,
            comprador: perfis.get(r.comprador_id) ?? { id: r.comprador_id },
            criado_por: perfis.get(r.criado_por) ?? null,
            compra_id: r.compra_id,
            motivo: r.motivo,
            created_at: r.created_at,
        }));
    }

    /** Desfaz um bloqueio vigente (do próprio lado). */
    static async desbloquear(bloqueioId: string, userId: string) {
        const b = await prisma.compraBloqueioComprador.findUnique({
            where: { id: bloqueioId },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, revogado_em: true },
        });
        if (!b) throw new NotFoundError('Bloqueio');
        if (!(await this.podeGerenciar(userId, b))) throw new ForbiddenError('Você não gerencia este bloqueio');
        if (b.revogado_em) return { ok: true };
        await prisma.compraBloqueioComprador.update({ where: { id: b.id }, data: { revogado_em: new Date(), revogado_por: userId } });
        return { ok: true };
    }

    /** Rótulo do lado vendedor para mensagens ao comprador. */
    static async nomeDoLado(lado: LadoVendedor): Promise<string> {
        if (lado.grupo_vendedor_id) return (await fetchGrupoRefs([lado.grupo_vendedor_id])).get(lado.grupo_vendedor_id)?.nome ?? 'o grupo vendedor';
        if (lado.usuario_vendedor_id) {
            const p = (await fetchUserProfiles([lado.usuario_vendedor_id])).get(lado.usuario_vendedor_id);
            return p?.nome ?? p?.username_slug ?? 'o vendedor';
        }
        return 'o vendedor';
    }
}
