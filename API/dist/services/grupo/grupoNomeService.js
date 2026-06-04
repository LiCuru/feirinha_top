"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrupoNomeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("./grupoAuthService");
/**
 * Append-only history of grupo names. Latest non-deleted row by `created_at`
 * is the current name. Replacing the name appends a new row (no soft delete
 * needed for the "rename" case — the old row stays as history).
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
                created_by: userId,
            },
        });
        return { nome: trimmed };
    }
}
exports.GrupoNomeService = GrupoNomeService;
//# sourceMappingURL=grupoNomeService.js.map