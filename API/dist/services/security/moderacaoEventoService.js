"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModeracaoEventoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("../marketplace/marketplaceUtils");
const ROTULOS = {
    // moderacao_evento
    denuncia_procedente: 'Denúncia julgada procedente',
    denuncia_improcedente: 'Denúncia julgada improcedente',
    produto_removido: 'Anúncio retirado pela moderação',
    vendedor_avisado: 'Vendedora avisada pela moderação',
    usuario_avisado: 'Conta avisada pela moderação',
    usuario_suspenso: 'Conta suspensa pela moderação',
    identidade_enviada: 'Documento de identidade enviado',
    identidade_aprovada: 'Identidade aprovada',
    identidade_rejeitada: 'Identidade rejeitada',
    // produto_evento
    aprovado: 'Anúncio aprovado pelo grupo',
    reprovado: 'Anúncio reprovado pelo grupo',
    ativado: 'Anúncio ativado',
    desativado: 'Anúncio desativado',
    retirado_moderacao: 'Anúncio retirado pela moderação',
    titulo_alterado: 'Título alterado',
    descricao_alterada: 'Descrição alterada',
    destacado: 'Anúncio destacado',
    destaque_removido: 'Destaque removido',
    producao_vinculada: 'Produção vinculada',
    producao_desvinculada: 'Produção desvinculada',
    responsavel_alterado: '"De quem é" alterado',
    responsavel_definido: '"De quem é" definido',
    responsavel_herdado: '"De quem é" herdado da produção',
    // denúncia
    denuncia_recebida: 'Denúncia recebida',
    // autorizações
    solicitada: 'Autorização solicitada',
    aprovada: 'Autorização aprovada',
    rejeitada: 'Autorização rejeitada',
    revogada: 'Autorização revogada',
    reativada: 'Autorização reativada',
    // suspensão (admin_action_log)
    suspender_usuario: 'Conta suspensa pela moderação',
    reativar_usuario: 'Conta reativada pela moderação',
};
class ModeracaoEventoService {
    static rotulo(acao) {
        return ROTULOS[acao] ?? acao.replace(/_/g, ' ');
    }
    /** Nunca lança: a trilha não pode derrubar a decisão que a gerou. */
    static async registrar(e) {
        try {
            await prismaClient_1.prisma.moderacaoEvento.create({
                data: {
                    alvo_tipo: e.alvoTipo, alvo_id: e.alvoId, acao: e.acao,
                    motivo: e.motivo?.trim() || null,
                    denuncia_id: e.denunciaId ?? null,
                    usuario_id: e.usuarioId ?? null,
                    produto_id: e.produtoId ?? null,
                    registrado_por: e.por ?? null,
                },
            });
        }
        catch (err) {
            console.error('[ModeracaoEvento] falha ao registrar', e.acao, err);
        }
    }
    static async linhaDoTempo(tipo, id) {
        return tipo === 'produto' ? this.doProduto(id) : this.doUsuario(id);
    }
    static async doProduto(produtoId) {
        const p = await prismaClient_1.prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { id: true } });
        if (!p)
            throw new errorHandler_1.NotFoundError('Produto');
        const [eventos, deAnuncio, denuncias] = await Promise.all([
            prismaClient_1.prisma.moderacaoEvento.findMany({ where: { produto_id: produtoId }, orderBy: { registrado_em: 'desc' } }),
            prismaClient_1.prisma.produtoEvento.findMany({ where: { produto_id: produtoId }, orderBy: { created_at: 'desc' } }),
            prismaClient_1.prisma.denuncia.findMany({ where: { produto_id: produtoId }, orderBy: { created_at: 'desc' }, select: { id: true, motivo: true, detalhe: true, created_at: true, denunciante_id: true } }),
        ]);
        const itens = [];
        const brutos = [
            ...eventos.map((e) => ({ id: e.id, em: e.registrado_em, origem: 'moderacao', acao: e.acao, rotulo: this.rotulo(e.acao), motivo: e.motivo, porId: e.registrado_por, denuncia_id: e.denuncia_id, produto_id: e.produto_id })),
            ...deAnuncio.map((e) => ({ id: e.id, em: e.created_at, origem: 'anuncio', acao: e.tipo, rotulo: this.rotulo(e.tipo), motivo: e.detalhe, porId: e.created_by, denuncia_id: null, produto_id: produtoId })),
            // A denúncia em si: quem denunciou NÃO aparece (protege quem avisa); o motivo, sim.
            ...denuncias.map((d) => ({ id: `den-${d.id}`, em: d.created_at, origem: 'denuncia', acao: 'denuncia_recebida', rotulo: this.rotulo('denuncia_recebida'), motivo: [d.motivo, d.detalhe].filter(Boolean).join(' — ') || null, porId: null, denuncia_id: d.id, produto_id: produtoId })),
        ];
        void itens;
        return this.resolver(brutos);
    }
    static async doUsuario(usuarioId) {
        const u = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
        if (!u)
            throw new errorHandler_1.NotFoundError('Usuário');
        const [eventos, denuncias, suspensoes, autVend, autSem] = await Promise.all([
            prismaClient_1.prisma.moderacaoEvento.findMany({ where: { usuario_id: usuarioId }, orderBy: { registrado_em: 'desc' } }),
            prismaClient_1.prisma.denuncia.findMany({
                where: { OR: [{ usuario_id: usuarioId }, { produto: { usuario_vendedor_id: usuarioId } }] },
                orderBy: { created_at: 'desc' },
                select: { id: true, motivo: true, detalhe: true, created_at: true, produto_id: true },
            }),
            prismaClient_1.prisma.adminActionLog.findMany({
                where: { target_type: 'usuario', target_id: usuarioId, action: { in: ['suspender_usuario', 'reativar_usuario'] } },
                orderBy: { created_at: 'desc' },
                select: { id: true, action: true, reason: true, admin_id: true, created_at: true },
            }),
            prismaClient_1.prisma.usuarioVendedorAutorizacaoEvento.findMany({ where: { autorizacao: { usuario_id: usuarioId } }, orderBy: { created_at: 'desc' } }),
            prismaClient_1.prisma.usuarioSementesAutorizacaoEvento.findMany({ where: { autorizacao: { usuario_id: usuarioId } }, orderBy: { created_at: 'desc' } }),
        ]);
        const brutos = [
            ...eventos.map((e) => ({ id: e.id, em: e.registrado_em, origem: 'moderacao', acao: e.acao, rotulo: this.rotulo(e.acao), motivo: e.motivo, porId: e.registrado_por, denuncia_id: e.denuncia_id, produto_id: e.produto_id })),
            ...denuncias.map((d) => ({ id: `den-${d.id}`, em: d.created_at, origem: 'denuncia', acao: 'denuncia_recebida', rotulo: this.rotulo('denuncia_recebida') + (d.produto_id ? ' (anúncio)' : ''), motivo: [d.motivo, d.detalhe].filter(Boolean).join(' — ') || null, porId: null, denuncia_id: d.id, produto_id: d.produto_id })),
            ...suspensoes.map((s) => ({ id: `adm-${s.id}`, em: s.created_at, origem: 'suspensao', acao: s.action, rotulo: this.rotulo(s.action), motivo: s.reason, porId: s.admin_id, denuncia_id: null, produto_id: null })),
            ...autVend.map((a) => ({ id: `av-${a.id}`, em: a.created_at, origem: 'autorizacao', acao: a.acao, rotulo: `Vendedor: ${this.rotulo(a.acao).toLowerCase()}`, motivo: a.motivo, porId: a.por, denuncia_id: null, produto_id: null })),
            ...autSem.map((a) => ({ id: `as-${a.id}`, em: a.created_at, origem: 'autorizacao', acao: a.acao, rotulo: `Sementes crioulas: ${this.rotulo(a.acao).toLowerCase()}`, motivo: a.motivo, porId: a.por, denuncia_id: null, produto_id: null })),
        ];
        return this.resolver(brutos);
    }
    static async resolver(brutos) {
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(brutos.map((b) => b.porId));
        return brutos
            .sort((a, b) => b.em.getTime() - a.em.getTime())
            .map(({ porId, ...b }) => ({ ...b, por: porId ? perfis.get(porId) ?? null : null }));
    }
}
exports.ModeracaoEventoService = ModeracaoEventoService;
//# sourceMappingURL=moderacaoEventoService.js.map