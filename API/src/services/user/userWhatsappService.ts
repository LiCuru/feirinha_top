import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';

function normalizePhone(value: string): string {
    return (value ?? '').replace(/\D/g, '');
}

export class UserWhatsappService {
    /**
     * List the user's currently-active whatsapp numbers (deleted_at IS NULL),
     * most recently added first.
     */
    static async list(usuarioId: string) {
        return prisma.usuarioWhatsapp.findMany({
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
    static async add(usuarioId: string, whatsappNumber: string, publico = false) {
        const normalized = normalizePhone(whatsappNumber);
        if (normalized.length < 10) {
            throw new ValidationError('Número de WhatsApp deve ter ao menos 10 dígitos');
        }
        if (normalized.length > 13) {
            throw new ValidationError('Número de WhatsApp muito longo (máximo 13 dígitos)');
        }
        return prisma.usuarioWhatsapp.create({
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

    static async remove(usuarioId: string, whatsappId: string) {
        if (!whatsappId) throw new ValidationError('id é obrigatório');

        const existing = await prisma.usuarioWhatsapp.findUnique({
            where: { id: whatsappId },
            select: { usuario_id: true, deleted_at: true },
        });
        if (!existing || existing.usuario_id !== usuarioId || existing.deleted_at) {
            throw new NotFoundError('WhatsApp');
        }

        await prisma.usuarioWhatsapp.update({
            where: { id: whatsappId },
            data: {
                deleted_at: new Date(),
                deleted_by: usuarioId,
            },
        });
    }

    /** Torna um número já cadastrado público ou privado (2026-11-27). */
    static async setPublico(usuarioId: string, whatsappId: string, publico: boolean) {
        const r = await prisma.usuarioWhatsapp.updateMany({
            where: { id: whatsappId, usuario_id: usuarioId, deleted_at: null },
            data: { publico },
        });
        if (r.count === 0) throw new NotFoundError('WhatsApp');
    }
}
