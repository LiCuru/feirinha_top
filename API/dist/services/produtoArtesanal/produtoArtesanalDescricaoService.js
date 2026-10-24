"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProdutoArtesanalDescricaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const cardHistoricoService_1 = require("../historico/cardHistoricoService");
/**
 * Append-only description history for produtos artesanais. Latest row is the
 * current description. Empty string clears (returns null and skips the insert).
 */
class ProdutoArtesanalDescricaoService {
    static async update(produtoId, userId, descricao) {
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        const trimmed = (descricao ?? '').trim();
        if (trimmed.length > 5000)
            throw new errorHandler_1.ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        if (!trimmed)
            return { descricao: null };
        await prismaClient_1.prisma.produtoArtesanalDescricao.create({
            data: { produto_artesanal_id: produtoId, descricao: trimmed, created_by: userId },
        });
        await cardHistoricoService_1.CardHistoricoService.registrar(userId, [{ tipo: 'produto_artesanal', id: produtoId }], 'producao', 'descricao_alterada', 'Descrição alterada');
        return { descricao: trimmed };
    }
}
exports.ProdutoArtesanalDescricaoService = ProdutoArtesanalDescricaoService;
//# sourceMappingURL=produtoArtesanalDescricaoService.js.map