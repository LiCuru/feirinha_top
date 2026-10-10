"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DenunciaService = exports.DENUNCIA_ATIVA = void 0;
const prismaClient_1 = require("../../prismaClient");
const client_1 = require("@prisma/client");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const notificacaoService_1 = require("../marketplace/notificacaoService");
const usuarioSuspensaoService_1 = require("../user/usuarioSuspensaoService");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const compraQuarentenaService_1 = require("../marketplace/compraQuarentenaService");
// Maps a target type to its FK column on `denuncia`.
const ALVO_FIELD = {
    produto: 'produto_id',
    usuario: 'usuario_id',
    atividade: 'atividade_id',
    planta: 'planta_ou_semente_id',
};
// The Prisma model each target lives in (for existence checks).
const ALVO_MODEL = {
    produto: 'produtoVenda',
    usuario: 'usuario',
    atividade: 'atividade',
    planta: 'plantaOuSemente',
};
const MOTIVOS = ['ofensivo', 'sementes_ilegais', 'assedio', 'spam', 'golpe', 'outro'];
const STATUS = ['pendente', 'procedente', 'improcedente'];
/** O que a moderação faz ao decidir — executado em `review`. */
const ACOES = ['remover_produto', 'avisar_vendedor', 'suspender_usuario', 'avisar_usuario', 'nenhuma'];
const DETALHE_MAX = 2000;
/** A target is "denounced" while it has a report in one of these statuses. */
exports.DENUNCIA_ATIVA = { status: { in: ['pendente', 'procedente'] } };
class DenunciaService {
    // ── Derivation helpers (used by entity services for the old `denounced`) ──
    /** Subset of `ids` (of one target type) that currently have an active report. */
    static async denouncedIds(tipo, ids) {
        if (ids.length === 0)
            return new Set();
        const field = ALVO_FIELD[tipo];
        const rows = await prismaClient_1.prisma.denuncia.findMany({
            where: { [field]: { in: ids }, ...exports.DENUNCIA_ATIVA },
            select: { [field]: true },
        });
        return new Set(rows.map((r) => r[field]).filter(Boolean));
    }
    static async isDenounced(tipo, id) {
        const count = await prismaClient_1.prisma.denuncia.count({ where: { [ALVO_FIELD[tipo]]: id, ...exports.DENUNCIA_ATIVA } });
        return count > 0;
    }
    // ── Filing / moderation ───────────────────────────────────────────────────
    static async file(denuncianteId, tipo, alvoId, input) {
        if (!alvoId)
            throw new errorHandler_1.ValidationError('Alvo inválido');
        if (!MOTIVOS.includes(input.motivo)) {
            throw new errorHandler_1.ValidationError(`Motivo inválido (use: ${MOTIVOS.join(', ')})`);
        }
        const detalhe = (input.detalhe ?? '').trim() || null;
        if (detalhe && detalhe.length > DETALHE_MAX) {
            throw new errorHandler_1.ValidationError(`Detalhamento muito longo (máximo ${DETALHE_MAX} caracteres)`);
        }
        if (tipo === 'usuario' && alvoId === denuncianteId) {
            throw new errorHandler_1.ValidationError('Você não pode denunciar a si mesmo');
        }
        // Target must exist (and not be soft-deleted, where applicable).
        const exists = await prismaClient_1.prisma[ALVO_MODEL[tipo]].findUnique({ where: { id: alvoId }, select: { id: true } });
        if (!exists)
            throw new errorHandler_1.NotFoundError('Alvo da denúncia');
        // Optional cited chat message — only kept when it's genuinely the
        // reported user's message in a thread the reporter takes part in.
        let mensagemId = null;
        let conversaId = input.conversaId ?? null;
        if (input.mensagemId) {
            const m = await prismaClient_1.prisma.mensagem.findUnique({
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
        // D56: pedido de onde a denúncia saiu — só quem é parte dele (comprador
        // ou lado vendedor) o anexa, e o denunciado tem que ser a outra parte.
        // Com isso a moderação abre pedido e comprovantes direto da fila.
        let compraId = null;
        if (input.compraId) {
            const c = await prismaClient_1.prisma.compra.findUnique({
                where: { id: input.compraId },
                select: { id: true, usuario_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
            });
            if (!c)
                throw new errorHandler_1.NotFoundError('Pedido');
            const ladoVendedor = c.usuario_vendedor_id === denuncianteId
                || (!!c.grupo_vendedor_id && await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(denuncianteId, c.grupo_vendedor_id, 'produtos', 'gerenciar'));
            const ladoComprador = c.usuario_comprador_id === denuncianteId;
            if (!ladoVendedor && !ladoComprador)
                throw new errorHandler_1.ValidationError('Você não faz parte deste pedido');
            if (tipo === 'usuario' && ladoVendedor && alvoId !== c.usuario_comprador_id)
                throw new errorHandler_1.ValidationError('O denunciado não é o comprador deste pedido');
            if (tipo === 'usuario' && ladoComprador && c.usuario_vendedor_id && alvoId !== c.usuario_vendedor_id)
                throw new errorHandler_1.ValidationError('O denunciado não é o vendedor deste pedido');
            compraId = c.id;
        }
        try {
            const row = await prismaClient_1.prisma.denuncia.create({
                data: {
                    [ALVO_FIELD[tipo]]: alvoId,
                    denunciante_id: denuncianteId,
                    mensagem_id: mensagemId,
                    conversa_id: conversaId,
                    compra_id: compraId,
                    motivo: input.motivo,
                    detalhe,
                },
                select: { id: true, status: true },
            });
            return row;
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new errorHandler_1.ValidationError('Você já denunciou este alvo');
            }
            throw e;
        }
    }
    /** Moderation queue across all target types. */
    static async list(opts = {}) {
        const where = {};
        if (opts.status && STATUS.includes(opts.status))
            where.status = opts.status;
        if (opts.tipo)
            where[ALVO_FIELD[opts.tipo]] = { not: null };
        const rows = await prismaClient_1.prisma.denuncia.findMany({
            where,
            orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
            take: Math.min(Math.max(opts.limit ?? 100, 1), 200),
        });
        const profiles = await (0, marketplaceUtils_1.fetchUserProfiles)([
            ...rows.map((r) => r.denunciante_id),
            ...rows.map((r) => r.usuario_id).filter((x) => !!x),
            ...rows.map((r) => r.reviewed_by).filter((x) => !!x),
        ]);
        const produtoIds = rows.map((r) => r.produto_id).filter((x) => !!x);
        const produtos = produtoIds.length
            ? new Map((await prismaClient_1.prisma.produtoVenda.findMany({
                where: { id: { in: produtoIds } }, select: { id: true, ativo: true, usuario_vendedor_id: true },
            })).map((p) => [p.id, p]))
            : new Map();
        const suspensos = new Set(await usuarioSuspensaoService_1.UsuarioSuspensaoService.bannedSellerIds());
        const quarentena = await compraQuarentenaService_1.CompraQuarentenaService.idsEmQuarentena(rows.map((r) => r.usuario_id).filter((x) => !!x));
        // D56: resumo do pedido ligado à denúncia — status, valor e o histórico
        // de comprovantes (com recusas). O arquivo em si é servido pelo proxy
        // /auth/compras/:id/comprovantes/:imagemId/arquivo, aberto à moderação
        // com registro (CompraService.getComprovanteArquivo).
        const compraIds = rows.map((r) => r.compra_id).filter((x) => !!x);
        const compras = compraIds.length
            ? new Map((await prismaClient_1.prisma.compra.findMany({
                where: { id: { in: compraIds } },
                select: {
                    id: true, status: true, total_amount: true, timestamp: true,
                    pagamento: {
                        select: {
                            pix_status: true,
                            comprovantes: {
                                select: { id: true, imagem_id: true, enviado_em: true, rejeitado_em: true, motivo: true, nota: true, e2e_id: true },
                                orderBy: { enviado_em: 'desc' },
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
            : new Map();
        return rows.map((r) => ({
            ...r,
            produto: r.produto_id ? produtos.get(r.produto_id) ?? null : null,
            usuario_suspenso: r.usuario_id ? suspensos.has(r.usuario_id) : false,
            usuario_quarentena: r.usuario_id ? quarentena.has(r.usuario_id) : false,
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
     *   suspender_usuario → UsuarioSuspensaoService.suspender (denúncia de usuário)
     *   avisar_usuario    → notificação ao denunciado
     *   nenhuma           → só registra (improcedente)
     * `nota` é obrigatória: vira o corpo da notificação e fica no histórico.
     */
    static async review(id, moderatorId, status, actionTaken, nota) {
        if (!STATUS.includes(status) || status === 'pendente') {
            throw new errorHandler_1.ValidationError('Status inválido (procedente | improcedente)');
        }
        const trimmedNota = (nota ?? '').trim();
        if (!trimmedNota)
            throw new errorHandler_1.ValidationError('Motivo da decisão é obrigatório');
        if (trimmedNota.length > DETALHE_MAX)
            throw new errorHandler_1.ValidationError(`Motivo muito longo (máximo ${DETALHE_MAX} caracteres)`);
        const action = (actionTaken ?? 'nenhuma').trim() || 'nenhuma';
        if (!ACOES.includes(action)) {
            throw new errorHandler_1.ValidationError(`Ação inválida (use: ${ACOES.join(', ')})`);
        }
        if (status === 'improcedente' && action !== 'nenhuma') {
            throw new errorHandler_1.ValidationError('Denúncia improcedente não executa ação');
        }
        const existing = await prismaClient_1.prisma.denuncia.findUnique({
            where: { id },
            select: { id: true, status: true, produto_id: true, usuario_id: true, motivo: true },
        });
        if (!existing)
            throw new errorHandler_1.NotFoundError('Denúncia');
        if (existing.status !== 'pendente')
            throw new errorHandler_1.ValidationError(`Denúncia já está ${existing.status}`);
        // Ação primeiro: se falhar (ex.: usuário já suspenso), a denúncia
        // continua pendente e o moderador vê o erro.
        if (action === 'remover_produto' || action === 'avisar_vendedor') {
            if (!existing.produto_id)
                throw new errorHandler_1.ValidationError('Esta ação só vale para denúncia de produto');
            const produto = await prismaClient_1.prisma.produtoVenda.findUnique({
                where: { id: existing.produto_id },
                select: { id: true, usuario_vendedor_id: true },
            });
            if (!produto)
                throw new errorHandler_1.NotFoundError('Produto');
            if (action === 'remover_produto') {
                await prismaClient_1.prisma.produtoVenda.update({ where: { id: produto.id }, data: { ativo: false } });
            }
            if (produto.usuario_vendedor_id) {
                await notificacaoService_1.NotificacaoService.emit({
                    usuarioId: produto.usuario_vendedor_id,
                    tipo: action === 'remover_produto' ? 'produto_removido_moderacao' : 'aviso_moderacao',
                    titulo: action === 'remover_produto'
                        ? `Seu anúncio ${produto.id.slice(0, 8)} foi retirado pela moderação`
                        : `Aviso da moderação sobre o anúncio ${produto.id.slice(0, 8)}`,
                    corpo: trimmedNota,
                    refTipo: 'produto_venda', refId: produto.id, createdBy: moderatorId,
                });
            }
        }
        else if (action === 'suspender_usuario' || action === 'avisar_usuario') {
            if (!existing.usuario_id)
                throw new errorHandler_1.ValidationError('Esta ação só vale para denúncia de usuário');
            if (action === 'suspender_usuario') {
                await usuarioSuspensaoService_1.UsuarioSuspensaoService.suspender(existing.usuario_id, moderatorId, trimmedNota);
            }
            else {
                await notificacaoService_1.NotificacaoService.emit({
                    usuarioId: existing.usuario_id, tipo: 'aviso_moderacao',
                    titulo: 'Aviso da moderação', corpo: trimmedNota,
                    refTipo: 'usuario', refId: existing.usuario_id, createdBy: moderatorId,
                });
            }
        }
        await prismaClient_1.prisma.denuncia.update({
            where: { id },
            data: { status, action_taken: action, review_nota: trimmedNota, reviewed_by: moderatorId, reviewed_at: new Date() },
        });
        return { ok: true, action_taken: action };
    }
}
exports.DenunciaService = DenunciaService;
//# sourceMappingURL=denunciaService.js.map