"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserWhatsappService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
function normalizePhone(value) {
    return (value ?? '').replace(/\D/g, '');
}
class UserWhatsappService {
    /**
     * List the user's currently-active whatsapp numbers (deleted_at IS NULL),
     * most recently added first.
     */
    static async list(usuarioId) {
        return prismaClient_1.prisma.usuarioWhatsapp.findMany({
            where: { usuario_id: usuarioId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: {
                id: true,
                whatsapp_number: true,
                publico: true,
                added_at: true,
            },
        });
    }
    /**
     * Add a whatsapp number. Stored as digits-only. Accepts 10–13 digits
     * (10–11 without country code, 12–13 with country code).
     *
     * `publico` opts this number into the owner's public profile; private by
     * default, so a number only ever leaves /u/<slug> when explicitly chosen.
     */
    static async add(usuarioId, whatsappNumber, publico = false) {
        const normalized = normalizePhone(whatsappNumber);
        if (normalized.length < 10) {
            throw new errorHandler_1.ValidationError('Número de WhatsApp deve ter ao menos 10 dígitos');
        }
        if (normalized.length > 13) {
            throw new errorHandler_1.ValidationError('Número de WhatsApp muito longo (máximo 13 dígitos)');
        }
        return prismaClient_1.prisma.usuarioWhatsapp.create({
            data: {
                usuario_id: usuarioId,
                whatsapp_number: normalized,
                publico,
                added_by: usuarioId,
            },
            select: {
                id: true,
                whatsapp_number: true,
                publico: true,
                added_at: true,
            },
        });
    }
    static async remove(usuarioId, whatsappId) {
        if (!whatsappId)
            throw new errorHandler_1.ValidationError('id é obrigatório');
        const existing = await prismaClient_1.prisma.usuarioWhatsapp.findUnique({
            where: { id: whatsappId },
            select: { usuario_id: true, deleted_at: true },
        });
        if (!existing || existing.usuario_id !== usuarioId || existing.deleted_at) {
            throw new errorHandler_1.NotFoundError('WhatsApp');
        }
        await prismaClient_1.prisma.usuarioWhatsapp.update({
            where: { id: whatsappId },
            data: {
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }
}
exports.UserWhatsappService = UserWhatsappService;
//# sourceMappingURL=userWhatsappService.js.map