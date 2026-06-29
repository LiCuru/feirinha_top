"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProdutoArtesanalNomeService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
/**
 * Append-only name history for produtos artesanais. The latest row is the
 * current name. (No popular-name catalog side-effect — produtos have no species.)
 */
class ProdutoArtesanalNomeService {
    static async update(produtoId, userId, nome) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const trimmed = (nome ?? '').trim();
        if (trimmed.length < 2)
            throw new errorHandler_1.ValidationError('Nome deve ter ao menos 2 caracteres');
        if (trimmed.length > 255)
            throw new errorHandler_1.ValidationError('Nome muito longo (máximo 255 caracteres)');
        await prismaClient_1.prisma.produtoArtesanalNome.create({
            data: { produto_artesanal_id: produtoId, nome: trimmed, created_by: userId },
        });
        return { nome: trimmed };
    }
}
exports.ProdutoArtesanalNomeService = ProdutoArtesanalNomeService;
//# sourceMappingURL=produtoArtesanalNomeService.js.map