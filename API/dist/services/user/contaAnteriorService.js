"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContaAnteriorService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const adminActionLogService_1 = require("../security/adminActionLogService");
const notificacaoService_1 = require("../marketplace/notificacaoService");
const contaExclusaoHistoricoService_1 = require("./contaExclusaoHistoricoService");
class ContaAnteriorService {
    /** Conta apagada cujo retrato final bate com o CPF/CNPJ atual desta conta. */
    static async candidata(usuarioId) {
        const u = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { cpf: true, cnpj: true, conta_anterior_id: true },
        });
        if (!u || u.conta_anterior_id)
            return null;
        const docs = [];
        if (u.cpf)
            docs.push(['cpf', u.cpf]);
        if (u.cnpj)
            docs.push(['cnpj', u.cnpj]);
        for (const [campo, valor] of docs) {
            const hist = await prismaClient_1.prisma.cadastroFiscalHistorico.findFirst({
                where: {
                    usuario_id: { not: usuarioId },
                    AND: [
                        { snapshot: { path: ['motivo'], equals: 'exclusao_de_conta' } },
                        { snapshot: { path: [campo], equals: valor } },
                    ],
                    usuario: { deleted: true },
                },
                orderBy: { criado_em: 'desc' },
                select: { usuario_id: true, usuario: { select: { deleted_at: true } } },
            });
            if (!hist?.usuario_id)
                continue;
            // Já recuperada por outra conta? Então não é candidata para esta.
            const jaVinculada = await prismaClient_1.prisma.usuario.findFirst({ where: { conta_anterior_id: hist.usuario_id }, select: { id: true } });
            if (jaVinculada)
                continue;
            return { usuario_id: hist.usuario_id, apagada_em: hist.usuario?.deleted_at ?? null, documento: campo };
        }
        return null;
    }
    /** Moderação liga a conta nova à apagada. Exige identidade aprovada. */
    static async vincular(usuarioId, moderadorId, ip = null) {
        const ident = await prismaClient_1.prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (ident?.status !== 'aprovada') {
            throw new errorHandler_1.ForbiddenError('Só depois de aprovar o documento de identidade desta conta');
        }
        const cand = await ContaAnteriorService.candidata(usuarioId);
        if (!cand)
            throw new errorHandler_1.ValidationError('Nenhuma conta apagada com o mesmo CPF/CNPJ para recuperar');
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: { conta_anterior_id: cand.usuario_id, conta_anterior_vinculada_em: new Date(), conta_anterior_vinculada_por: moderadorId },
            select: { id: true },
        });
        await adminActionLogService_1.AdminActionLogService.record({
            adminId: moderadorId,
            action: 'conta_anterior_vinculada',
            targetType: 'usuario',
            targetId: usuarioId,
            reason: `documento de identidade aprovado; ${cand.documento} bate com a conta apagada ${cand.usuario_id}`,
            metadata: { conta_anterior_id: cand.usuario_id, documento: cand.documento },
            ipAddress: ip,
        });
        await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({
            usuarioId, evento: 'conta_anterior_vinculada', atorId: moderadorId, contaRelacionadaId: cand.usuario_id, ip,
            detalhe: `Documento de identidade aprovado; o ${cand.documento.toUpperCase()} da conta nova bate com o retrato fiscal retido da conta apagada.`,
            metadata: { documento: cand.documento },
        });
        await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.registrar({
            usuarioId: cand.usuario_id, evento: 'historico_recuperado_por', atorId: moderadorId, contaRelacionadaId: usuarioId, ip,
            detalhe: 'Cadastro fiscal e pedidos desta conta apagada passaram a ser vistos pela conta nova.',
        });
        await notificacaoService_1.NotificacaoService.emit({
            usuarioId,
            tipo: 'conta_anterior_vinculada',
            titulo: 'Histórico da sua conta anterior recuperado',
            corpo: 'A moderação ligou esta conta à sua conta apagada. O cadastro fiscal e os pedidos antigos aparecem em Perfil e em "Baixar meus dados".',
            refTipo: 'usuario', refId: usuarioId, createdBy: moderadorId,
        });
        return { ok: true, conta_anterior_id: cand.usuario_id };
    }
    /** O que a conta nova passa a enxergar da antiga, depois do vínculo. */
    static async dadosRecuperados(usuarioId) {
        const u = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { conta_anterior_id: true, conta_anterior_vinculada_em: true },
        });
        if (!u?.conta_anterior_id)
            return null;
        const antigaId = u.conta_anterior_id;
        const [antiga, cadastroFiscalHistorico, compras, vendas] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({ where: { id: antigaId }, select: { created_at: true, deleted_at: true } }),
            prismaClient_1.prisma.cadastroFiscalHistorico.findMany({
                where: { usuario_id: antigaId },
                orderBy: { criado_em: 'asc' },
                select: { de_perfil: true, para_perfil: true, snapshot: true, criado_em: true },
            }),
            prismaClient_1.prisma.compra.findMany({
                where: { usuario_comprador_id: antigaId },
                orderBy: { timestamp: 'desc' },
                select: { id: true, status: true, total_amount: true, timestamp: true, vendedor_documento: true, comprador_documento: true, nota_fiscal_chave: true },
            }),
            prismaClient_1.prisma.compra.findMany({
                where: { usuario_vendedor_id: antigaId },
                orderBy: { timestamp: 'desc' },
                select: { id: true, status: true, total_amount: true, timestamp: true, vendedor_documento: true, comprador_documento: true, nota_fiscal_chave: true },
            }),
        ]);
        return {
            conta_anterior_id: antigaId,
            criada_em: antiga?.created_at ?? null,
            apagada_em: antiga?.deleted_at ?? null,
            vinculada_em: u.conta_anterior_vinculada_em,
            cadastro_fiscal_historico: cadastroFiscalHistorico,
            compras,
            vendas,
        };
    }
}
exports.ContaAnteriorService = ContaAnteriorService;
//# sourceMappingURL=contaAnteriorService.js.map