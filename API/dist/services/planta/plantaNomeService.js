"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaNomeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
/**
 * Append-only name history for plantas. The latest row is the current name.
 * (Same shape as UserProfileService.updateNome / GrupoNomeService.update.)
 *
 * Side-effect: the new name is also contributed to the species' popular-name
 * catalog (`especie_nome_popular`). The intent is crowdsourcing — a user who
 * names their planta "Tomatinha cereja" is asserting that *Tomatinha cereja*
 * is a recognised popular name for that species. Idempotent: a case-
 * insensitive match against existing rows skips the insert.
 */
class PlantaNomeService {
    static async update(plantaId, userId, nome) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2)
            throw new errorHandler_1.ValidationError('Nome deve ter ao menos 2 caracteres');
        if (trimmed.length > 255)
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        // We need the species id to contribute the popular name below; fetch
        // alongside the auth check so a non-existent planta surfaces from
        // assertCanManage rather than from a separate not-found here.
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { especie_id: true },
        });
        await prismaClient_1.prisma.plantaNome.create({
            data: { planta_ou_semente_id: plantaId, nome: trimmed, created_by: userId },
        });
        // Contribute to `especie_nome_popular` if this name isn't already
        // catalogued. Case-insensitive de-dup so "Tomate" and "tomate" don't
        // both land — Postgres' `mode: 'insensitive'` is locale-aware enough
        // for the user-facing comparison. A failure here is non-fatal: the
        // planta's own name was already saved, and the crowdsourced catalog
        // entry is best-effort (we don't want to surface a 500 to the user
        // because of an opportunistic write).
        if (planta?.especie_id) {
            try {
                const existing = await prismaClient_1.prisma.especieNomePopular.findFirst({
                    where: {
                        especie_id: planta.especie_id,
                        nome_popular: { equals: trimmed, mode: 'insensitive' },
                    },
                    select: { id: true },
                });
                if (!existing) {
                    await prismaClient_1.prisma.especieNomePopular.create({
                        data: {
                            especie_id: planta.especie_id,
                            nome_popular: trimmed,
                            created_by: userId,
                        },
                    });
                }
            }
            catch (e) {
                console.error('[PlantaNomeService] failed to contribute popular name:', e);
            }
        }
        return { nome: trimmed };
    }
}
exports.PlantaNomeService = PlantaNomeService;
//# sourceMappingURL=plantaNomeService.js.map