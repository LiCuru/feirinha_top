"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoNomeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
/**
 * Append-only history of grupo names. Latest row by `timestamp` is the current
 * name.
 */
class GrupoNomeService {
    static async update(grupoId, userId, nome) {
        await grupoAuthService_1.GrupoAuthService.assertCanManage(userId, grupoId);
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2) {
            throw new errorHandler_1.ValidationError('Nome do grupo deve ter ao menos 2 caracteres');
        }
        if (trimmed.length > 255) {
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        }
        await prismaClient_1.prisma.grupoNome.create({
            data: {
                grupo_id: grupoId,
                nome: trimmed,
                modified_by: userId,
                modification_type: 'UPDATE',
            },
        });
        return { nome: trimmed };
    }
}
exports.GrupoNomeService = GrupoNomeService;
//# sourceMappingURL=grupoNomeService.js.map