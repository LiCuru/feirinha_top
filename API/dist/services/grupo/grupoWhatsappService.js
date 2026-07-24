"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoWhatsappService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
function normalizePhone(value) {
    return (value ?? '').replace(/\D/g, '');
}
/**
 * Soft-delete via deleted_at/deleted_by.
 */
class GrupoWhatsappService {
    static async list(usuarioId, grupoId) {
        await grupoAuthService_1.GrupoAuthService.assertCanView(usuarioId, grupoId);
        return prismaClient_1.prisma.grupoWhatsapp.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: { id: true, whatsapp_number: true, publico: true, added_at: true },
        });
    }
    static async add(usuarioId, grupoId, whatsappNumber, publico = false) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const normalized = normalizePhone(whatsappNumber);
        if (normalized.length < 10) {
            throw new errorHandler_1.ValidationError('Número de WhatsApp deve ter ao menos 10 dígitos');
        }
        if (normalized.length > 13) {
            throw new errorHandler_1.ValidationError('Número de WhatsApp muito longo (máximo 13 dígitos)');
        }
        return prismaClient_1.prisma.grupoWhatsapp.create({
            data: {
                grupo_id: grupoId,
                whatsapp_number: normalized,
                publico,
                added_by: usuarioId,
            },
            select: { id: true, whatsapp_number: true, publico: true, added_at: true },
        });
    }
    static async remove(usuarioId, grupoId, whatsappId) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(usuarioId, grupoId);
        if (!whatsappId)
            throw new errorHandler_1.ValidationError('id é obrigatório');
        const result = await prismaClient_1.prisma.grupoWhatsapp.updateMany({
            where: { id: whatsappId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: usuarioId },
        });
        if (result.count === 0) {
            throw new errorHandler_1.NotFoundError('WhatsApp');
        }
    }
}
exports.GrupoWhatsappService = GrupoWhatsappService;
//# sourceMappingURL=grupoWhatsappService.js.map