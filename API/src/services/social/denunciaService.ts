import { prisma } from '../../prismaClient';
import { ModeracaoEventoService } from '../security/moderacaoEventoService';
import { Prisma } from '@prisma/client';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { BLOQUEIO_PERMANENTE } from '../auth/bloqueioPermanente';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { avisarModeracao } from '../security/avisoModeracaoService';

/**
 * Generic moderation reports. Replaces DenunciaProdutoService + the old
 * DenunciaUsuarioService — one `denuncia` table targets any moderatable entity
 * (produto / usuario / atividade / grupo) via an
 * exclusive-arc FK. The per-entity "denounced" state is *derived* from this
 * table: a target is denounced while it has a row with status pendente|procedente.
 * `DENUNCIA_ATIVA` is the reusable filter for that condition, applied to the
 * `denuncias` relation in each entity service.
 */

export type AlvoTipo = 'produto' | 'usuario' | 'atividade' | 'grupo';

// Maps a target type to its FK column on `denuncia`.
const ALVO_FIELD: Record<AlvoTipo, string> = {
    produto: 'produto_id',
    usuario: 'usuario_id',
    atividade: 'atividade_id',
    grupo: 'grupo_id',
};
// The Prisma model each target lives in (for existence checks).
const ALVO_MODEL: Record<AlvoTipo, 'produtoVenda' | 'usuario' | 'atividade' | 'grupo'> = {
    produto: 'produtoVenda',
    usuario: 'usuario',
    atividade: 'atividade',
    grupo: 'grupo',
};

const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro'] as const;
const STATUS = ['pendente', 'procedente', 'improcedente'] as const;
/** O que a moderação faz ao decidir — executado em `review`. */
const ACOES = ['remover_produto', 'avisar_vendedor', 'revogar_venda', 'conta_bloqueada', 'avisar_usuario', 'nenhuma'] as const;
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
        input: { motivo: string; detalhe?: string | null; compraId?: string | null },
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

        // D56: pedido de onde a denúncia saiu — só quem é parte dele (comprador
        // ou lado vendedor) o anexa, e o denunciado tem que ser a outra parte.
        // Com isso a moderação abre pedido e comprovantes direto da fila.
        let compraId: string | null = null;
        if (input.compraId) {
            const c = await prisma.compra.findUnique({
                where: { id: input.compraId },
                select: { id: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
            });
            if (!c) throw new NotFoundError('Pedido');
            const ladoVendedor = c.usuario_vendedor_id === denuncianteId
                || (!!c.grupo_vendedor_id && await GrupoAuthService.hasGrupoGrant(denuncianteId, c.grupo_vendedor_id, 'produtos', 'gerenciar'));
            const ladoComprador = c.usuario_comprador_id === denuncianteId;
            if (!ladoVendedor && !ladoComprador) throw new ValidationError('Você não faz parte deste pedido');
            if (tipo === 'usuario' && ladoVendedor && alvoId !== c.usuario_comprador_id) throw new ValidationError('O denunciado não é o comprador deste pedido');
            // D180: quem comprou denuncia quem VENDEU. Numa venda de grupo, é o grupo.
            if (tipo === 'usuario' && !ladoVendedor && (c.grupo_vendedor_id || alvoId !== c.usuario_vendedor_id)) throw new ValidationError('O denunciado não é o vendedor deste pedido');
            if (tipo === 'grupo' && (!ladoComprador || alvoId !== c.grupo_vendedor_id)) throw new ValidationError('O denunciado não é o grupo que vendeu este pedido');
            compraId = c.id;
        }

        try {
            const row = await prisma.denuncia.create({
                data: {
                    [ALVO_FIELD[tipo]]: alvoId,
                    denunciante_id: denuncianteId,
                    compra_id: compraId,
                    motivo: input.motivo,
                    detalhe,
                } as any,
                select: { id: true, status: true },
            });
            // D143: a moderação fica sabendo na hora. O aviso não diz quem
            // denunciou, quem foi denunciado nem o motivo: ele também vira
            // push, e isso só se lê dentro da fila.
            await avisarModeracao({
                // Conta e grupo dividem a mesma fila da tela, daí o mesmo tipo.
                tipo: tipo === 'usuario' || tipo === 'grupo' ? 'moderacao_denuncia_usuario' : 'moderacao_denuncia',
                titulo: tipo === 'usuario' ? 'Nova denúncia de uma conta' : tipo === 'grupo' ? 'Nova denúncia de um grupo' : 'Nova denúncia',
                corpo: tipo === 'usuario'
                    ? 'Chegou uma denúncia de uma conta. Ela está na fila de Denúncias.'
                    : tipo === 'grupo'
                    ? 'Chegou uma denúncia de um grupo. Ela está na fila de Denúncias.'
                    : 'Chegou uma denúncia. Ela está na fila de Denúncias.',
                refTipo: 'denuncia',
                refId: row.id,
                createdBy: denuncianteId,
            });
            return row;
        } catch (e: any) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError(tipo === 'usuario' || tipo === 'grupo'
                    ? 'Você já fez uma denúncia que a moderação ainda está analisando'
                    : 'Você já denunciou este alvo');
            }
            throw e;
        }
    }

    /** Moderation queue across all target types. */
    static async list(opts: { status?: string | null; tipo?: AlvoTipo | AlvoTipo[] | null; limit?: number } = {}) {
        const where: any = {};
        if (opts.status && (STATUS as readonly string[]).includes(opts.status)) where.status = opts.status;
        if (opts.tipo) where.OR = [opts.tipo].flat().map((t) => ({ [ALVO_FIELD[t]]: { not: null } }));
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
                where: { id: { in: produtoIds } },
                select: { id: true, ativo: true, usuario_vendedor_id: true, titulos: { orderBy: { created_at: 'desc' as const }, take: 1, select: { titulo: true } } },
            })).map((p) => [p.id, p]))
            : new Map<string, { id: string; ativo: boolean; usuario_vendedor_id: string | null; titulos: { titulo: string }[] }>();
        // D81: a tela abre a linha do tempo da vendedora a partir da denúncia do anúncio.
        const vendedores = await fetchUserProfiles([...produtos.values()].map((p) => p.usuario_vendedor_id));
        // O que a tela precisa para oferecer a medida certa: a pessoa tem venda
        // autorizada (dá para revogar)? A conta já está bloqueada para sempre?
        const denunciados = [...new Set(rows.map((r) => r.usuario_id).filter((x): x is string => !!x))];
        const [autorizacoes, bloqueios] = denunciados.length ? await Promise.all([
            prisma.usuarioVendedorAutorizacao.findMany({ where: { usuario_id: { in: denunciados }, status: 'aprovada' }, select: { usuario_id: true } }),
            prisma.usuarioLockout.findMany({ where: { usuario_id: { in: denunciados }, ...BLOQUEIO_PERMANENTE() }, select: { usuario_id: true } }),
        ]) : [[], []];
        const vendem = new Set(autorizacoes.map((a) => a.usuario_id));
        const bloqueados = new Set(bloqueios.map((b) => b.usuario_id));
        const grupoIds = [...new Set(rows.map((r) => r.grupo_id).filter((x): x is string => !!x))];
        const [gruposLidos, gruposAprovados] = grupoIds.length ? await Promise.all([
            prisma.grupo.findMany({ where: { id: { in: grupoIds } }, select: { id: true, username_slug: true, grupo_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } }),
            prisma.grupoVendedorAutorizacao.findMany({ where: { grupo_id: { in: grupoIds }, status: 'aprovada' }, select: { grupo_id: true } }),
        ]) : [[], []];
        const grupos = new Map(gruposLidos.map((g) => [g.id, { id: g.id, nome: g.grupo_nomes[0]?.nome ?? null, username_slug: g.username_slug }]));
        const gruposVendem = new Set(gruposAprovados.map((a) => a.grupo_id));
        // D56: resumo do pedido ligado à denúncia — status, valor e o histórico
        // de comprovantes (com recusas). O arquivo em si é servido pelo proxy
        // /auth/compras/:id/comprovantes/:imagemId/arquivo, aberto à moderação
        // com registro (CompraService.getComprovanteArquivo).
        const compraIds = rows.map((r) => r.compra_id).filter((x): x is string => !!x);
        const compras = compraIds.length
            ? new Map((await prisma.compra.findMany({
                where: { id: { in: compraIds } },
                select: {
                    id: true, status: true, total_amount: true, timestamp: true,
                    pagamento: {
                        select: {
                            pix_status: true,
                            comprovantes: {
                                select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true, nota: true, e2e_id: true },
                                orderBy: { enviado_em: 'desc' as const },
                            },
                        },
                    },
                },
            })).map((c) => [c.id, {
                id: c.id,
                status: c.status,
                total: c.total_amount == null ? null : Number(c.total_amount),
                criado_em: c.timestamp,
                pix_status: c.pagamento?.pix_status ?? null,
                comprovantes: (c.pagamento?.comprovantes ?? []).map((cp) => ({
                    id: cp.id, enviado_em: cp.enviado_em, rejeitado_em: cp.rejeitado_em, motivo: cp.motivo, nota: cp.nota, e2e_id: cp.e2e_id,
                    arquivo_url: `/auth/compras/${c.id}/comprovantes/${cp.imagem_id}/arquivo`,
                })),
            }]))
            : new Map<string, any>();
        return rows.map((r) => ({
            ...r,
            produto: r.produto_id && produtos.get(r.produto_id)
                ? (({ id, ativo, usuario_vendedor_id, titulos }) => ({ id, ativo, usuario_vendedor_id, titulo: titulos[0]?.titulo ?? null, vendedor: usuario_vendedor_id ? vendedores.get(usuario_vendedor_id) ?? null : null }))(produtos.get(r.produto_id)!)
                : null,
            grupo: r.grupo_id ? grupos.get(r.grupo_id) ?? null : null,
            usuario_vende: r.usuario_id ? vendem.has(r.usuario_id) : false,
            grupo_vende: r.grupo_id ? gruposVendem.has(r.grupo_id) : false,
            usuario_bloqueado: r.usuario_id ? bloqueados.has(r.usuario_id) : false,
            compra: r.compra_id ? compras.get(r.compra_id) ?? null : null,
            denunciante: profiles.get(r.denunciante_id) ?? null,
            usuario: r.usuario_id ? profiles.get(r.usuario_id) ?? null : null,
            reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        }));
    }

    /**
     * Decisão da moderação. `actionTaken` não é só rótulo — o service EXECUTA:
     *   remover_produto   → produto_venda.ativo=false + notificação ao vendedor
     *   avisar_vendedor   → notificação ao vendedor
     *   revogar_venda     → revoga a venda da pessoa ou do grupo denunciado
     *   conta_bloqueada   → só registra; o bloqueio é feito na Segurança e precisa já existir
     *   avisar_usuario    → notificação ao denunciado (no grupo, a cada gestora)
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
            select: { id: true, status: true, produto_id: true, usuario_id: true, grupo_id: true, motivo: true },
        });
        if (!existing) throw new NotFoundError('Denúncia');
        if (existing.status !== 'pendente') throw new ValidationError(`Denúncia já está ${existing.status}`);

        // Ação primeiro: se falhar (ex.: a pessoa não vende), a denúncia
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
                // D81: o anúncio também guarda que foi a MODERAÇÃO que o tirou
                // (direto na tabela: produtoVendaService importa daqui — sem ciclo).
                await prisma.produtoEvento.create({ data: { produto_id: produto.id, tipo: 'retirado_moderacao', detalhe: trimmedNota, created_by: moderatorId } });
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
        } else if (existing.grupo_id && action === 'revogar_venda') {
            const aut = await prisma.grupoVendedorAutorizacao.findFirst({
                where: { grupo_id: existing.grupo_id, status: 'aprovada' }, orderBy: { submitted_at: 'desc' }, select: { id: true },
            });
            if (!aut) throw new ValidationError('Este grupo não tem autorização de venda para revogar');
            // Require tardio, pelo mesmo motivo do ramo da pessoa, abaixo.
            const { GrupoVendedorAutorizacaoService } = require('../marketplace/grupoVendedorAutorizacaoService') as typeof import('../marketplace/grupoVendedorAutorizacaoService');
            await GrupoVendedorAutorizacaoService.revoke(aut.id, moderatorId, trimmedNota);
        } else if (existing.grupo_id && action === 'avisar_usuario') {
            for (const usuarioId of await GrupoAuthService.gestores(existing.grupo_id)) {
                await NotificacaoService.emit({
                    usuarioId, tipo: 'aviso_moderacao',
                    titulo: 'Aviso da moderação ao seu grupo', corpo: trimmedNota,
                    refTipo: 'grupo', refId: existing.grupo_id, grupoId: existing.grupo_id, createdBy: moderatorId,
                });
            }
        } else if (action === 'revogar_venda' || action === 'conta_bloqueada' || action === 'avisar_usuario') {
            if (!existing.usuario_id) throw new ValidationError('Esta ação só vale para denúncia de usuário');
            if (action === 'revogar_venda') {
                const aut = await prisma.usuarioVendedorAutorizacao.findFirst({
                    where: { usuario_id: existing.usuario_id, status: 'aprovada' }, orderBy: { submitted_at: 'desc' }, select: { id: true },
                });
                if (!aut) throw new ValidationError('Esta pessoa não tem autorização de venda para revogar');
                // Require tardio: a autorização chega aqui pelos pedidos (compraCancelamento).
                const { VendedorAutorizacaoService } = require('../marketplace/vendedorAutorizacaoService') as typeof import('../marketplace/vendedorAutorizacaoService');
                await VendedorAutorizacaoService.revoke(aut.id, moderatorId, trimmedNota);
            } else if (action === 'conta_bloqueada') {
                const b = await prisma.usuarioLockout.findFirst({ where: { usuario_id: existing.usuario_id, ...BLOQUEIO_PERMANENTE() }, select: { id: true } });
                if (!b) throw new ValidationError('Esta conta não está bloqueada. Bloqueie na Segurança antes de registrar.');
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
        // D81: a trilha de moderação — a decisão e a ação, ligadas à conta e ao anúncio atingidos.
        const vendedorId = existing.produto_id
            ? (await prisma.produtoVenda.findUnique({ where: { id: existing.produto_id }, select: { usuario_vendedor_id: true } }))?.usuario_vendedor_id ?? null
            : null;
        const base = { denunciaId: id, usuarioId: existing.usuario_id ?? vendedorId, produtoId: existing.produto_id, por: moderatorId, motivo: trimmedNota };
        await ModeracaoEventoService.registrar({ ...base, alvoTipo: 'denuncia', alvoId: id, acao: status === 'procedente' ? 'denuncia_procedente' : 'denuncia_improcedente' });
        const ACAO_EVENTO: Record<string, string> = { remover_produto: 'produto_removido', avisar_vendedor: 'vendedor_avisado', revogar_venda: 'venda_revogada', conta_bloqueada: 'conta_bloqueada', avisar_usuario: 'usuario_avisado' };
        if (ACAO_EVENTO[action]) {
            await ModeracaoEventoService.registrar({
                ...base,
                alvoTipo: existing.produto_id ? 'produto' : existing.grupo_id ? 'grupo' : 'usuario',
                alvoId: existing.produto_id ?? existing.grupo_id ?? existing.usuario_id!,
                acao: ACAO_EVENTO[action]!,
            });
        }
        return { ok: true, action_taken: action };
    }
}
