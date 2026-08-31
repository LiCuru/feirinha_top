import { prisma } from '../../prismaClient';
import { Prisma } from '@prisma/client';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';

/**
 * Generic moderation reports. Replaces DenunciaProdutoService + the old
 * DenunciaUsuarioService — one `denuncia` table targets any moderatable entity
 * (produto / usuario / atividade / planta) via an
 * exclusive-arc FK. The per-entity "denounced" state is *derived* from this
 * table: a target is denounced while it has a row with status pendente|procedente.
 * `DENUNCIA_ATIVA` is the reusable filter for that condition, applied to the
 * `denuncias` relation in each entity service.
 */

export type AlvoTipo = 'produto' | 'usuario' | 'atividade' | 'planta';

// Maps a target type to its FK column on `denuncia`.
const ALVO_FIELD: Record<AlvoTipo, string> = {
    produto: 'produto_id',
    usuario: 'usuario_id',
    atividade: 'atividade_id',
    planta: 'planta_ou_semente_id',
};
// The Prisma model each target lives in (for existence checks).
const ALVO_MODEL: Record<AlvoTipo, 'produtoVenda' | 'usuario' | 'atividade' | 'plantaOuSemente'> = {
    produto: 'produtoVenda',
    usuario: 'usuario',
    atividade: 'atividade',
    planta: 'plantaOuSemente',
};

const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro'] as const;
const STATUS = ['pendente', 'procedente', 'improcedente'] as const;
/** O que a moderação faz ao decidir — executado em `review`. */
const ACOES = ['remover_produto', 'avisar_vendedor', 'suspender_usuario', 'avisar_usuario', 'nenhuma'] as const;
const DETALHE_MAX = 2000;

/** A target is "denounced" while it has a report in one of these statuses. */
export const DENUNCIA_ATIVA = { status: { in: ['pendente', 'procedente'] } };

export class DenunciaService {
    // ── Derivation helpers (used by entity services for the old `denounced`) ──

    /** Subset of `ids` (of one target type) that currently have an active report. */
    static async denouncedIds(tipo: AlvoTipo, ids: string[]): Promise<Set<string>> {
        if (ids.length === 0) return new Set();
        const field = ALVO_FIELD[tipo];
        const rows = await prisma.denuncia.findMany({
            where: { [field]: { in: ids }, ...DENUNCIA_ATIVA },
            select: { [field]: true },
        });
        return new Set(rows.map((r: any) => r[field]).filter(Boolean));
    }

    static async isDenounced(tipo: AlvoTipo, id: string): Promise<boolean> {
        const count = await prisma.denuncia.count({ where: { [ALVO_FIELD[tipo]]: id, ...DENUNCIA_ATIVA } });
        return count > 0;
    }

    // ── Filing / moderation ───────────────────────────────────────────────────

    static async file(
        denuncianteId: string,
        tipo: AlvoTipo,
        alvoId: string,
        input: { motivo: string; detalhe?: string | null; mensagemId?: string | null; conversaId?: string | null },
    ) {
        if (!alvoId) throw new ValidationError('Alvo inválido');
        if (!(MOTIVOS as readonly string[]).includes(input.motivo)) {
            throw new ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim() || null;
        if (detalhe && detalhe.length > DETALHE_MAX) {
            throw new ValidationError(`Detalhamento muito longo (máximo ${DETALHE_MAX} caracteres)`);
        }
        if (tipo === 'usuario' && alvoId === denuncianteId) {
            throw new ValidationError('Você não pode denunciar a si mesmo');
        }

        // Target must exist (and not be soft-deleted, where applicable).
        const exists = await (prisma[ALVO_MODEL[tipo]] as any).findUnique({ where: { id: alvoId }, select: { id: true } });
        if (!exists) throw new NotFoundError('Alvo da denúncia');

        // Optional cited chat message — only kept when it's genuinely the
        // reported user's message in a thread the reporter takes part in.
        let mensagemId: string | null = null;
        let conversaId: string | null = input.conversaId ?? null;
        if (input.mensagemId) {
            const m = await prisma.mensagem.findUnique({
                where: { id: input.mensagemId },
                select: {
                    id: true, remetente_id: true, conversa_id: true,
                    conversa: { select: { usuario_comprador_id: true, usuario_vendedor_id: true } },
                },
            });
            const participa = m?.conversa
                && (m.conversa.usuario_comprador_id === denuncianteId || m.conversa.usuario_vendedor_id === denuncianteId);
            if (m && participa && (tipo !== 'usuario' || m.remetente_id === alvoId)) {
                mensagemId = m.id;
                conversaId = m.conversa_id;
            }
        }

        try {
            const row = await prisma.denuncia.create({
                data: {
                    [ALVO_FIELD[tipo]]: alvoId,
                    denunciante_id: denuncianteId,
                    mensagem_id: mensagemId,
                    conversa_id: conversaId,
                    motivo: input.motivo,
                    detalhe,
                } as any,
                select: { id: true, status: true },
            });
            return row;
        } catch (e: any) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError('Você já denunciou este alvo');
            }
            throw e;
        }
    }

    /** Moderation queue across all target types. */
    static async list(opts: { status?: string | null; tipo?: AlvoTipo | null; limit?: number } = {}) {
        const where: any = {};
        if (opts.status && (STATUS as readonly string[]).includes(opts.status)) where.status = opts.status;
        if (opts.tipo) where[ALVO_FIELD[opts.tipo]] = { not: null };
        const rows = await prisma.denuncia.findMany({
            where,
            orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
            take: Math.min(Math.max(opts.limit ?? 100, 1), 200),
        });
        const profiles = await fetchUserProfiles([
            ...rows.map((r) => r.denunciante_id),
            ...rows.map((r) => r.usuario_id).filter((x): x is string => !!x),
            ...rows.map((r) => r.reviewed_by).filter((x): x is string => !!x),
        ]);
        const produtoIds = rows.map((r) => r.produto_id).filter((x): x is string => !!x);
        const produtos = produtoIds.length
            ? new Map((await prisma.produtoVenda.findMany({
                where: { id: { in: produtoIds } }, select: { id: true, ativo: true, usuario_vendedor_id: true },
            })).map((p) => [p.id, p]))
            : new Map<string, { id: string; ativo: boolean; usuario_vendedor_id: string | null }>();
        const suspensos = new Set(await UsuarioSuspensaoService.bannedSellerIds());
        return rows.map((r) => ({
            ...r,
            produto: r.produto_id ? produtos.get(r.produto_id) ?? null : null,
            usuario_suspenso: r.usuario_id ? suspensos.has(r.usuario_id) : false,
            denunciante: profiles.get(r.denunciante_id) ?? null,
            usuario: r.usuario_id ? profiles.get(r.usuario_id) ?? null : null,
            reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        }));
    }

    /**
     * Decisão da moderação. `actionTaken` não é só rótulo — o service EXECUTA:
     *   remover_produto   → produto_venda.ativo=false + notificação ao vendedor
     *   avisar_vendedor   → notificação ao vendedor
     *   suspender_usuario → UsuarioSuspensaoService.suspender (denúncia de usuário)
     *   avisar_usuario    → notificação ao denunciado
     *   nenhuma           → só registra (improcedente)
     * `nota` é obrigatória: vira o corpo da notificação e fica no histórico.
     */
    static async review(id: string, moderatorId: string, status: string, actionTaken?: string | null, nota?: string | null) {
        if (!(STATUS as readonly string[]).includes(status) || status === 'pendente') {
            throw new ValidationError('Status inválido (procedente | improcedente)');
        }
        const trimmedNota = (nota ?? '').trim();
        if (!trimmedNota) throw new ValidationError('Motivo da decisão é obrigatório');
        if (trimmedNota.length > DETALHE_MAX) throw new ValidationError(`Motivo muito longo (máximo ${DETALHE_MAX} caracteres)`);
        const action = (actionTaken ?? 'nenhuma').trim() || 'nenhuma';
        if (!(ACOES as readonly string[]).includes(action)) {
            throw new ValidationError(`Ação inválida (use: ${ACOES.join(', ')})`);
        }
        if (status === 'improcedente' && action !== 'nenhuma') {
            throw new ValidationError('Denúncia improcedente não executa ação');
        }
        const existing = await prisma.denuncia.findUnique({
            where: { id },
            select: { id: true, status: true, produto_id: true, usuario_id: true, motivo: true },
        });
        if (!existing) throw new NotFoundError('Denúncia');
        if (existing.status !== 'pendente') throw new ValidationError(`Denúncia já está ${existing.status}`);

        // Ação primeiro: se falhar (ex.: usuário já suspenso), a denúncia
        // continua pendente e o moderador vê o erro.
        if (action === 'remover_produto' || action === 'avisar_vendedor') {
            if (!existing.produto_id) throw new ValidationError('Esta ação só vale para denúncia de produto');
            const produto = await prisma.produtoVenda.findUnique({
                where: { id: existing.produto_id },
                select: { id: true, usuario_vendedor_id: true },
            });
            if (!produto) throw new NotFoundError('Produto');
            if (action === 'remover_produto') {
                await prisma.produtoVenda.update({ where: { id: produto.id }, data: { ativo: false } });
            }
            if (produto.usuario_vendedor_id) {
                await NotificacaoService.emit({
                    usuarioId: produto.usuario_vendedor_id,
                    tipo: action === 'remover_produto' ? 'produto_removido_moderacao' : 'aviso_moderacao',
                    titulo: action === 'remover_produto'
                        ? `Seu anúncio ${produto.id.slice(0, 8)} foi retirado pela moderação`
                        : `Aviso da moderação sobre o anúncio ${produto.id.slice(0, 8)}`,
                    corpo: trimmedNota,
                    refTipo: 'produto_venda', refId: produto.id, createdBy: moderatorId,
                });
            }
        } else if (action === 'suspender_usuario' || action === 'avisar_usuario') {
            if (!existing.usuario_id) throw new ValidationError('Esta ação só vale para denúncia de usuário');
            if (action === 'suspender_usuario') {
                await UsuarioSuspensaoService.suspender(existing.usuario_id, moderatorId, trimmedNota);
            } else {
                await NotificacaoService.emit({
                    usuarioId: existing.usuario_id, tipo: 'aviso_moderacao',
                    titulo: 'Aviso da moderação', corpo: trimmedNota,
                    refTipo: 'usuario', refId: existing.usuario_id, createdBy: moderatorId,
                });
            }
        }

        await prisma.denuncia.update({
            where: { id },
            data: { status, action_taken: action, review_nota: trimmedNota, reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        return { ok: true, action_taken: action };
    }
}
