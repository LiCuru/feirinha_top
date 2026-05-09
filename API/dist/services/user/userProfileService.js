"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserProfileService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const SLUG_REGEX = /^[a-z0-9-]+$/;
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
     * Set the user's username_slug. Validates regex (lowercase letters/numbers/hyphens, ≥2 chars)
     * and uniqueness across the usuario table.
     */
    static async updateSlug(usuarioId, slug) {
        const normalized = (slug ?? '').trim().toLowerCase();
        if (normalized.length < 2) {
            throw new errorHandler_1.ValidationError('Slug deve ter ao menos 2 caracteres');
        }
        if (normalized.length > 100) {
            throw new errorHandler_1.ValidationError('Slug muito longo (máximo 100 caracteres)');
        }
        if (!SLUG_REGEX.test(normalized)) {
            throw new errorHandler_1.ValidationError('Slug deve conter apenas letras minúsculas, números e hifens');
        }
        const existing = await prismaClient_1.prisma.usuario.findUnique({ where: { username_slug: normalized } });
        if (existing && existing.id !== usuarioId) {
            throw new errorHandler_1.ConflictError('Este slug já está em uso');
        }
        await prismaClient_1.prisma.usuario.update({
            where: { id: usuarioId },
            data: { username_slug: normalized },
        });
        return { username_slug: normalized };
    }
    /**
     * Mark an existing image (which the user has uploaded) as their on-display avatar.
     * Appends a new usuario_imagem row; older rows are kept as history.
     *
     * Note: uses raw SQL because the live `usuario_imagem` table has
     * (usuario_id, imagem_id, modified_by, timestamp, on_display) — the Prisma
     * model is out of sync with the actual DB schema.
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
        await prismaClient_1.prisma.$executeRawUnsafe(`INSERT INTO usuario_imagem (usuario_id, imagem_id, modified_by, on_display)
             VALUES ($1::uuid, $2::uuid, $3::uuid, true)`, usuarioId, imagemId, usuarioId);
        return { imagem_id: imagemId };
    }
    /**
     * Return the URL of the user's current avatar (most recent usuario_imagem
     * row where on_display=true). Returns null if no avatar has been set.
     */
    static async getCurrentAvatarUrl(usuarioId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT i.imagem_url, i.deleted
             FROM usuario_imagem ui
             JOIN imagem i ON i.id = ui.imagem_id
             WHERE ui.usuario_id = $1::uuid AND ui.on_display = true
             ORDER BY ui.timestamp DESC
             LIMIT 1`, usuarioId);
        const row = rows[0];
        if (!row || row.deleted)
            return null;
        return row.imagem_url;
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
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
            },
        });
        if (!user)
            throw new errorHandler_1.NotFoundError('Usuário');
        const avatarUrl = await this.getCurrentAvatarUrl(usuarioId);
        const { usuario_nomes, ...rest } = user;
        return {
            ...rest,
            nome: usuario_nomes[0]?.nome ?? null,
            avatar_url: avatarUrl,
        };
    }
}
exports.UserProfileService = UserProfileService;
//# sourceMappingURL=userProfileService.js.map