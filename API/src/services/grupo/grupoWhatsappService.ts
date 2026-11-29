import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';

function normalizePhone(value: string): string {
    return (value ?? '').replace(/\D/g, '');
}

/**
 * Soft-delete via deleted_at/deleted_by.
 */
export class GrupoWhatsappService {
    static async list(usuarioId: string, grupoId: string) {
        await GrupoAuthService.assertCanView(usuarioId, grupoId);

        return prisma.grupoWhatsapp.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: { id: true, whatsapp_number: true, publico: true, added_at: true },
        });
    }

    static async add(usuarioId: string, grupoId: string, whatsappNumber: string, publico = false) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        const normalized = normalizePhone(whatsappNumber);
        if (normalized.length < 10) {
            throw new ValidationError('Número de WhatsApp deve ter ao menos 10 dígitos');
        }
        if (normalized.length > 13) {
            throw new ValidationError('Número de WhatsApp muito longo (máximo 13 dígitos)');
        }

        return prisma.grupoWhatsapp.create({
            data: {
                grupo_id: grupoId,
                whatsapp_number: normalized,
                publico,
                added_by: usuarioId,
            },
            select: { id: true, whatsapp_number: true, publico: true, added_at: true },
        });
    }

    static async remove(usuarioId: string, grupoId: string, whatsappId: string) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);

        if (!whatsappId) throw new ValidationError('id é obrigatório');

        const result = await prisma.grupoWhatsapp.updateMany({
            where: { id: whatsappId, grupo_id: grupoId, deleted_at: null },
            data: { deleted_at: new Date(), deleted_by: usuarioId },
        });

        if (result.count === 0) {
            throw new NotFoundError('WhatsApp');
        }
    }

    /** Torna um número já cadastrado público ou privado (2026-11-27). */
    static async setPublico(usuarioId: string, grupoId: string, whatsappId: string, publico: boolean) {
        await GrupoAuthService.assertCanManage(usuarioId, grupoId);
        const r = await prisma.grupoWhatsapp.updateMany({
            where: { id: whatsappId, grupo_id: grupoId, deleted_at: null },
            data: { publico },
        });
        if (r.count === 0) throw new NotFoundError('WhatsApp');
    }
}
