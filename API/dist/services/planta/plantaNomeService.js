"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaNomeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const plantaAuthService_1 = require("./plantaAuthService");
/**
 * Append-only name history for plantas. The latest row is the current name.
 * (Same shape as UserProfileService.updateNome / GrupoNomeService.update.)
 */
class PlantaNomeService {
    static async update(plantaId, userId, nome) {
        await plantaAuthService_1.PlantaAuthService.assertCanManage(userId, plantaId);
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2)
            throw new errorHandler_1.ValidationError('Nome deve ter ao menos 2 caracteres');
        if (trimmed.length > 255)
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        await prismaClient_1.prisma.plantaNome.create({
            data: { planta_ou_semente_id: plantaId, nome: trimmed, created_by: userId },
        });
        return { nome: trimmed };
    }
}
exports.PlantaNomeService = PlantaNomeService;
//# sourceMappingURL=plantaNomeService.js.map