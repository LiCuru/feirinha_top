import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { AdminActionLogService } from '../security/adminActionLogService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { SecureSessionService } from '../auth/sessionServiceSecure';
import { recusarSeAlvoForOperador } from '../security/protecaoDeOperador';

/**
 * Suspensão de usuário pela moderação (denúncia procedente, golpe, abuso).
 *
 * Reaproveita `usuario.banned` — que `sessionServiceSecure` já consulta:
 * banned=TRUE invalida toda sessão e bloqueia login. O que faltava era o
 * caminho de moderação (quem, quando, por quê) e a volta. Cada ida e volta
 * fica em `admin_action_log` com o motivo; os anúncios do suspenso somem da
 * vitrine (`bannedSellerIds` → filtro em ProdutoVendaService.search).
 */
const MOTIVO_MAX = 2000;

export class UsuarioSuspensaoService {
    static async suspender(alvoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da suspensão é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        if (alvoId === moderadorId) throw new ValidationError('Você não pode suspender a si mesmo');
        await recusarSeAlvoForOperador(alvoId, moderadorId, 'suspender');
        const alvo = await prisma.usuario.findUnique({ where: { id: alvoId }, select: { id: true, banned: true, deleted: true } });
        if (!alvo || alvo.deleted) throw new NotFoundError('Usuário');
        if (alvo.banned) throw new ValidationError('Usuário já está suspenso');
        await prisma.usuario.update({
            where: { id: alvoId },
            data: { banned: true, banned_by: moderadorId, banned_at: new Date(), banned_motivo: trimmed },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'suspender_usuario', targetType: 'usuario', targetId: alvoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        // Quem está dentro sai agora (o validateSession já recusaria a próxima
        // chamada; isto fecha a janela e invalida uma conta invadida de vez).
        await SecureSessionService.deleteAllUserSessions(alvoId);
        // D56: suspender também solta o estoque — os pedidos `pending` da conta
        // são cancelados (unidades voltam). Antes a suspensão bloqueava o login
        // e deixava as reservas de pé, então o dano continuava depois do
        // banimento. Require tardio: compraService importa denuncia → aqui.
        try {
            const { CompraService } = require('../marketplace/compraService') as typeof import('../marketplace/compraService');
            await CompraService.cancelarPendentesDoComprador(alvoId, 'Conta suspensa pela moderação.', 'sistema', { atorId: moderadorId });
        } catch (e) {
            console.error(`[UsuarioSuspensaoService] falha ao cancelar pedidos pendentes de ${alvoId}`, e);
        }
        // F9 (2026-11-25): os pedidos em que a conta é a VENDEDORA também não
        // ficam de pé — os não pagos são cancelados (com aviso a quem comprou)
        // e quem já pagou e ainda não recebeu é avisado.
        try {
            const { CompraService } = require('../marketplace/compraService') as typeof import('../marketplace/compraService');
            await CompraService.encerrarVendasDoVendedorSuspenso(alvoId, moderadorId);
        } catch (e) {
            console.error(`[UsuarioSuspensaoService] falha ao encerrar as vendas de ${alvoId}`, e);
        }
        // A pessoa não consegue mais entrar; a notificação fica guardada para
        // quando (se) for reativada, e o e-mail — se houver — segue por fora.
        await NotificacaoService.emit({
            usuarioId: alvoId, tipo: 'conta_suspensa', titulo: 'Sua conta foi suspensa pela moderação',
            corpo: trimmed, refTipo: 'usuario', refId: alvoId, createdBy: moderadorId,
        });
        return this.status(alvoId);
    }

    /**
     * O que a pessoa SUSPENSA lê quando tenta entrar (2026-12-14). Antes ela
     * só via "fale com o suporte": o motivo ficava no aviso guardado dentro
     * da conta, onde ela não entra mais. Só é mostrado depois da senha certa
     * (ou do Google), então não revela nada a quem só sabe o e-mail.
     * A primeira linha é o título; as demais, o corpo.
     */
    static async mensagemParaQuemTentaEntrar(usuarioId: string): Promise<string> {
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { banned_motivo: true, banned_at: true } });
        const linhas = ['Conta suspensa pela moderação.'];
        if (u?.banned_at) linhas.push(`Suspensa em ${u.banned_at.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`);
        if (u?.banned_motivo?.trim()) linhas.push(`Motivo: ${u.banned_motivo.trim()}`);
        linhas.push('A suspensão pode ser revertida. Para responder, use o contato indicado nos Termos de Uso (item 17).');
        return linhas.join('\n');
    }

    static async reativar(alvoId: string, moderadorId: string, motivo: string, ip?: string | null) {
        const trimmed = (motivo ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        const alvo = await prisma.usuario.findUnique({ where: { id: alvoId }, select: { id: true, banned: true } });
        if (!alvo) throw new NotFoundError('Usuário');
        if (!alvo.banned) throw new ValidationError('Usuário não está suspenso');
        await prisma.usuario.update({
            where: { id: alvoId },
            data: { banned: false, banned_by: null, banned_at: null, banned_motivo: null },
        });
        await AdminActionLogService.record({
            adminId: moderadorId, action: 'reativar_usuario', targetType: 'usuario', targetId: alvoId,
            reason: trimmed, ipAddress: ip ?? null,
        });
        await NotificacaoService.emit({
            usuarioId: alvoId, tipo: 'conta_reativada', titulo: 'Sua conta foi reativada',
            corpo: `A suspensão foi revertida pela moderação: ${trimmed}`, refTipo: 'usuario', refId: alvoId, createdBy: moderadorId,
        });
        return this.status(alvoId);
    }

    /** Estado atual + trilha (admin_action_log) — o card da moderação mostra. */
    static async status(alvoId: string) {
        const u = await prisma.usuario.findUnique({
            where: { id: alvoId },
            select: { id: true, banned: true, banned_by: true, banned_at: true, banned_motivo: true },
        });
        if (!u) throw new NotFoundError('Usuário');
        const eventos = await prisma.adminActionLog.findMany({
            where: { target_type: 'usuario', target_id: alvoId, action: { in: ['suspender_usuario', 'reativar_usuario'] } },
            orderBy: { created_at: 'asc' },
            select: { id: true, action: true, reason: true, admin_id: true, created_at: true },
        });
        const profiles = await fetchUserProfiles([...new Set([...(u.banned_by ? [u.banned_by] : []), ...eventos.map((e) => e.admin_id)])]);
        return {
            usuario_id: u.id,
            suspenso: u.banned,
            suspenso_em: u.banned_at,
            suspenso_motivo: u.banned_motivo,
            suspenso_por: u.banned_by ? profiles.get(u.banned_by) ?? null : null,
            historico: eventos.map((e) => ({
                id: e.id,
                acao: e.action === 'suspender_usuario' ? 'suspensa' : 'reativada',
                motivo: e.reason,
                por: profiles.get(e.admin_id) ?? null,
                em: e.created_at,
            })),
        };
    }

    /** A conta está suspensa pela moderação? (link direto do anúncio e compra) */
    static async estaSuspenso(usuarioId: string | null | undefined): Promise<boolean> {
        if (!usuarioId) return false;
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { banned: true } });
        return u?.banned === true;
    }

    /**
     * Busca de uma conta pela moderação, para suspender direto (F9): aceita o
     * endereço do perfil (o que vem depois de /u/, com ou sem @, ou o link
     * inteiro) ou o id. Devolve só o que identifica — sem e-mail nem contato.
     */
    static async buscar(ref: string) {
        const r = (ref ?? '').trim().replace(/[?#].*$/, '').replace(/^.*\/u\//, '').replace(/^@/, '').replace(/\/+$/, '');
        if (!r) throw new ValidationError('Informe o endereço do perfil (o que vem depois de /u/)');
        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const u = await prisma.usuario.findFirst({
            where: UUID_RE.test(r) ? { id: r } : { username_slug: r.toLowerCase() },
            select: { id: true, username_slug: true, banned: true, deleted: true, created_at: true },
        });
        if (!u || u.deleted) throw new NotFoundError('Usuário');
        const perfil = (await fetchUserProfiles([u.id])).get(u.id) ?? null;
        const [anuncios, vendasAbertas] = await Promise.all([
            prisma.produtoVenda.count({ where: { usuario_vendedor_id: u.id, ativo: true } }),
            prisma.compra.count({ where: { usuario_vendedor_id: u.id, grupo_vendedor_id: null, status: { notIn: ['entregue', 'cancelado', 'reembolsado'] } } }),
        ]);
        return {
            usuario: perfil ?? { id: u.id, username_slug: u.username_slug },
            username_slug: u.username_slug,
            suspenso: u.banned,
            conta_criada_em: u.created_at,
            anuncios_ativos: anuncios,
            vendas_em_aberto: vendasAbertas,
        };
    }

    /**
     * Ids de vendedores fora da vitrine: suspensos e quem pediu a exclusão da
     * conta (carência de 30 dias, D57 — os anúncios somem na hora do pedido).
     */
    static async bannedSellerIds(): Promise<string[]> {
        const rows = await prisma.usuario.findMany({
            where: { OR: [{ banned: true }, { exclusao_solicitada_em: { not: null } }] },
            select: { id: true },
        });
        return rows.map((r) => r.id);
    }

    /** Lista de suspensos (aba Usuários da moderação, modo histórico). */
    static async listSuspensos() {
        const rows = await prisma.usuario.findMany({
            where: { banned: true },
            orderBy: { banned_at: 'desc' },
            select: { id: true, banned_by: true, banned_at: true, banned_motivo: true },
        });
        const profiles = await fetchUserProfiles([...new Set(rows.flatMap((r) => [r.id, ...(r.banned_by ? [r.banned_by] : [])]))]);
        return rows.map((r) => ({
            usuario: profiles.get(r.id) ?? { id: r.id },
            suspenso_em: r.banned_at,
            suspenso_motivo: r.banned_motivo,
            suspenso_por: r.banned_by ? profiles.get(r.banned_by) ?? null : null,
        }));
    }
}
