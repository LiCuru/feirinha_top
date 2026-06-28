"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaDescricaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
/**
 * Append-only description history. Latest row is the current description.
 * Empty string clears (returns null and skips the insert).
 */
class PlantaDescricaoService {
    static async update(plantaId, userId, descricao) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const trimmed = (descricao ?? '').trim();
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        if (!trimmed)
            return { descricao: null };
        await prismaClient_1.prisma.plantaDescricao.create({
            data: { planta_ou_semente_id: plantaId, descricao: trimmed, created_by: userId },
        });
        return { descricao: trimmed };
    }
}
exports.PlantaDescricaoService = PlantaDescricaoService;
//# sourceMappingURL=plantaDescricaoService.js.map