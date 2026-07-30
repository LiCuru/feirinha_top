"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserProfileService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const slugValidation_1 = require("../../utils/slugValidation");
const horarioComercial_1 = require("../../utils/horarioComercial");
class UserProfileService {
    /**
     * Append a new name row to usuario_nome. Latest row by timestamp = current name.
     */
    static async updateNome(usuarioId, nome) {
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new errorHandler_1.ValidationError('Nome deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        }
        await prismaClient_1.prisma.usuarioNome.create({
            data: { usuario_id: usuarioId, nome: trimmed },
        });
        return { nome: trimmed };
    }
    /**
     * Append a new bio row to usuario_bio (append-only history). Latest row by
     * created_at = current bio. An empty string clears the displayed bio.
     */
    static async updateBio(usuarioId, bio) {
        const trimmed = (bio ?? '').trim();
        if (trimmed.length > 2000) {
            throw new errorHandler_1.ValidationError('Bio muito longa (máximo 2000 caracteres)');
        }
        await prismaClient_1.prisma.usuarioBio.create({
            data: { usuario_id: usuarioId, bio: trimmed },
        });
        return { bio: trimmed };
    }
    /**
     * Set the user's username_slug. Validates regex (lowercase letters/numbers/hyphens, ≥2 chars)
     * and uniqueness across the usuario table.
     */
    static async updateSlug(usuarioId, slug) {
        const normalized = await (0, slugValidation_1.assertSlugAvailable)(slug, { excludeUserId: usuarioId });
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: { username_slug: normalized },
        });
        return { username_slug: normalized };
    }
    /**
     * Mark an existing image (which the user has uploaded) as their on-display
     * avatar. Appends a new usuario_imagem row; older rows are kept as history.
     */
    static async setAvatar(usuarioId, imagemId) {
        if (!imagemId)
            throw new errorHandler_1.ValidationError('imagem_id é obrigatório');
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imagemId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!imagem || imagem.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (imagem.uploaded_by !== usuarioId) {
            throw new errorHandler_1.ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        await prismaClient_1.prisma.usuarioImagem.create({
            data: {
                usuario_id: usuarioId,
                imagem_id: imagemId,
                modified_by: usuarioId,
                on_display: true,
            },
        });
        return { imagem_id: imagemId };
    }
    /**
     * Return the URL of the user's current avatar (most recent usuario_imagem
     * row where on_display=true). Returns null if no avatar has been set or
     * the linked image has been deleted.
     */
    static async getCurrentAvatarUrl(usuarioId) {
        const row = await prismaClient_1.prisma.usuarioImagem.findFirst({
            where: { usuario_id: usuarioId, on_display: true },
            orderBy: { timestamp: 'desc' },
            select: { imagem: { select: { imagem_url: true, deleted: true } } },
        });
        if (!row || row.imagem.deleted)
            return null;
        return row.imagem.imagem_url;
    }
    /**
     * Return all profile data needed by the perfil page in one round-trip.
     */
    static async getFullProfile(usuarioId) {
        const user = await prismaClient_1.prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: {
                id: true,
                email: true,
                username_slug: true,
                website: true,
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
                usuario_bios: {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    select: { bio: true },
                },
            },
        });
        if (!user)
            throw new errorHandler_1.NotFoundError('Usuário');
        const avatarUrl = await this.getCurrentAvatarUrl(usuarioId);
        const { usuario_nomes, usuario_bios, ...rest } = user;
        return {
            ...rest,
            nome: usuario_nomes[0]?.nome ?? null,
            bio: usuario_bios[0]?.bio ?? null,
            avatar_url: avatarUrl,
        };
    }
    /**
     * Set/clear the seller's daily windows ('HH:MM' pairs). The pedidos window
     * gates the user's listings in the feirinha; entregas is informational.
     * Fields absent from `input` are left untouched.
     */
    static async updateHorarios(usuarioId, input) {
        const patch = (0, horarioComercial_1.buildHorariosPatch)(input);
        return prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: patch,
            select: {
                horario_pedidos_inicio: true,
                horario_pedidos_fim: true,
                horario_pedidos_dias: true,
                horario_entregas_inicio: true,
                horario_entregas_fim: true,
                horario_entregas_dias: true,
            },
        });
    }
}
exports.UserProfileService = UserProfileService;
//# sourceMappingURL=userProfileService.js.map